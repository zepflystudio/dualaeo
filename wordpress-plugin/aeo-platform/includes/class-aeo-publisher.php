<?php
/**
 * Turns an approved asset into something on the site.
 *
 * @package AEO_Platform
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class AEO_Publisher {

	private static $instance = null;

	public static function instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	/**
	 * @param string $type      SCHEMA | FAQ | LLMS_TXT | PAGE | META.
	 * @param string $title     Asset title.
	 * @param string $content   Asset body.
	 * @param string $target_url Optional page the asset belongs to.
	 * @return array|WP_Error
	 */
	public function publish( $type, $title, $content, $target_url = '' ) {
		switch ( strtoupper( $type ) ) {
			case 'SCHEMA':
				return $this->publish_schema( $content );
			case 'LLMS_TXT':
				return $this->publish_llms_txt( $content );
			case 'META':
				return $this->publish_meta( $content );
			case 'FAQ':
			case 'PAGE':
				return $this->publish_page( $title, $content, $target_url, strtoupper( $type ) );
			default:
				return new WP_Error(
					'aeo_unknown_type',
					sprintf( 'Unknown asset type "%s".', $type ),
					array( 'status' => 400 )
				);
		}
	}

	/**
	 * JSON-LD is stored as an option and printed in wp_head, so it survives
	 * theme changes and never touches post content.
	 */
	private function publish_schema( $content ) {
		$decoded = json_decode( $content, true );
		if ( null === $decoded ) {
			return new WP_Error( 'aeo_invalid_jsonld', 'The JSON-LD did not parse.', array( 'status' => 400 ) );
		}

		update_option( AEO_Settings::OPTION_SCHEMA, wp_json_encode( $decoded ) );

		return array(
			'ok'  => true,
			'url' => get_site_url(),
		);
	}

	private function publish_llms_txt( $content ) {
		update_option( AEO_Settings::OPTION_LLMS_TXT, $content );
		flush_rewrite_rules();

		return array(
			'ok'  => true,
			'url' => home_url( '/llms.txt' ),
		);
	}

	private function publish_meta( $content ) {
		update_option( AEO_Settings::OPTION_META, wp_strip_all_tags( $content ) );

		return array(
			'ok'  => true,
			'url' => get_site_url(),
		);
	}

	/**
	 * Creates or updates a page. An existing page with the same slug is
	 * updated rather than duplicated, so re-publishing is idempotent.
	 */
	private function publish_page( $title, $content, $target_url, $type ) {
		$slug = $this->slug_from( $target_url, $title );

		$existing = get_page_by_path( $slug, OBJECT, 'page' );
		$body     = 'FAQ' === $type ? $this->faq_body( $content ) : $this->markdown_to_html( $content );

		$postarr = array(
			'post_title'   => wp_strip_all_tags( $title ),
			'post_name'    => $slug,
			'post_content' => wp_kses_post( $body ),
			'post_status'  => 'publish',
			'post_type'    => 'page',
		);

		if ( $existing ) {
			$postarr['ID'] = $existing->ID;
			$post_id       = wp_update_post( $postarr, true );
		} else {
			$post_id = wp_insert_post( $postarr, true );
		}

		if ( is_wp_error( $post_id ) ) {
			return $post_id;
		}

		// FAQ blocks carry their own JSON-LD after an HTML comment marker.
		if ( 'FAQ' === $type ) {
			$jsonld = $this->faq_jsonld( $content );
			if ( $jsonld ) {
				update_post_meta( $post_id, '_aeo_faq_jsonld', wp_slash( $jsonld ) );
			}
		}

		return array(
			'ok'     => true,
			'postId' => $post_id,
			'url'    => get_permalink( $post_id ),
		);
	}

	private function slug_from( $target_url, $title ) {
		if ( $target_url ) {
			$path = wp_parse_url( $target_url, PHP_URL_PATH );
			if ( $path ) {
				$candidate = sanitize_title( basename( untrailingslashit( $path ) ) );
				if ( $candidate ) {
					return $candidate;
				}
			}
		}
		return sanitize_title( $title );
	}

	private function faq_body( $content ) {
		$parts = explode( '<!-- JSON-LD -->', $content );
		return trim( $parts[0] );
	}

	private function faq_jsonld( $content ) {
		$parts = explode( '<!-- JSON-LD -->', $content );
		if ( count( $parts ) < 2 ) {
			return '';
		}
		$json = trim( $parts[1] );
		return null === json_decode( $json, true ) ? '' : $json;
	}

	/**
	 * Enough Markdown for the drafts we produce: headings, bullets and
	 * paragraphs. Anything else is escaped by wp_kses_post downstream.
	 */
	private function markdown_to_html( $content ) {
		$lines  = preg_split( '/\r\n|\r|\n/', $content );
		$html   = '';
		$in_list = false;

		foreach ( $lines as $line ) {
			$trimmed = trim( $line );

			if ( '' === $trimmed ) {
				if ( $in_list ) {
					$html   .= "</ul>\n";
					$in_list = false;
				}
				continue;
			}

			if ( preg_match( '/^(#{1,4})\s+(.*)$/', $trimmed, $matches ) ) {
				if ( $in_list ) {
					$html   .= "</ul>\n";
					$in_list = false;
				}
				$level = min( 4, max( 2, strlen( $matches[1] ) + 1 ) );
				$html .= sprintf( "<h%d>%s</h%d>\n", $level, esc_html( $matches[2] ), $level );
				continue;
			}

			if ( preg_match( '/^[-*]\s+(.*)$/', $trimmed, $matches ) ) {
				if ( ! $in_list ) {
					$html   .= "<ul>\n";
					$in_list = true;
				}
				$html .= sprintf( "<li>%s</li>\n", esc_html( $matches[1] ) );
				continue;
			}

			if ( $in_list ) {
				$html   .= "</ul>\n";
				$in_list = false;
			}
			$html .= sprintf( "<p>%s</p>\n", esc_html( $trimmed ) );
		}

		if ( $in_list ) {
			$html .= "</ul>\n";
		}

		return $html;
	}
}
