<?php
/**
 * Uninstall handler for PrismUV Analytics.
 *
 * @package PrismUVAnalytics
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

delete_option( 'prismuv_wp_settings' );
