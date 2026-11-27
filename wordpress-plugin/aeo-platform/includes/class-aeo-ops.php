<?php
/**
 * Plugin v2: every automatic change the platform can make, one operation at a
 * time. Each operation is idempotent (re-sending it updates rather than
 * duplicates) and reports the live URL it changed.
 *
 * @package AEO_Platform
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class AEO_Ops {

	const OPTION_REDIRECTS     = 'aeo_platform_redirects';
	const OPTION_ROBOTS_AGENTS = 'aeo_platform_robots_agents';
	const OPTION_ROBOTS_MAP    = 'aeo_platform_robots_sitemap';
	const META_TITLE           = '_aeo_meta_title';
	const META_DESCRIPTION     = '_aeo_meta_description';
	const META_JSONLD          = '_aeo_jsonld';
	const META_FAQ             = '_aeo_faq_jsonld';
	const META_MANAGED         = '_aeo_managed';

	private static $instance = null;

	public static function instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	/**
	 * @param array $op Operation decoded from the signed request body.
	 * @return array|WP_Error
	 */
	public function run( $op ) {
		$kind = isset( $op['kind'] ) ? (string) $op['kind'] : '';
		switch ( $kind ) {
			case 'post':
				return $this->upsert_post( 'post', $op );
			case 'page':
				return $this->upsert_post( 'page', $op );
			case 'faq':
				return $this->faq( $op );
			case 'site_schema':
				return AEO_Publisher::instance()->publish( 'SCHEMA', 'Schema', (string) $op['jsonLd'] );
			case 'llms_txt':
				return AEO_Publisher::instance()->publish( 'LLMS_TXT', 'llms.txt', (string) $op['content'] );
			case 'home_meta':
				return AEO_Publisher::instance()->publish( 'META', 'Meta', (string) $op['description'] );
			case 'page_meta':
				return $this->page_meta( $op );
			case 'alt_text':
				return $this->alt_text( $op );
			case 'redirect':
				return $this->redirect( $op );
			case 'internal_links':
				return $this->internal_links( $op );
			case 'robots':
				return $this->robots( $op );
			default:
				return new WP_Error( 'aeo_unknown_op', sprintf( 'Unknown operation "%s".', $kind ), array( 'status' => 400 ) );
		}
	}

	/** Creates or updates a post or page by slug, with its SEO fields. */
	private function upsert_post( $type, $op ) {
		$slug     = sanitize_title( isset( $op['slug'] ) ? $op['slug'] : $op['title'] );
		$existing = get_page_by_path( $slug, OBJECT, $type );

		$postarr = array(
			'post_title'   => wp_strip_all_tags( (string) $op['title'] ),
			'post_name'    => $slug,
			'post_content' => wp_kses_post( (string) $op['html'] ),
			'post_status'  => 'publish',
			'post_type'    => $type,
		);
		if ( ! empty( $op['excerpt'] ) ) {
			$postarr['post_excerpt'] = sanitize_text_field( $op['excerpt'] );
		}
		if ( 'post' === $type && ! empty( $op['category'] ) ) {
			$term = term_exists( $op['category'], 'category' );
			if ( ! $term ) {
				$term = wp_insert_term( sanitize_text_field( $op['category'] ), 'category' );
			}
			if ( ! is_wp_error( $term ) ) {
				$postarr['post_category'] = array( (int) ( is_array( $term ) ? $term['term_id'] : $term ) );
			}
		}

		if ( $existing ) {
			$postarr['ID'] = $existing->ID;
			$post_id       = wp_update_post( $postarr, true );
		} else {
			$post_id = wp_insert_post( $postarr, true );
		}
		if ( is_wp_error( $post_id ) ) {
			return $post_id;
		}

		if ( 'post' === $type && ! empty( $op['tags'] ) && is_array( $op['tags'] ) ) {
			wp_set_post_tags( $post_id, array_map( 'sanitize_text_field', $op['tags'] ), false );
		}

		update_post_meta( $post_id, self::META_MANAGED, 1 );
		$this->write_seo_fields( $post_id, $op );

		return array(
			'ok'     => true,
			'postId' => $post_id,
			'url'    => get_permalink( $post_id ),
		);
	}

	/** FAQ: a page (or the given page) gets the HTML and FAQPage JSON-LD. */
	private function faq( $op ) {
		$post_id = 0;
		if ( ! empty( $op['pageUrl'] ) ) {
			$post_id = url_to_postid( $op['pageUrl'] );
		}
		if ( ! $post_id ) {
			$result = $this->upsert_post(
				'page',
				array(
					'title' => $op['title'],
					'slug'  => $op['slug'],
					'html'  => $op['html'],
				)
			);
			if ( is_wp_error( $result ) ) {
				return $result;
			}
			$post_id = (int) $result['postId'];
		} else {
			// An existing page keeps its content; the FAQ block is appended once and replaced on re-send.
			$post    = get_post( $post_id );
			$content = preg_replace( '/<!-- aeo-faq -->[\s\S]*<!-- \/aeo-faq -->/', '', (string) $post->post_content );
			$content = trim( $content ) . "\n\n<!-- aeo-faq -->\n" . wp_kses_post( (string) $op['html'] ) . "\n<!-- /aeo-faq -->";
			wp_update_post( array( 'ID' => $post_id, 'post_content' => $content ) );
		}

		$json = (string) $op['jsonLd'];
		if ( $json && null !== json_decode( $json, true ) ) {
			update_post_meta( $post_id, self::META_FAQ, wp_slash( $json ) );
		}

		return array(
			'ok'     => true,
			'postId' => $post_id,
			'url'    => get_permalink( $post_id ),
		);
	}

	/** Title / description / JSON-LD for an existing page, found by URL or id. */
	private function page_meta( $op ) {
		$post_id = ! empty( $op['platformRef'] ) ? (int) $op['platformRef'] : url_to_postid( (string) $op['url'] );
		$home    = untrailingslashit( home_url() ) === untrailingslashit( (string) $op['url'] );

		if ( ! $post_id && $home ) {
			if ( ! empty( $op['description'] ) ) {
				update_option( AEO_Settings::OPTION_META, sanitize_text_field( $op['description'] ) );
			}
			if ( ! empty( $op['title'] ) ) {
				update_option( 'aeo_platform_home_title', sanitize_text_field( $op['title'] ) );
			}
			return array( 'ok' => true, 'url' => home_url( '/' ) );
		}
		if ( ! $post_id ) {
			return new WP_Error( 'aeo_page_not_found', 'No post or page at that URL.', array( 'status' => 404 ) );
		}

		$this->write_seo_fields( $post_id, $op );
		return array(
			'ok'     => true,
			'postId' => $post_id,
			'url'    => get_permalink( $post_id ),
		);
	}

	/**
	 * SEO fields go into our own meta, and into Yoast / Rank Math / AIOSEO when
	 * one of them is active, so the site never prints two descriptions.
	 */
	private function write_seo_fields( $post_id, $op ) {
		$title       = isset( $op['metaTitle'] ) ? $op['metaTitle'] : ( isset( $op['kind'] ) && 'page_meta' === $op['kind'] && isset( $op['title'] ) ? $op['title'] : '' );
		$description = isset( $op['metaDescription'] ) ? $op['metaDescription'] : ( isset( $op['description'] ) ? $op['description'] : '' );

		if ( $title ) {
			$title = sanitize_text_field( $title );
			update_post_meta( $post_id, self::META_TITLE, $title );
			if ( defined( 'WPSEO_VERSION' ) ) {
				update_post_meta( $post_id, '_yoast_wpseo_title', $title );
			}
			if ( defined( 'RANK_MATH_VERSION' ) ) {
				update_post_meta( $post_id, 'rank_math_title', $title );
			}
			if ( defined( 'AIOSEO_VERSION' ) ) {
				update_post_meta( $post_id, '_aioseo_title', $title );
			}
		}
		if ( $description ) {
			$description = sanitize_text_field( $description );
			update_post_meta( $post_id, self::META_DESCRIPTION, $description );
			if ( defined( 'WPSEO_VERSION' ) ) {
				update_post_meta( $post_id, '_yoast_wpseo_metadesc', $description );
			}
			if ( defined( 'RANK_MATH_VERSION' ) ) {
				update_post_meta( $post_id, 'rank_math_description', $description );
			}
			if ( defined( 'AIOSEO_VERSION' ) ) {
				update_post_meta( $post_id, '_aioseo_description', $description );
			}
		}
		if ( ! empty( $op['jsonLd'] ) && null !== json_decode( (string) $op['jsonLd'], true ) ) {
			update_post_meta( $post_id, self::META_JSONLD, wp_slash( (string) $op['jsonLd'] ) );
		}
	}

	private function alt_text( $op ) {
		$updated = 0;
		foreach ( (array) $op['items'] as $item ) {
			$attachment = attachment_url_to_postid( (string) $item['imageUrl'] );
			if ( ! $attachment ) {
				// Resized copies (-300x200.jpg) map back to the original upload.
				$attachment = attachment_url_to_postid( preg_replace( '/-\d+x\d+(\.\w+)$/', '$1', (string) $item['imageUrl'] ) );
			}
			if ( $attachment ) {
				update_post_meta( $attachment, '_wp_attachment_image_alt', sanitize_text_field( $item['alt'] ) );
				++$updated;
			}
		}
		return array(
			'ok'      => true,
			'updated' => $updated,
			'url'     => home_url( '/' ),
		);
	}

	private function redirect( $op ) {
		$from = '/' . ltrim( (string) wp_parse_url( (string) $op['from'], PHP_URL_PATH ), '/' );
		$to   = esc_url_raw( (string) $op['to'] );
		if ( '/' === $from || ! $to ) {
			return new WP_Error( 'aeo_bad_redirect', 'A redirect needs a path and a target.', array( 'status' => 400 ) );
		}
		$redirects          = get_option( self::OPTION_REDIRECTS, array() );
		$redirects[ $from ] = array(
			'to'   => $to,
			'code' => 302 === (int) $op['code'] ? 302 : 301,
		);
		update_option( self::OPTION_REDIRECTS, $redirects, false );
		return array( 'ok' => true, 'url' => $to );
	}

	/** Links the first plain-text mention of each anchor, never inside an existing link or heading. */
	private function internal_links( $op ) {
		$post_id = ! empty( $op['platformRef'] ) ? (int) $op['platformRef'] : url_to_postid( (string) $op['url'] );
		if ( ! $post_id ) {
			return new WP_Error( 'aeo_page_not_found', 'No post or page at that URL.', array( 'status' => 404 ) );
		}
		$post    = get_post( $post_id );
		$content = (string) $post->post_content;
		$added   = 0;

		foreach ( (array) $op['links'] as $link ) {
			$href   = esc_url( (string) $link['href'] );
			$anchor = (string) $link['anchor'];
			if ( ! $href || ! $anchor || false !== strpos( $content, $href ) ) {
				continue;
			}
			// Split into tags and text; only text outside <a>, <h1-6> is eligible.
			$parts    = preg_split( '/(<[^>]+>)/', $content, -1, PREG_SPLIT_DELIM_CAPTURE );
			$blocked  = 0;
			$replaced = false;
			foreach ( $parts as $index => $part ) {
				if ( preg_match( '/^<(a|h[1-6])\b/i', $part ) ) {
					++$blocked;
					continue;
				}
				if ( preg_match( '/^<\/(a|h[1-6])>/i', $part ) ) {
					$blocked = max( 0, $blocked - 1 );
					continue;
				}
				if ( $blocked || '<' === substr( $part, 0, 1 ) ) {
					continue;
				}
				$pattern = '/\b(' . preg_quote( $anchor, '/' ) . ')\b/i';
				if ( preg_match( $pattern, $part ) ) {
					$parts[ $index ] = preg_replace( $pattern, '<a href="' . $href . '">$1</a>', $part, 1 );
					$replaced        = true;
					break;
				}
			}
			if ( $replaced ) {
				$content = implode( '', $parts );
				++$added;
			}
		}

		if ( $added ) {
			wp_update_post( array( 'ID' => $post_id, 'post_content' => wp_kses_post( $content ) ) );
		}
		return array(
			'ok'     => true,
			'added'  => $added,
			'postId' => $post_id,
			'url'    => get_permalink( $post_id ),
		);
	}

	private function robots( $op ) {
		update_option( self::OPTION_ROBOTS_AGENTS, array_map( 'sanitize_text_field', (array) $op['allowAgents'] ) );
		update_option( self::OPTION_ROBOTS_MAP, isset( $op['sitemapUrl'] ) ? esc_url_raw( $op['sitemapUrl'] ) : '' );
		return array( 'ok' => true, 'url' => home_url( '/robots.txt' ) );
	}

	/**
	 * Posts, pages and products with their SEO fields, plus images that have
	 * no alt text — the inventory the technical SEO autopilot works from.
	 */
	public function inventory( $limit = 500 ) {
		$types = array( 'post', 'page' );
		if ( post_type_exists( 'product' ) ) {
			$types[] = 'product';
		}
		$query = new WP_Query(
			array(
				'post_type'      => $types,
				'post_status'    => 'publish',
				'posts_per_page' => min( 1000, max( 1, (int) $limit ) ),
				'no_found_rows'  => true,
				'fields'         => 'ids',
			)
		);

		$pages = array();
		foreach ( $query->posts as $post_id ) {
			$missing = array();
			$content = (string) get_post_field( 'post_content', $post_id );
			if ( preg_match_all( '/<img\b[^>]*>/i', $content, $images ) ) {
				foreach ( $images[0] as $tag ) {
					if ( ! preg_match( '/\balt\s*=\s*"[^"]+"/i', $tag ) && preg_match( '/\bsrc\s*=\s*"([^"]+)"/i', $tag, $src ) ) {
						$missing[] = array( 'imageUrl' => $src[1] );
					}
				}
			}
			$thumb = get_post_thumbnail_id( $post_id );
			if ( $thumb && ! get_post_meta( $thumb, '_wp_attachment_image_alt', true ) ) {
				$missing[] = array( 'imageUrl' => wp_get_attachment_url( $thumb ), 'context' => 'featured image' );
			}

			$pages[] = array(
				'url'              => get_permalink( $post_id ),
				'title'            => get_the_title( $post_id ),
				'metaDescription'  => $this->current_description( $post_id ),
				'pageType'         => get_post_type( $post_id ),
				'platformRef'      => (string) $post_id,
				'lastModifiedAt'   => get_post_modified_time( 'c', true, $post_id ),
				'imagesMissingAlt' => array_slice( $missing, 0, 20 ),
			);
		}
		return $pages;
	}

	private function current_description( $post_id ) {
		foreach ( array( self::META_DESCRIPTION, '_yoast_wpseo_metadesc', 'rank_math_description', '_aioseo_description' ) as $key ) {
			$value = get_post_meta( $post_id, $key, true );
			if ( $value ) {
				return (string) $value;
			}
		}
		return '';
	}
}
