<?php
/**
 * Plugin Name: PrismUV Analytics, Fail-Open AdGuard & AI Crawler Radar
 * Plugin URI: https://prismuv.com/integrations/wordpress
 * Description: Cookieless web analytics (<4KB), Cloudflare-safe AdSense pre-bid IVT protection (300ms Fail-Open, Mediapartners-Google protected), and AI crawler edge reporting without synchronous IP-API 503 crashes.
 * Version: 1.0.0
 * Author: PrismUV
 * Author URI: https://prismuv.com
 * License: GPLv2 or later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain: prismuv-analytics-adguard
 * Requires at least: 5.8
 * Requires PHP: 7.4
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'PRISMUV_WP_VERSION', '1.0.0' );
define( 'PRISMUV_OPTION_KEY', 'prismuv_wp_settings' );

/**
 * Default plugin settings.
 */
function prismuv_default_settings() {
	return array(
		'site_id'          => '',
		'upstream_origin'  => 'https://prismuv.com',
		'adguard_mode'     => 'balanced',
		'proxy_mode'       => 'cloudflare',
		'adclient'         => '',
		'skip_admins'      => 1,
		'enable_edge_bots' => 0,
		'edge_secret'      => '',
	);
}

function prismuv_get_settings() {
	$saved = get_option( PRISMUV_OPTION_KEY, array() );
	if ( ! is_array( $saved ) ) {
		$saved = array();
	}
	return wp_parse_args( $saved, prismuv_default_settings() );
}

/**
 * Resolve true visitor IP without falling into the legacy AICP Cloudflare proxy-IP trap.
 * Respects trusted proxy mode: only trusts CF-Connecting-IP when CF-Ray is present (cloudflare mode).
 */
function prismuv_resolve_client_ip( $opts = null ) {
	if ( ! is_array( $opts ) ) {
		$opts = prismuv_get_settings();
	}
	$proxy_mode = isset( $opts['proxy_mode'] ) ? $opts['proxy_mode'] : 'cloudflare';
	$candidates = array();

	if ( 'cloudflare' === $proxy_mode ) {
		if ( ! empty( $_SERVER['HTTP_CF_RAY'] ) && ! empty( $_SERVER['HTTP_CF_CONNECTING_IP'] ) ) {
			$candidates[] = trim( sanitize_text_field( wp_unslash( $_SERVER['HTTP_CF_CONNECTING_IP'] ) ) );
		}
	} elseif ( 'xff' === $proxy_mode ) {
		if ( ! empty( $_SERVER['HTTP_CF_CONNECTING_IP'] ) ) {
			$candidates[] = trim( sanitize_text_field( wp_unslash( $_SERVER['HTTP_CF_CONNECTING_IP'] ) ) );
		}
		if ( ! empty( $_SERVER['HTTP_X_FORWARDED_FOR'] ) ) {
			$xff = explode( ',', sanitize_text_field( wp_unslash( $_SERVER['HTTP_X_FORWARDED_FOR'] ) ) );
			foreach ( $xff as $part ) {
				$candidates[] = trim( $part );
			}
		}
	}

	if ( ! empty( $_SERVER['REMOTE_ADDR'] ) ) {
		$candidates[] = trim( sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) );
	}

	foreach ( $candidates as $ip ) {
		if ( filter_var( $ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE ) ) {
			return $ip;
		}
	}
	return isset( $candidates[0] ) && filter_var( $candidates[0], FILTER_VALIDATE_IP ) ? $candidates[0] : '';
}

/**
 * Print deferred <4KB PrismUV optical analytics & Fail-Open AdGuard tag in <head>.
 * Keeps HTML output deterministic across page caches; /t/v safely exempts verified Google AdSense bots server-side.
 */
