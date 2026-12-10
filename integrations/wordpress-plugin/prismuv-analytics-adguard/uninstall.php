<?php
/**
 * Uninstall handler for PrismUV Analytics, Fail-Open AdGuard & AI Crawler Radar.
 *
 * @package PrismUVAnalyticsAdGuard
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

delete_option( 'prismuv_wp_settings' );
