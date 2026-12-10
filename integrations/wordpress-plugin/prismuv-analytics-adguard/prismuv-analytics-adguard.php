<?php
/**
 * Plugin Name: PrismUV Analytics, Fail-Open AdGuard & AI Crawler Radar
 * Plugin URI: https://prismuv.com/integrations/wordpress
 * Description: Cookieless web analytics (<5KB), Cloudflare-safe Fail-Open invalid traffic protection, and non-blocking AI search crawler reporting.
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
 * Return default plugin settings.
 *
 * @return array<string, mixed>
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

/**
 * Retrieve saved plugin settings merged with defaults.
 *
 * @return array<string, mixed>
 */
function prismuv_get_settings() {
	$saved = get_option( PRISMUV_OPTION_KEY, array() );
	if ( ! is_array( $saved ) ) {
		$saved = array();
	}
	return wp_parse_args( $saved, prismuv_default_settings() );
}

/**
 * Normalize the configured HTTPS upstream origin.
 *
 * @param string $raw_origin Candidate origin URL.
 * @return string
 */
function prismuv_normalize_origin( $raw_origin ) {
	$clean = esc_url_raw( trim( (string) $raw_origin ), array( 'https' ) );
	if ( empty( $clean ) ) {
		return 'https://prismuv.com';
	}
	return rtrim( $clean, '/' );
}

/**
 * Resolve true visitor IP safely behind Cloudflare or trusted proxies.
 * Trusts CF-Connecting-IP only when CF-Ray is present in cloudflare mode.
 *
 * @param array<string, mixed>|null $opts Optional settings array.
 * @return string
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
 * Enqueue the deferred PrismUV optical analytics and Fail-Open IVT protection script.
 * Keeps cached HTML identical across requests; server-side /t/v exempts verified ad crawlers.
 */
function prismuv_enqueue_frontend_script() {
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

	$origin = prismuv_normalize_origin( isset( $opts['upstream_origin'] ) ? $opts['upstream_origin'] : 'https://prismuv.com' );
	$src    = sprintf( '%s/s/%s/prismuv.js', $origin, rawurlencode( $site_id ) );

	wp_enqueue_script( 'prismuv-analytics-adguard', $src, array(), PRISMUV_WP_VERSION, false );
}
add_action( 'wp_enqueue_scripts', 'prismuv_enqueue_frontend_script', 20 );

/**
 * Add defer and Fail-Open IVT Guard data attributes to the enqueued PrismUV script tag.
 *
 * @param string $tag    The generated <script> HTML tag.
 * @param string $handle The registered script handle.
 * @param string $src    The script source URL.
 * @return string
 */
function prismuv_filter_script_tag( $tag, $handle, $src ) {
	if ( 'prismuv-analytics-adguard' !== $handle ) {
		return $tag;
	}

	$opts           = prismuv_get_settings();
	$allowed_modes  = array( 'off', 'shadow', 'loose', 'balanced', 'strict' );
	$effective_mode = in_array( $opts['adguard_mode'], $allowed_modes, true ) ? $opts['adguard_mode'] : 'balanced';
	$adclient       = isset( $opts['adclient'] ) ? trim( sanitize_text_field( $opts['adclient'] ) ) : '';
	if ( ! preg_match( '/^ca-pub-\d{10,20}$/', $adclient ) ) {
		$adclient = '';
	}

	if ( class_exists( 'WP_HTML_Tag_Processor' ) ) {
		$processor = new WP_HTML_Tag_Processor( $tag );
		if ( $processor->next_tag( array( 'tag_name' => 'script' ) ) ) {
			$processor->set_attribute( 'defer', true );
			$processor->set_attribute( 'data-adguard', $effective_mode );
			if ( '' !== $adclient ) {
				$processor->set_attribute( 'data-adclient', $adclient );
			}
			return $processor->get_updated_html();
		}
	}

	$extra = sprintf( ' defer data-adguard="%s"', esc_attr( $effective_mode ) );
	if ( '' !== $adclient ) {
		$extra .= sprintf( ' data-adclient="%s"', esc_attr( $adclient ) );
	}
	return preg_replace( '/<script\b/', '<script' . $extra, $tag, 1 );
}
add_filter( 'script_loader_tag', 'prismuv_filter_script_tag', 10, 3 );

