<?php
/**
 * Settings screen and stored options.
 *
 * @package AEO_Platform
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class AEO_Settings {

	const OPTION_KEY       = 'aeo_platform_connection_key';
	const OPTION_LLMS_TXT  = 'aeo_platform_llms_txt';
	const OPTION_SCHEMA    = 'aeo_platform_schema_jsonld';
	const OPTION_META      = 'aeo_platform_meta_description';
	const OPTION_LAST_SYNC = 'aeo_platform_last_sync';

	private static $instance = null;

	public static function instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	public function hooks() {
		add_action( 'admin_menu', array( $this, 'add_menu' ) );
		add_action( 'admin_post_aeo_regenerate_key', array( $this, 'regenerate_key' ) );
	}

	public function add_menu() {
		add_options_page(
			__( 'BrandStudio360', 'aeo-platform' ),
			__( 'BrandStudio360', 'aeo-platform' ),
			'manage_options',
			'aeo-platform',
			array( $this, 'render' )
		);
	}

	public function connection_key() {
		$key = get_option( self::OPTION_KEY );
		if ( ! $key ) {
			$key = wp_generate_password( 48, false, false );
			update_option( self::OPTION_KEY, $key );
		}
		return $key;
	}

	public function regenerate_key() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You do not have permission to do that.', 'aeo-platform' ) );
		}
		check_admin_referer( 'aeo_regenerate_key' );

		update_option( self::OPTION_KEY, wp_generate_password( 48, false, false ) );

		wp_safe_redirect( add_query_arg( 'regenerated', '1', admin_url( 'options-general.php?page=aeo-platform' ) ) );
		exit;
	}

	public function render() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}

		$key       = $this->connection_key();
		$site_url  = get_site_url();
		$last_sync = get_option( self::OPTION_LAST_SYNC );
		?>
		<div class="wrap">
			<h1><?php esc_html_e( 'BrandStudio360', 'aeo-platform' ); ?></h1>

			<?php if ( isset( $_GET['regenerated'] ) ) : ?>
				<div class="notice notice-success"><p>
					<?php esc_html_e( 'New key generated. Paste it into your dashboard — the old one no longer works.', 'aeo-platform' ); ?>
				</p></div>
			<?php endif; ?>

			<p><?php esc_html_e( 'Paste these two values into Connections → WordPress in your BrandStudio360 dashboard. Nothing publishes to this site until you approve it there.', 'aeo-platform' ); ?></p>

			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><label for="aeo-site-url"><?php esc_html_e( 'Site URL', 'aeo-platform' ); ?></label></th>
					<td>
						<input id="aeo-site-url" type="text" class="regular-text code" readonly
							value="<?php echo esc_attr( $site_url ); ?>"
							onfocus="this.select()" />
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="aeo-key"><?php esc_html_e( 'Connection key', 'aeo-platform' ); ?></label></th>
					<td>
						<input id="aeo-key" type="text" class="large-text code" readonly
							value="<?php echo esc_attr( $key ); ?>"
							onfocus="this.select()" />
						<p class="description">
							<?php esc_html_e( 'Treat this like a password. Every request from the platform is signed with it, and requests that are not signed correctly are rejected.', 'aeo-platform' ); ?>
						</p>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Last publish', 'aeo-platform' ); ?></th>
					<td>
						<?php
						echo $last_sync
							? esc_html( $last_sync )
							: esc_html__( 'Nothing published yet.', 'aeo-platform' );
						?>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'llms.txt', 'aeo-platform' ); ?></th>
					<td>
						<?php if ( get_option( self::OPTION_LLMS_TXT ) ) : ?>
							<a href="<?php echo esc_url( home_url( '/llms.txt' ) ); ?>" target="_blank" rel="noreferrer">
								<?php echo esc_html( home_url( '/llms.txt' ) ); ?>
							</a>
						<?php else : ?>
							<?php esc_html_e( 'Not published yet.', 'aeo-platform' ); ?>
						<?php endif; ?>
					</td>
				</tr>
			</table>

			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<input type="hidden" name="action" value="aeo_regenerate_key" />
				<?php wp_nonce_field( 'aeo_regenerate_key' ); ?>
				<?php submit_button( __( 'Generate a new key', 'aeo-platform' ), 'secondary' ); ?>
			</form>
		</div>
		<?php
	}
}
