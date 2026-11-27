<?php
/**
 * Front-end output: JSON-LD in the head, the meta description, and /llms.txt.
 *
 * @package AEO_Platform
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class AEO_Output {

	private static $instance = null;

	public static function instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	public function hooks() {
		add_action( 'wp_head', array( $this, 'print_head' ), 5 );
		add_action( 'init', array( $this, 'add_rewrite' ) );
		add_filter( 'query_vars', array( $this, 'add_query_var' ) );
		add_action( 'template_redirect', array( $this, 'maybe_serve_llms_txt' ) );
		add_action( 'template_redirect', array( $this, 'maybe_redirect' ), 1 );
		add_filter( 'robots_txt', array( $this, 'robots_txt' ), 20, 2 );
		add_filter( 'pre_get_document_title', array( $this, 'document_title' ), 20 );
	}

	/** Redirects the platform created (for moved or broken URLs). */
	public function maybe_redirect() {
		if ( is_admin() ) {
			return;
		}
		$redirects = get_option( AEO_Ops::OPTION_REDIRECTS, array() );
		if ( empty( $redirects ) ) {
			return;
		}
		$path = '/' . ltrim( (string) wp_parse_url( isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : '/', PHP_URL_PATH ), '/' ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
		foreach ( array( $path, untrailingslashit( $path ), trailingslashit( $path ) ) as $candidate ) {
			if ( isset( $redirects[ $candidate ] ) ) {
				wp_redirect( $redirects[ $candidate ]['to'], (int) $redirects[ $candidate ]['code'] ); // phpcs:ignore WordPress.Security.SafeRedirect -- target set by the signed platform.
				exit;
			}
		}
	}

	/** Lets AI assistants' crawlers in, and names the sitemap. */
	public function robots_txt( $output, $public ) {
		if ( ! $public ) {
			return $output;
		}
		$agents = get_option( AEO_Ops::OPTION_ROBOTS_AGENTS, array() );
		if ( ! empty( $agents ) ) {
			$output .= "\n# Added by BrandStudio360: let AI assistants read this site.\n";
			foreach ( $agents as $agent ) {
				$output .= 'User-agent: ' . $agent . "\nAllow: /\n\n";
			}
		}
		$sitemap = get_option( AEO_Ops::OPTION_ROBOTS_MAP );
		if ( $sitemap && false === stripos( $output, $sitemap ) ) {
			$output .= 'Sitemap: ' . $sitemap . "\n";
		}
		return $output;
	}

	public function document_title( $title ) {
		if ( $this->another_seo_plugin_active() ) {
			return $title;
		}
		if ( is_front_page() ) {
			$home = get_option( 'aeo_platform_home_title' );
			return $home ? $home : $title;
		}
		if ( is_singular() ) {
			$custom = get_post_meta( get_the_ID(), AEO_Ops::META_TITLE, true );
			return $custom ? $custom : $title;
		}
		return $title;
	}

	public function print_head() {
		$schema = get_option( AEO_Settings::OPTION_SCHEMA );
		if ( $schema && is_front_page() ) {
			printf(
				"<script type=\"application/ld+json\">%s</script>\n",
				wp_kses_post( $schema )
			);
		}

		if ( is_singular() ) {
			foreach ( array( AEO_Ops::META_FAQ, AEO_Ops::META_JSONLD ) as $key ) {
				$json = get_post_meta( get_the_ID(), $key, true );
				if ( $json ) {
					printf(
						"<script type=\"application/ld+json\">%s</script>\n",
						wp_kses_post( $json )
					);
				}
			}
			$description = get_post_meta( get_the_ID(), AEO_Ops::META_DESCRIPTION, true );
			if ( $description && ! $this->another_seo_plugin_active() ) {
				printf( "<meta name=\"description\" content=\"%s\" />\n", esc_attr( $description ) );
			}
		}

		$meta = get_option( AEO_Settings::OPTION_META );
		if ( $meta && is_front_page() && ! $this->another_seo_plugin_active() ) {
			printf(
				"<meta name=\"description\" content=\"%s\" />\n",
				esc_attr( $meta )
			);
		}
	}

	/**
	 * Yoast, Rank Math and AIOSEO already print a description; printing a
	 * second one would be worse than printing none.
	 */
	private function another_seo_plugin_active() {
		return defined( 'WPSEO_VERSION' )
			|| defined( 'RANK_MATH_VERSION' )
			|| defined( 'AIOSEO_VERSION' );
	}

	public function add_rewrite() {
		add_rewrite_rule( '^llms\.txt$', 'index.php?aeo_llms_txt=1', 'top' );
	}

	public function add_query_var( $vars ) {
		$vars[] = 'aeo_llms_txt';
		return $vars;
	}

	public function maybe_serve_llms_txt() {
		if ( ! get_query_var( 'aeo_llms_txt' ) ) {
			return;
		}

		$content = get_option( AEO_Settings::OPTION_LLMS_TXT );
		if ( ! $content ) {
			status_header( 404 );
			exit;
		}

		status_header( 200 );
		header( 'Content-Type: text/plain; charset=utf-8' );
		header( 'Cache-Control: public, max-age=3600' );
		echo $content; // phpcs:ignore WordPress.Security.EscapeOutput -- plain text file, not HTML.
		exit;
	}
}
