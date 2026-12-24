<?php
/**
 * Tests of what loading the plugin does.
 *
 * @package DevKitSample
 */

use DevKitSample\Rest_Routes;

/**
 * The bootstrap loads the plugin before PHPUnit starts collecting coverage, so
 * the main file reports 0% however well it works. Loading it again from a test
 * puts its lines under test like any others.
 */
class Test_Plugin_Load extends WP_UnitTestCase {

	/**
	 * Loading the plugin hooks its routes on "rest_api_init".
	 */
	public function test_loading_the_plugin_hooks_its_routes() {
		remove_action( 'rest_api_init', array( Rest_Routes::class, 'register' ) );

		require dirname( __DIR__ ) . '/dev-kit-sample.php';

		$this->assertSame( 10, has_action( 'rest_api_init', array( Rest_Routes::class, 'register' ) ) );
	}
}