/**
 * Forward non-blocking AI and search crawler hits on shutdown when explicitly enabled.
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

	$origin = prismuv_normalize_origin( isset( $opts['upstream_origin'] ) ? $opts['upstream_origin'] : 'https://prismuv.com' );
	$path   = isset( $_SERVER['REQUEST_URI'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REQUEST_URI'] ) ) : '/';
	$code   = function_exists( 'http_response_code' ) ? (int) http_response_code() : 200;
	$ip     = prismuv_resolve_client_ip( $opts );

	if ( function_exists( 'fastcgi_finish_request' ) ) {
		fastcgi_finish_request();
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
 * Register Settings -> PrismUV admin page.
 */
function prismuv_register_admin_menu() {
	add_options_page(
		__( 'PrismUV Analytics & Fail-Open IVT Guard', 'prismuv-analytics-adguard' ),
		__( 'PrismUV', 'prismuv-analytics-adguard' ),
		'manage_options',
		'prismuv-settings',
		'prismuv_render_settings_page'
	);
}
add_action( 'admin_menu', 'prismuv_register_admin_menu' );

/**
 * Add direct Settings shortcut on the Plugins screen.
 *
 * @param array<int, string> $links Existing plugin action links.
 * @return array<int, string>
 */
function prismuv_add_action_links( $links ) {
	$url      = admin_url( 'options-general.php?page=prismuv-settings' );
	$settings = sprintf(
		'<a href="%s">%s</a>',
		esc_url( $url ),
		esc_html__( 'Settings', 'prismuv-analytics-adguard' )
	);
	array_unshift( $links, $settings );
	return $links;
}
add_filter( 'plugin_action_links_' . plugin_basename( __FILE__ ), 'prismuv_add_action_links' );

/**
 * Register plugin option storage and sanitization callback.
 */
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

/**
 * Sanitize plugin settings before persisting.
 *
 * @param mixed $input Raw option payload.
 * @return array<string, mixed>
 */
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

	$raw_adclient = isset( $input['adclient'] ) ? trim( sanitize_text_field( $input['adclient'] ) ) : '';
	$adclient     = preg_match( '/^ca-pub-\d{10,20}$/', $raw_adclient ) ? $raw_adclient : '';

	$origin = prismuv_normalize_origin( isset( $input['upstream_origin'] ) ? $input['upstream_origin'] : 'https://prismuv.com' );

	return array(
		'site_id'          => sanitize_key( isset( $input['site_id'] ) ? $input['site_id'] : '' ),
		'upstream_origin'  => $origin,
		'adguard_mode'     => $mode,
		'proxy_mode'       => $proxy_mode,
		'adclient'         => $adclient,
		'skip_admins'      => ! empty( $input['skip_admins'] ) ? 1 : 0,
		'enable_edge_bots' => ! empty( $input['enable_edge_bots'] ) ? 1 : 0,
		'edge_secret'      => trim( sanitize_text_field( isset( $input['edge_secret'] ) ? $input['edge_secret'] : '' ) ),
	);
}

/**
 * Render the Settings -> PrismUV options page.
 */
