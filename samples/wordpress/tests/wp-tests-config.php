<?php
/**
 * Configuration of the WordPress test suite for this sample.
 *
 * Every time it runs, the suite DROPS the WordPress tables that carry the prefix
 * below from the database named here, then installs WordPress again. Point it
 * at a database that holds nothing else.
 *
 * @package DevKitSample
 */

// WordPress core, where Composer installs it (roots/wordpress-full).
define( 'ABSPATH', dirname( __DIR__ ) . '/wordpress/' );

// The defaults are those of the database service in the Stacks CI job. Set the
// environment variables to run the suite elsewhere: no credential is kept here.
define( 'DB_NAME', getenv( 'WP_TESTS_DB_NAME' ) ? getenv( 'WP_TESTS_DB_NAME' ) : 'wordpress_test' );
define( 'DB_USER', getenv( 'WP_TESTS_DB_USER' ) ? getenv( 'WP_TESTS_DB_USER' ) : 'root' );
define( 'DB_PASSWORD', getenv( 'WP_TESTS_DB_PASSWORD' ) ? getenv( 'WP_TESTS_DB_PASSWORD' ) : '' );
define( 'DB_HOST', getenv( 'WP_TESTS_DB_HOST' ) ? getenv( 'WP_TESTS_DB_HOST' ) : '127.0.0.1' );
define( 'DB_CHARSET', 'utf8mb4' );
define( 'DB_COLLATE', '' );

$table_prefix = 'wptests_';

define( 'WP_TESTS_DOMAIN', 'example.org' );
define( 'WP_TESTS_EMAIL', 'admin@example.org' );
define( 'WP_TESTS_TITLE', 'Dev Kit Sample' );
define( 'WP_PHP_BINARY', 'php' );
define( 'WP_DEBUG', true );
