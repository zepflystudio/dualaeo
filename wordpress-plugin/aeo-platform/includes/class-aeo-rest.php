<?php
/**
 * REST endpoints the platform calls. Every request must carry a valid HMAC
 * signature over the raw body, within a five-minute window.
 *
 * @package AEO_Platform
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class AEO_Rest {

	const NAMESPACE      = 'aeo/v1';
	const MAX_SKEW       = 300;
	const NONCE_OPTION   = 'aeo_platform_seen_nonces';
	const NONCE_KEEP_MAX = 200;

	private static $instance = null;

	public static function instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	public function hooks() {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
		add_action( 'rest_api_init', array( $this, 'register_v2_routes' ) );
	}

	public function register_routes() {
		register_rest_route(
			self::NAMESPACE,
			'/ping',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'ping' ),
				'permission_callback' => array( $this, 'verify_signature' ),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/publish',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'publish' ),
				'permission_callback' => array( $this, 'verify_signature' ),
				'args'                => array(
					'type'    => array( 'required' => true, 'type' => 'string' ),
					'title'   => array( 'required' => true, 'type' => 'string' ),
					'content' => array( 'required' => true, 'type' => 'string' ),
				),
			)
		);
	}

	/**
	 * Plugin v2 routes, registered next to the v1 ones.
	 */
	public function register_v2_routes() {
		register_rest_route(
			self::NAMESPACE,
			'/op',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'op' ),
				'permission_callback' => array( $this, 'verify_signature' ),
			)
		);
		register_rest_route(
			self::NAMESPACE,
			'/inventory',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'inventory' ),
				'permission_callback' => array( $this, 'verify_signature' ),
			)
		);
	}

	/**
	 * One automatic change (see AEO_Ops).
	 *
	 * @param WP_REST_Request $request Incoming request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function op( $request ) {
		$op = json_decode( $request->get_body(), true );
		if ( ! is_array( $op ) ) {
			return new WP_Error( 'aeo_bad_body', 'The operation is not valid JSON.', array( 'status' => 400 ) );
		}
		$result = AEO_Ops::instance()->run( $op );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		update_option( AEO_Settings::OPTION_LAST_SYNC, current_time( 'mysql' ) );
		return new WP_REST_Response( $result, 200 );
	}

	/**
	 * @param WP_REST_Request $request Incoming request.
	 * @return WP_REST_Response
	 */
	public function inventory( $request ) {
		$body  = json_decode( $request->get_body(), true );
		$limit = is_array( $body ) && isset( $body['limit'] ) ? (int) $body['limit'] : 500;
		return new WP_REST_Response(
			array(
				'ok'    => true,
				'pages' => AEO_Ops::instance()->inventory( $limit ),
			),
			200
		);
	}

	/**
	 * Constant-time signature check plus a replay guard.
	 *
	 * @param WP_REST_Request $request Incoming request.
	 * @return true|WP_Error
	 */
	public function verify_signature( $request ) {
		$signature = $request->get_header( 'x-aeo-signature' );
		$timestamp = $request->get_header( 'x-aeo-timestamp' );
		$nonce     = $request->get_header( 'x-aeo-nonce' );

		if ( ! $signature || ! $timestamp || ! $nonce ) {
			return new WP_Error( 'aeo_missing_signature', __( 'Missing signature headers.', 'aeo-platform' ), array( 'status' => 401 ) );
		}

		if ( abs( time() - (int) $timestamp ) > self::MAX_SKEW ) {
			return new WP_Error( 'aeo_stale_request', __( 'Request timestamp is outside the allowed window.', 'aeo-platform' ), array( 'status' => 401 ) );
		}

		$key      = AEO_Settings::instance()->connection_key();
		$payload  = $timestamp . '.' . $nonce . '.' . $request->get_body();
		$expected = hash_hmac( 'sha256', $payload, $key );

		if ( ! hash_equals( $expected, (string) $signature ) ) {
			return new WP_Error( 'aeo_bad_signature', __( 'Signature does not match.', 'aeo-platform' ), array( 'status' => 401 ) );
		}

		if ( $this->nonce_seen( $nonce ) ) {
			return new WP_Error( 'aeo_replay', __( 'This request has already been processed.', 'aeo-platform' ), array( 'status' => 409 ) );
		}

		return true;
	}

	/**
	 * Remembers recent nonces so a captured request cannot be replayed.
	 *
	 * @param string $nonce Request nonce.
	 * @return bool True when the nonce has been used before.
	 */
	private function nonce_seen( $nonce ) {
		$seen = get_option( self::NONCE_OPTION, array() );
		if ( ! is_array( $seen ) ) {
			$seen = array();
		}

		if ( in_array( $nonce, $seen, true ) ) {
			return true;
		}

		$seen[] = $nonce;
		if ( count( $seen ) > self::NONCE_KEEP_MAX ) {
			$seen = array_slice( $seen, -self::NONCE_KEEP_MAX );
		}
		update_option( self::NONCE_OPTION, $seen, false );

		return false;
	}

	/**
	 * Connection test from the dashboard.
	 *
	 * @return WP_REST_Response
	 */
	public function ping() {
		return new WP_REST_Response(
			array(
				'ok'      => true,
				'site'    => get_site_url(),
				'name'    => get_bloginfo( 'name' ),
				'version' => AEO_PLATFORM_VERSION,
				'wp'      => get_bloginfo( 'version' ),
			),
			200
		);
	}

	/**
	 * Writes one approved asset.
	 *
	 * @param WP_REST_Request $request Incoming request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function publish( $request ) {
		$result = AEO_Publisher::instance()->publish(
			(string) $request->get_param( 'type' ),
			(string) $request->get_param( 'title' ),
			(string) $request->get_param( 'content' ),
			(string) $request->get_param( 'targetUrl' )
		);

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		update_option( AEO_Settings::OPTION_LAST_SYNC, current_time( 'mysql' ) );

		return new WP_REST_Response( $result, 200 );
	}
}