function prismuv_render_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$opts       = prismuv_get_settings();
	$detected   = prismuv_resolve_client_ip( $opts );
	$origin_url = prismuv_normalize_origin( isset( $opts['upstream_origin'] ) ? $opts['upstream_origin'] : 'https://prismuv.com' );
	?>
	<div class="wrap">
		<h1><?php esc_html_e( 'PrismUV Analytics, Fail-Open IVT Guard & AI Crawler Radar', 'prismuv-analytics-adguard' ); ?></h1>
		<p>
			<?php esc_html_e( 'Cookieless analytics (<5KB), Cloudflare proxy-safe invalid traffic protection (Mediapartners-Google never blocked), and zero 503 synchronous PHP lookups.', 'prismuv-analytics-adguard' ); ?>
			<a href="https://prismuv.com/login?mode=signup&next=/app/sites/new" target="_blank" rel="noopener noreferrer" class="button button-secondary" style="margin-left:8px;">
				<?php esc_html_e( 'Get Free Site ID', 'prismuv-analytics-adguard' ); ?> &rarr;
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
					<th scope="row"><label for="prismuv_adguard_mode"><?php esc_html_e( 'Invalid Traffic (IVT) Protection Policy', 'prismuv-analytics-adguard' ); ?></label></th>
					<td>
						<select id="prismuv_adguard_mode" name="<?php echo esc_attr( PRISMUV_OPTION_KEY ); ?>[adguard_mode]">
							<option value="balanced" <?php selected( $opts['adguard_mode'], 'balanced' ); ?>><?php esc_html_e( 'Balanced (Recommended — 300ms Fail-Open)', 'prismuv-analytics-adguard' ); ?></option>
							<option value="loose" <?php selected( $opts['adguard_mode'], 'loose' ); ?>><?php esc_html_e( 'Loose (Strict Datacenter ASNs Only)', 'prismuv-analytics-adguard' ); ?></option>
							<option value="strict" <?php selected( $opts['adguard_mode'], 'strict' ); ?>><?php esc_html_e( 'Strict (Max IVT Shield)', 'prismuv-analytics-adguard' ); ?></option>
							<option value="shadow" <?php selected( $opts['adguard_mode'], 'shadow' ); ?>><?php esc_html_e( 'Shadow (Observe Only)', 'prismuv-analytics-adguard' ); ?></option>
							<option value="off" <?php selected( $opts['adguard_mode'], 'off' ); ?>><?php esc_html_e( 'Off (Analytics Only)', 'prismuv-analytics-adguard' ); ?></option>
						</select>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="prismuv_proxy_mode"><?php esc_html_e( 'Reverse Proxy / CDN Mode', 'prismuv-analytics-adguard' ); ?></label></th>
					<td>
						<select id="prismuv_proxy_mode" name="<?php echo esc_attr( PRISMUV_OPTION_KEY ); ?>[proxy_mode]">
							<option value="cloudflare" <?php selected( $opts['proxy_mode'], 'cloudflare' ); ?>><?php esc_html_e( 'Cloudflare Proxy (Trust CF-Connecting-IP only with CF-Ray)', 'prismuv-analytics-adguard' ); ?></option>
							<option value="xff" <?php selected( $opts['proxy_mode'], 'xff' ); ?>><?php esc_html_e( 'Trusted Nginx / Load Balancer (Trust X-Forwarded-For)', 'prismuv-analytics-adguard' ); ?></option>
							<option value="direct" <?php selected( $opts['proxy_mode'], 'direct' ); ?>><?php esc_html_e( 'Direct Origin (REMOTE_ADDR only)', 'prismuv-analytics-adguard' ); ?></option>
						</select>
						<p class="description"><?php esc_html_e( 'Prevents client IP header spoofing when submitting /t/edge crawler logs.', 'prismuv-analytics-adguard' ); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="prismuv_adclient"><?php esc_html_e( 'Ad Publisher Client ID (Optional)', 'prismuv-analytics-adguard' ); ?></label></th>
					<td>
						<input id="prismuv_adclient" name="<?php echo esc_attr( PRISMUV_OPTION_KEY ); ?>[adclient]" type="text" class="regular-text" value="<?php echo esc_attr( $opts['adclient'] ); ?>" placeholder="ca-pub-0000000000000000" />
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="prismuv_upstream_origin"><?php esc_html_e( 'Script / Telemetry Origin', 'prismuv-analytics-adguard' ); ?></label></th>
					<td>
						<input id="prismuv_upstream_origin" name="<?php echo esc_attr( PRISMUV_OPTION_KEY ); ?>[upstream_origin]" type="url" class="regular-text" value="<?php echo esc_attr( $opts['upstream_origin'] ); ?>" />
						<p class="description"><?php esc_html_e( 'Keep https://prismuv.com or enter your custom first-party HTTPS proxy origin.', 'prismuv-analytics-adguard' ); ?></p>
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
			<li><strong><?php esc_html_e( 'Detected Visitor IP (Proxy-Safe):', 'prismuv-analytics-adguard' ); ?></strong> <code><?php echo esc_html( $detected ? $detected : __( 'Unavailable', 'prismuv-analytics-adguard' ) ); ?></code></li>
			<li><strong><?php esc_html_e( 'Mediapartners-Google Protection:', 'prismuv-analytics-adguard' ); ?></strong> <span style="color:#0a7e4b;font-weight:600;"><?php esc_html_e( 'Active (Never Suppressed)', 'prismuv-analytics-adguard' ); ?></span></li>
			<li><strong><?php esc_html_e( 'Observatory URL:', 'prismuv-analytics-adguard' ); ?></strong> <a href="<?php echo esc_url( $origin_url . '/app' ); ?>" target="_blank" rel="noopener noreferrer"><?php echo esc_html( $origin_url . '/app' ); ?></a></li>
		</ul>
	</div>
	<?php
}
