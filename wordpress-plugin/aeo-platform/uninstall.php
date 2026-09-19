<?php
/**
 * Removes the plugin's own options on uninstall. Pages it created are left
 * alone — they are the client's content, not ours.
 *
 * @package AEO_Platform
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

$aeo_options = array(
	'aeo_platform_connection_key',
	'aeo_platform_llms_txt',
	'aeo_platform_schema_jsonld',
	'aeo_platform_meta_description',
	'aeo_platform_last_sync',
	'aeo_platform_seen_nonces',
);

foreach ( $aeo_options as $aeo_option ) {
	delete_option( $aeo_option );
}
