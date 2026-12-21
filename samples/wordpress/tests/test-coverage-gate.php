<?php
/**
 * Tests of the verdict the gate gives.
 *
 * @package DevKitSample
 */

use DevKitSample\Coverage_Gate;

/**
 * The gate reads its bar from a WordPress option, so these tests need WordPress.
 */
class Test_Coverage_Gate extends WP_UnitTestCase {

	/**
	 * With no bar stored, the kit's default of 95 applies.
	 */
	public function test_coverage_at_the_default_bar_passes() {
		$this->assertSame( 'PASS', Coverage_Gate::verdict( 95.0, 95.0 ) );
	}

	/**
	 * Lines are reported first, as in the kit's own table.
	 *
	 * @dataProvider data_coverage_below_the_bar
	 *
	 * @param float  $lines    Line coverage.
	 * @param float  $branches Branch coverage.
	 * @param string $expected The verdict.
	 */
	public function test_coverage_below_the_bar_fails( $lines, $branches, $expected ) {
		$this->assertSame( $expected, Coverage_Gate::verdict( $lines, $branches ) );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public static function data_coverage_below_the_bar() {
		return array(
			'lines below the bar'    => array( 94.9, 100.0, 'FAIL_LINES' ),
			'branches below the bar' => array( 96.0, 90.0, 'FAIL_BRANCHES' ),
			'both below the bar'     => array( 10.0, 10.0, 'FAIL_LINES' ),
		);
	}

	/**
	 * A site stores its own bar in an option.
	 */
	public function test_a_stored_bar_moves_the_threshold() {
		update_option( Coverage_Gate::OPTION, 80 );

		$this->assertSame( 'PASS', Coverage_Gate::verdict( 85.0, 80.0 ) );
		$this->assertSame( 'FAIL_LINES', Coverage_Gate::verdict( 79.9, 100.0 ) );
	}
}
