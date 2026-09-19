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
	}

	public function print_head() {
		$schema = get_option( AEO_Settings::OPTION_SCHEMA );
		if ( $schema && is_front_page() ) {
			printf(
				"<script type=\"application/ld+json\">%s</script>\n",
				wp_kses_post( $schema )
			);
		}

		if ( is_page() ) {
			$faq = get_post_meta( get_the_ID(), '_aeo_faq_jsonld', true );
			if ( $faq ) {
				printf(
					"<script type=\"application/ld+json\">%s</script>\n",
					wp_kses_post( $faq )
				);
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
