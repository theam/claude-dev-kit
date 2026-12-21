<?php
/**
 * Plugin Name: Dev Kit Sample
 * Description: Reports the kit's coverage verdict over the REST API. A test fixture, not a product.
 * Version:     0.1.0
 * Requires PHP: 7.4
 * License:     Apache-2.0
 *
 * @package DevKitSample
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/includes/class-coverage-gate.php';
require_once __DIR__ . '/includes/class-rest-routes.php';

add_action( 'rest_api_init', array( DevKitSample\Rest_Routes::class, 'register' ) );
