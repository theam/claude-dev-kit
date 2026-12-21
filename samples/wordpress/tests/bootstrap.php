<?php
/**
 * PHPUnit bootstrap: starts the WordPress test suite with this plugin loaded.
 *
 * @package DevKitSample
 */

// Composer's autoloader loads the PHPUnit Polyfills, which the WordPress test
// suite requires, and exports WP_PHPUNIT__DIR, the path of that suite.
require_once dirname( __DIR__ ) . '/vendor/autoload.php';

$dev_kit_sample_tests_dir = getenv( 'WP_PHPUNIT__DIR' );

if ( ! $dev_kit_sample_tests_dir || ! file_exists( $dev_kit_sample_tests_dir . '/includes/functions.php' ) ) {
	echo 'The WordPress test suite was not found. Run "composer install" first.' . PHP_EOL;
	exit( 1 );
}

// Gives access to tests_add_filter().
require_once $dev_kit_sample_tests_dir . '/includes/functions.php';

// Load the plugin the way WordPress does, before the "init" hook runs.
tests_add_filter(
	'muplugins_loaded',
	static function () {
		require dirname( __DIR__ ) . '/dev-kit-sample.php';
	}
);

// Start the WordPress test environment. It installs WordPress in the database
// named in tests/wp-tests-config.php, dropping WordPress's tables there first.
require $dev_kit_sample_tests_dir . '/includes/bootstrap.php';
