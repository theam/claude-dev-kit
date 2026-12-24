<?php
/**
 * Tests of the REST routes: who may call them and what they accept.
 *
 * @package DevKitSample
 */

use DevKitSample\Coverage_Gate;

/**
 * Requests go through the REST server, so permission and validation
 * callbacks run exactly as they do for a real HTTP request.
 */
class Test_Rest_Routes extends WP_Test_REST_TestCase {

	/**
	 * Starts a REST server; the plugin registers its routes on "rest_api_init".
	 */
	public function set_up() {
		parent::set_up();

		global $wp_rest_server;
		$wp_rest_server = new Spy_REST_Server();
		do_action( 'rest_api_init', $wp_rest_server );
	}

	/**
	 * Drops the REST server, so that the next test starts its own.
	 */
	public function tear_down() {
		global $wp_rest_server;
		$wp_rest_server = null;

		parent::tear_down();
	}

	/**
	 * Reading a verdict needs no account: neither it nor the bar is private.
	 */
	public function test_a_visitor_reads_a_verdict() {
		$request = new WP_REST_Request( 'GET', '/dev-kit-sample/v1/verdict' );
		$request->set_query_params(
			array(
				'lines'    => '96.5',
				'branches' => '95',
			)
		);

		$response = rest_do_request( $request );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame(
			array(
				'verdict' => 'PASS',
				'bar'     => Coverage_Gate::DEFAULT_BAR,
			),
			$response->get_data()
		);
	}

	/**
	 * Input is validated at the boundary, before the callback runs.
	 *
	 * @dataProvider data_invalid_coverage
	 *
	 * @param array $params The query parameters.
	 */
	public function test_invalid_coverage_is_refused( $params ) {
		$request = new WP_REST_Request( 'GET', '/dev-kit-sample/v1/verdict' );
		$request->set_query_params( $params );

		$this->assertErrorResponse( 'rest_invalid_param', rest_do_request( $request ), 400 );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public static function data_invalid_coverage() {
		return array(
			'above 100'    => array(
				array(
					'lines'    => '101',
					'branches' => '50',
				),
			),
			'below 0'      => array(
				array(
					'lines'    => '50',
					'branches' => '-1',
				),
			),
			'not a number' => array(
				array(
					'lines'    => 'most',
					'branches' => '50',
				),
			),
		);
	}

	/**
	 * Both figures are required.
	 */
	public function test_missing_coverage_is_refused() {
		$request = new WP_REST_Request( 'GET', '/dev-kit-sample/v1/verdict' );
		$request->set_query_params( array( 'lines' => '96' ) );

		$this->assertErrorResponse( 'rest_missing_callback_param', rest_do_request( $request ), 400 );
	}

	/**
	 * The bar is a site setting: changing it takes the "manage_options" capability.
	 */
	public function test_a_visitor_cannot_change_the_bar() {
		$response = rest_do_request( $this->request_to_set_the_bar( 50 ) );

		$this->assertErrorResponse( 'rest_forbidden', $response, 401 );
		$this->assertFalse( get_option( Coverage_Gate::OPTION ) );
	}

	/**
	 * Being logged in is not enough.
	 */
	public function test_a_subscriber_cannot_change_the_bar() {
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );

		$response = rest_do_request( $this->request_to_set_the_bar( 50 ) );

		$this->assertErrorResponse( 'rest_forbidden', $response, 403 );
		$this->assertFalse( get_option( Coverage_Gate::OPTION ) );
	}

	/**
	 * An administrator stores a bar, and verdicts follow it.
	 */
	public function test_an_administrator_changes_the_bar() {
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );

		$response = rest_do_request( $this->request_to_set_the_bar( 80 ) );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( array( 'bar' => 80.0 ), $response->get_data() );
		$this->assertSame( 'PASS', Coverage_Gate::verdict( 85.0, 80.0 ) );
	}

	/**
	 * An administrator's input is validated like anyone else's.
	 */
	public function test_a_bar_above_100_is_refused() {
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );

		$response = rest_do_request( $this->request_to_set_the_bar( 150 ) );

		$this->assertErrorResponse( 'rest_invalid_param', $response, 400 );
		$this->assertFalse( get_option( Coverage_Gate::OPTION ) );
	}

	/**
	 * Builds the request that stores a bar.
	 *
	 * @param int $bar The bar, in percent.
	 * @return WP_REST_Request
	 */
	private function request_to_set_the_bar( $bar ) {
		$request = new WP_REST_Request( 'POST', '/dev-kit-sample/v1/bar' );
		$request->set_body_params( array( 'bar' => $bar ) );

		return $request;
	}
}
