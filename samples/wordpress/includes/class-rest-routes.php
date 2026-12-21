<?php
/**
 * The REST routes.
 *
 * @package DevKitSample
 */

namespace DevKitSample;

use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

/**
 * Exposes the gate over the REST API.
 */
class Rest_Routes {

	/**
	 * The namespace of the routes.
	 */
	const REST_NAMESPACE = 'dev-kit-sample/v1';

	/**
	 * Registers the routes. Hooked on "rest_api_init".
	 */
	public static function register(): void {
		register_rest_route(
			self::REST_NAMESPACE,
			'/verdict',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( self::class, 'read_verdict' ),
				// Public on purpose: a verdict and the bar it is measured against are not private.
				'permission_callback' => '__return_true',
				'args'                => array(
					'lines'    => self::percentage(),
					'branches' => self::percentage(),
				),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/bar',
			array(
				'methods'             => WP_REST_Server::EDITABLE,
				'callback'            => array( self::class, 'store_bar' ),
				'permission_callback' => array( self::class, 'may_change_the_bar' ),
				'args'                => array(
					'bar' => self::percentage(),
				),
			)
		);
	}

	/**
	 * Whether the current user may change the bar: a site setting.
	 *
	 * @return bool
	 */
	public static function may_change_the_bar(): bool {
		return current_user_can( 'manage_options' );
	}

	/**
	 * The schema of a required percentage. The REST server validates against it
	 * and casts the value to a float before the callback runs.
	 *
	 * @return array
	 */
	private static function percentage(): array {
		return array(
			'type'     => 'number',
			'minimum'  => 0,
			'maximum'  => 100,
			'required' => true,
		);
	}

	/**
	 * GET /verdict.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response
	 */
	public static function read_verdict( WP_REST_Request $request ): WP_REST_Response {
		return new WP_REST_Response(
			array(
				'verdict' => Coverage_Gate::verdict( $request['lines'], $request['branches'] ),
				'bar'     => Coverage_Gate::bar(),
			)
		);
	}

	/**
	 * POST /bar.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response
	 */
	public static function store_bar( WP_REST_Request $request ): WP_REST_Response {
		update_option( Coverage_Gate::OPTION, $request['bar'] );

		return new WP_REST_Response( array( 'bar' => Coverage_Gate::bar() ) );
	}
}
