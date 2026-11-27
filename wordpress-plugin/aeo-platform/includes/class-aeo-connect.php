<?php
/**
 * Zero-step connection. A plugin downloaded from the dashboard carries a
 * one-time install token in config.php; on activation it sends the site URL
 * and its own connection key to the dashboard, which connects the workspace.
 * Without a token (a generic download) the key is pasted by hand as before.
 *
 * @package AEO_Platform
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class AEO_Connect {

	const OPTION_STATE = 'aeo_platform_connect_state';

	public static function on_activate() {
		self::handshake();
	}

	/** Retries once a day from the admin until the dashboard has confirmed. */
	public static function maybe_retry() {
		if ( 'connected' === get_option( self::OPTION_STATE ) || ! defined( 'AEO_PLATFORM_INSTALL_TOKEN' ) ) {
			return;
		}
		if ( get_transient( 'aeo_platform_connect_retry' ) ) {
			return;
		}
		set_transient( 'aeo_platform_connect_retry', 1, DAY_IN_SECONDS );
		self::handshake();
	}

	public static function handshake() {
		if ( ! defined( 'AEO_PLATFORM_INSTALL_TOKEN' ) || ! defined( 'AEO_PLATFORM_APP_URL' ) ) {
			return;
		}
		$response = wp_remote_post(
			untrailingslashit( AEO_PLATFORM_APP_URL ) . '/api/plugin/handshake',
			array(
				'timeout' => 15,
				'headers' => array( 'content-type' => 'application/json' ),
				'body'    => wp_json_encode(
					array(
						'token'         => AEO_PLATFORM_INSTALL_TOKEN,
						'siteUrl'       => home_url( '/' ),
						'connectionKey' => AEO_Settings::instance()->connection_key(),
						'name'          => get_bloginfo( 'name' ),
						'version'       => AEO_PLATFORM_VERSION,
					)
				),
			)
		);
		if ( ! is_wp_error( $response ) && 200 === (int) wp_remote_retrieve_response_code( $response ) ) {
			update_option( self::OPTION_STATE, 'connected', false );
		} else {
			update_option( self::OPTION_STATE, 'pending', false );
		}
	}
}
