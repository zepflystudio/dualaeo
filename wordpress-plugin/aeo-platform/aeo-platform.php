<?php
/**
 * Plugin Name:       AEO Platform
 * Plugin URI:        https://example.com/
 * Description:       Publishes AI-visibility fixes (schema, FAQ blocks, llms.txt, pages and meta descriptions) that you have already approved in your AEO Platform dashboard.
 * Version:           1.0.0
 * Requires at least: 6.0
 * Requires PHP:      7.4
 * Author:            AEO Platform
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       aeo-platform
 *
 * This plugin never receives your admin password. It accepts only requests
 * signed with the connection key you paste in below, and it only writes the
 * items you approved in the dashboard.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'AEO_PLATFORM_VERSION', '1.0.0' );
define( 'AEO_PLATFORM_FILE', __FILE__ );

require_once __DIR__ . '/includes/class-aeo-settings.php';
require_once __DIR__ . '/includes/class-aeo-rest.php';
require_once __DIR__ . '/includes/class-aeo-publisher.php';
require_once __DIR__ . '/includes/class-aeo-output.php';

/**
 * Boots the plugin once WordPress is ready.
 */
function aeo_platform_init() {
	AEO_Settings::instance()->hooks();
	AEO_Rest::instance()->hooks();
	AEO_Output::instance()->hooks();
}
add_action( 'plugins_loaded', 'aeo_platform_init' );

/**
 * Generates the connection key on first activation so the site is never
 * reachable with an empty secret.
 */
function aeo_platform_activate() {
	if ( ! get_option( AEO_Settings::OPTION_KEY ) ) {
		update_option( AEO_Settings::OPTION_KEY, wp_generate_password( 48, false, false ) );
	}
	add_option( AEO_Settings::OPTION_LLMS_TXT, '' );
	add_option( AEO_Settings::OPTION_SCHEMA, '' );
	flush_rewrite_rules();
}
register_activation_hook( __FILE__, 'aeo_platform_activate' );

function aeo_platform_deactivate() {
	flush_rewrite_rules();
}
register_deactivation_hook( __FILE__, 'aeo_platform_deactivate' );
