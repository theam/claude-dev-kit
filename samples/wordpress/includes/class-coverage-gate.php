<?php
/**
 * The coverage gate.
 *
 * @package DevKitSample
 */

namespace DevKitSample;

/**
 * Tells whether a file's coverage meets the bar.
 */
class Coverage_Gate {

	/**
	 * The option a site stores its own bar in.
	 */
	const OPTION = 'dev_kit_sample_bar';

	/**
	 * The kit's default bar, in percent.
	 */
	const DEFAULT_BAR = 95.0;

	/**
	 * The bar in force: the one the site stored, or the kit's default.
	 *
	 * @return float
	 */
	public static function bar(): float {
		return (float) get_option( self::OPTION, self::DEFAULT_BAR );
	}

	/**
	 * PASS, FAIL_LINES or FAIL_BRANCHES. Lines are reported first.
	 *
	 * @param float $lines    Line coverage, 0 to 100.
	 * @param float $branches Branch coverage, 0 to 100.
	 * @return string
	 */
	public static function verdict( float $lines, float $branches ): string {
		$bar = self::bar();

		if ( $lines < $bar ) {
			return 'FAIL_LINES';
		}

		return $branches < $bar ? 'FAIL_BRANCHES' : 'PASS';
	}
}