function prismuv_render_head_script() {
	if ( is_admin() || is_feed() || is_robots() ) {
		return;
	}
	$opts    = prismuv_get_settings();
	$site_id = sanitize_key( $opts['site_id'] );
	if ( empty( $site_id ) ) {
		return;
	}
	if ( ! empty( $opts['skip_admins'] ) && is_user_logged_in() && current_user_can( 'manage_options' ) ) {
		return;
	}

	$allowed_modes  = array( 'off', 'shadow', 'loose', 'balanced', 'strict' );
	$effective_mode = in_array( $opts['adguard_mode'], $allowed_modes, true ) ? $opts['adguard_mode'] : 'balanced';

	$origin = rtrim( esc_url_raw( $opts['upstream_origin'] ?: 'https://prismuv.com' ), '/' );
	$src    = sprintf( '%s/s/%s/prismuv.js', $origin, rawurlencode( $site_id ) );

	$attrs = sprintf(
		'src="%s" defer data-adguard="%s"',
		esc_url( $src ),
		esc_attr( $effective_mode )
	);
	$adclient = trim( sanitize_text_field( $opts['adclient'] ) );
	if ( ! empty( $adclient ) ) {
		$attrs .= sprintf( ' data-adclient="%s"', esc_attr( $adclient ) );
	}
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- individually escaped above.
	echo "\n<script {$attrs}></script>\n";
}
add_action( 'wp_head', 'prismuv_render_head_script', 2 );

/**
 * Non-blocking AI & Search crawler telemetry on shutdown (zero synchronous IP-API blocking).
 */
function prismuv_report_edge_crawler_shutdown() {
	if ( is_admin() || wp_doing_ajax() || wp_doing_cron() ) {
		return;
	}
	$opts = prismuv_get_settings();
	if ( empty( $opts['enable_edge_bots'] ) || empty( $opts['site_id'] ) || empty( $opts['edge_secret'] ) ) {
		return;
	}
	$ua = isset( $_SERVER['HTTP_USER_AGENT'] ) ? sanitize_text_field( wp_unslash( $_SERVER['HTTP_USER_AGENT'] ) ) : '';
	if ( empty( $ua ) ) {
		return;
	}
	$lower  = strtolower( $ua );
	$tokens = array(
		'oai-searchbot',
		'chatgpt-user',
		'gptbot',
		'claudebot',
		'claude-searchbot',
		'perplexitybot',
		'googlebot',
		'mediapartners-google',
		'adsbot-google',
		'bingbot',
	);
	$matched = false;
	foreach ( $tokens as $tok ) {
		if ( false !== strpos( $lower, $tok ) ) {
			$matched = true;
			break;
		}
	}
	if ( ! $matched ) {
		return;
	}

	$origin = rtrim( esc_url_raw( $opts['upstream_origin'] ?: 'https://prismuv.com' ), '/' );
	$path   = isset( $_SERVER['REQUEST_URI'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REQUEST_URI'] ) ) : '/';
	$code   = function_exists( 'http_response_code' ) ? (int) http_response_code() : 200;
	$ip     = prismuv_resolve_client_ip( $opts );

	if ( function_exists( 'fastcgi_finish_request' ) ) {
		@fastcgi_finish_request();
	}

	wp_remote_post(
		$origin . '/t/edge',
		array(
			'blocking' => false,
			'timeout'  => 1.0,
			'headers'  => array(
				'Content-Type'        => 'application/json',
				'X-Prism-Edge-Secret' => $opts['edge_secret'],
			),
			'body'     => wp_json_encode(
				array(
					'site_id'     => sanitize_key( $opts['site_id'] ),
					'path'        => substr( $path, 0, 300 ),
					'status_code' => $code > 0 ? $code : 200,
					'ua'          => substr( $ua, 0, 300 ),
					'ip'          => $ip,
				)
			),
		)
	);
}
add_action( 'shutdown', 'prismuv_report_edge_crawler_shutdown' );

/**
 * Admin Settings Page (Settings -> PrismUV).
 */
function prismuv_register_admin_menu() {
	add_options_page(
		__( 'PrismUV Analytics & AdGuard', 'prismuv-analytics-adguard' ),
		'PrismUV',
		'manage_options',
		'prismuv-settings',
		'prismuv_render_settings_page'
	);
}
add_action( 'admin_menu', 'prismuv_register_admin_menu' );

function prismuv_register_settings() {
	register_setting(
		'prismuv_settings_group',
		PRISMUV_OPTION_KEY,
		array(
			'type'              => 'array',
			'sanitize_callback' => 'prismuv_sanitize_settings',
			'default'           => prismuv_default_settings(),
		)
	);
}
add_action( 'admin_init', 'prismuv_register_settings' );

function prismuv_sanitize_settings( $input ) {
	$defaults = prismuv_default_settings();
	if ( ! is_array( $input ) ) {
		return $defaults;
	}
	$allowed_modes = array( 'off', 'shadow', 'loose', 'balanced', 'strict' );
	$mode          = isset( $input['adguard_mode'] ) && in_array( $input['adguard_mode'], $allowed_modes, true )
		? $input['adguard_mode']
		: 'balanced';
	$allowed_proxy = array( 'cloudflare', 'xff', 'direct' );
	$proxy_mode    = isset( $input['proxy_mode'] ) && in_array( $input['proxy_mode'], $allowed_proxy, true )
		? $input['proxy_mode']
		: 'cloudflare';

	return array(
		'site_id'          => sanitize_key( isset( $input['site_id'] ) ? $input['site_id'] : '' ),
		'upstream_origin'  => esc_url_raw( ! empty( $input['upstream_origin'] ) ? $input['upstream_origin'] : 'https://prismuv.com' ),
		'adguard_mode'     => $mode,
		'proxy_mode'       => $proxy_mode,
		'adclient'         => sanitize_text_field( isset( $input['adclient'] ) ? $input['adclient'] : '' ),
		'skip_admins'      => ! empty( $input['skip_admins'] ) ? 1 : 0,
		'enable_edge_bots' => ! empty( $input['enable_edge_bots'] ) ? 1 : 0,
		'edge_secret'      => sanitize_text_field( isset( $input['edge_secret'] ) ? $input['edge_secret'] : '' ),
	);
}

function prismuv_render_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$opts       = prismuv_get_settings();
	$detected   = prismuv_resolve_client_ip( $opts );
	$origin_url = rtrim( esc_url_raw( $opts['upstream_origin'] ?: 'https://prismuv.com' ), '/' );
	?>
	<div class="wrap">
		<h1><?php esc_html_e( 'PrismUV Analytics, Fail-Open AdGuard & AI Crawler Radar', 'prismuv-analytics-adguard' ); ?></h1>
		<p>
			<?php esc_html_e( 'Cookieless analytics (<4KB), Cloudflare proxy-safe IVT shielding (Mediapartners-Google never blocked), and zero 503 synchronous PHP lookups.', 'prismuv-analytics-adguard' ); ?>
			<a href="https://prismuv.com/login?mode=signup&next=/app/sites/new" target="_blank" rel="noopener noreferrer" class="button button-secondary" style="margin-left:8px;">
				<?php esc_html_e( 'Get Free Site ID →', 'prismuv-analytics-adguard' ); ?>
			</a>
		</p>
		<form method="post" action="options.php">
			<?php settings_fields( 'prismuv_settings_group' ); ?>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><label for="prismuv_site_id"><?php esc_html_e( 'PrismUV Site ID', 'prismuv-analytics-adguard' ); ?></label></th>
					<td>
						<input id="prismuv_site_id" name="<?php echo esc_attr( PRISMUV_OPTION_KEY ); ?>[site_id]" type="text" class="regular-text" value="<?php echo esc_attr( $opts['site_id'] ); ?>" placeholder="your-site-id" />
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="prismuv_adguard_mode"><?php esc_html_e( 'AdGuard IVT Policy', 'prismuv-analytics-adguard' ); ?></label></th>
					<td>
						<select id="prismuv_adguard_mode" name="<?php echo esc_attr( PRISMUV_OPTION_KEY ); ?>[adguard_mode]">
							<option value="balanced" <?php selected( $opts['adguard_mode'], 'balanced' ); ?>>Balanced (Recommended — 300ms Fail-Open)</option>
							<option value="loose" <?php selected( $opts['adguard_mode'], 'loose' ); ?>>Loose (Strict Datacenter ASNs Only)</option>
							<option value="strict" <?php selected( $opts['adguard_mode'], 'strict' ); ?>>Strict (Max IVT Shield)</option>
							<option value="shadow" <?php selected( $opts['adguard_mode'], 'shadow' ); ?>>Shadow (Observe Only)</option>
							<option value="off" <?php selected( $opts['adguard_mode'], 'off' ); ?>>Off (Analytics Only)</option>
						</select>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="prismuv_proxy_mode"><?php esc_html_e( 'Reverse Proxy / CDN Mode', 'prismuv-analytics-adguard' ); ?></label></th>
					<td>
						<select id="prismuv_proxy_mode" name="<?php echo esc_attr( PRISMUV_OPTION_KEY ); ?>[proxy_mode]">
							<option value="cloudflare" <?php selected( $opts['proxy_mode'], 'cloudflare' ); ?>>Cloudflare Proxy (Trust CF-Connecting-IP only with CF-Ray)</option>
							<option value="xff" <?php selected( $opts['proxy_mode'], 'xff' ); ?>>Trusted Nginx / Load Balancer (Trust X-Forwarded-For)</option>
							<option value="direct" <?php selected( $opts['proxy_mode'], 'direct' ); ?>>Direct Origin (REMOTE_ADDR only)</option>
						</select>
						<p class="description"><?php esc_html_e( 'Prevents client IP header spoofing when submitting /t/edge crawler logs.', 'prismuv-analytics-adguard' ); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="prismuv_adclient"><?php esc_html_e( 'AdSense Publisher ID (Optional)', 'prismuv-analytics-adguard' ); ?></label></th>
					<td>
						<input id="prismuv_adclient" name="<?php echo esc_attr( PRISMUV_OPTION_KEY ); ?>[adclient]" type="text" class="regular-text" value="<?php echo esc_attr( $opts['adclient'] ); ?>" placeholder="ca-pub-0000000000000000" />
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="prismuv_upstream_origin"><?php esc_html_e( 'Script / Telemetry Origin', 'prismuv-analytics-adguard' ); ?></label></th>
					<td>
						<input id="prismuv_upstream_origin" name="<?php echo esc_attr( PRISMUV_OPTION_KEY ); ?>[upstream_origin]" type="url" class="regular-text" value="<?php echo esc_attr( $opts['upstream_origin'] ); ?>" />
						<p class="description"><?php esc_html_e( 'Keep https://prismuv.com or enter your custom first-party Cloudflare Worker origin.', 'prismuv-analytics-adguard' ); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Logged-in Admins', 'prismuv-analytics-adguard' ); ?></th>
					<td>
						<label>
							<input type="checkbox" name="<?php echo esc_attr( PRISMUV_OPTION_KEY ); ?>[skip_admins]" value="1" <?php checked( ! empty( $opts['skip_admins'] ) ); ?> />
							<?php esc_html_e( 'Do not load tracking script for logged-in WordPress Administrators', 'prismuv-analytics-adguard' ); ?>
						</label>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'AI Crawler Edge Reporting (Optional)', 'prismuv-analytics-adguard' ); ?></th>
					<td>
						<label>
							<input type="checkbox" name="<?php echo esc_attr( PRISMUV_OPTION_KEY ); ?>[enable_edge_bots]" value="1" <?php checked( ! empty( $opts['enable_edge_bots'] ) ); ?> />
							<?php esc_html_e( 'Non-blocking shutdown telemetry for OAI-SearchBot, GPTBot, ClaudeBot & PerplexityBot', 'prismuv-analytics-adguard' ); ?>
						</label>
						<br />
						<input name="<?php echo esc_attr( PRISMUV_OPTION_KEY ); ?>[edge_secret]" type="password" class="regular-text" style="margin-top:6px;" value="<?php echo esc_attr( $opts['edge_secret'] ); ?>" placeholder="pve_... (optional Edge Secret from Site Settings)" />
					</td>
				</tr>
			</table>
			<?php submit_button(); ?>
		</form>

		<hr />
		<h2><?php esc_html_e( 'Environment Self-Check', 'prismuv-analytics-adguard' ); ?></h2>
		<ul>
			<li><strong><?php esc_html_e( 'Detected Visitor IP (Proxy-Safe):', 'prismuv-analytics-adguard' ); ?></strong> <code><?php echo esc_html( $detected ?: 'Unavailable' ); ?></code></li>
			<li><strong><?php esc_html_e( 'Mediapartners-Google Protection:', 'prismuv-analytics-adguard' ); ?></strong> <span style="color:#0a7e4b;font-weight:600;">Active (Never Suppressed)</span></li>
			<li><strong><?php esc_html_e( 'Observatory URL:', 'prismuv-analytics-adguard' ); ?></strong> <a href="<?php echo esc_url( $origin_url . '/app' ); ?>" target="_blank" rel="noopener noreferrer"><?php echo esc_html( $origin_url . '/app' ); ?></a></li>
		</ul>
	</div>
	<?php
}
