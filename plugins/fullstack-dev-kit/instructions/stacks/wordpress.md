# WordPress — stack profile

> **Install/lint/tests/coverage verified in CI.** The Stacks workflow runs this profile's install, lint, test, and coverage commands (Composer-installed test suite, PCOV driver) against the real plugin in `samples/wordpress/` on every change to either — a stale command fails loudly. The `install-wp-tests.sh` and wp-env setups and E2E remain iteration zero: if you run them daily, corrections are very welcome via PR (see [README](./README.md)).

Baseline for WordPress plugins and themes, WooCommerce extensions included. The repo's `CLAUDE.md` and its `composer.json`/`package.json` scripts win over this. Builds on [`php`](./php.md), and on [`node`](./node.md) when there is a JS build.

## Detect
A PHP file with a `Plugin Name:` header, or `style.css` with a `Theme Name:` header. Also `.wp-env.json`, `"type": "wordpress-plugin"` in `composer.json`, `@wordpress/scripts` in `package.json`.

## Commands
- Install: `composer install` (plus `npm ci` with a `package.json`). Build: `npm run build` (`wp-scripts build`).
- Lint: `vendor/bin/phpcs` (WordPress Coding Standards, ruleset in `phpcs.xml.dist`); JS/CSS: `npx wp-scripts lint-js` and `lint-style`.
- Tests: `vendor/bin/phpunit`. They load WordPress, so they need its test suite and an empty MySQL/MariaDB database, set up the way the repo already does:
  - **Composer** (`wp-phpunit/wp-phpunit` plus a core package such as `roots/wordpress-full`): `composer install` is the whole setup; `WP_PHPUNIT__TESTS_CONFIG` points to the file that names the database.
  - **`bin/install-wp-tests.sh`** (from `wp scaffold plugin-tests`): once, `bash bin/install-wp-tests.sh <db> <user> <pass> [host] [wp-version]`.
  - **wp-env** (`.wp-env.json`, Docker): `npx wp-env start`, then `npx wp-env run cli --env-cwd=wp-content/plugins/<folder> vendor/bin/phpunit` (`tests-cli` where the tests environment exists).
- Tests with coverage: `vendor/bin/phpunit --coverage-clover coverage.xml`.

## Coverage
- Report: `coverage.xml` (**Clover**); a driver is required, as in `php`. wp-env only has Xdebug: `npx wp-env start --xdebug=coverage`.
- Scope it with `<coverage><include>` in `phpunit.xml.dist` (PHPUnit 9; `<source>` is 10+).
- **Load-time lines report as uncovered**: the plugin loads in the bootstrap, before coverage starts. That hits the main file's hook registration and the `defined( 'ABSPATH' ) || exit;` guard opening a file — one guard takes a 5-statement file to 83%. Cover the main file with a test that loads it again (see the sample); report a guard line, never annotate it away.

## E2E
- **Playwright**: `npx wp-scripts test-playwright`, with the `@wordpress/e2e-test-utils-playwright` fixtures; tests in `specs/`. It targets `WP_BASE_URL`, else the wp-env environment of the current directory — start it first.
- `wp-scripts test-e2e` is that runner only from `@wordpress/scripts` 33 (Puppeteer before): prefer the repo's `test:e2e` script.

## Conventions & gotchas
- **PHPUnit 9.x with `yoast/phpunit-polyfills`.** The WordPress test suite does not run on PHPUnit 10+ yet: `@dataProvider`, not attributes, and `php`'s PHPUnit 12 notes don't apply.
- **The suite drops WordPress's tables in its database and reinstalls, on each run.** Never give it a site's database. wp-env builds its config from the environment's own `wp-config.php`, so running it in `cli` resets the development site: use the tests environment, or a second one started with `--config`.
- No database is an environment problem, not a failing test: the run stops at "Error establishing a database connection".
- Tests extend `WP_UnitTestCase` (`WP_Test_REST_TestCase` for routes); fixtures are `set_up()`/`tear_down()` (snake_case, call the parent); data comes from `self::factory()`. Each test is a rolled-back transaction: no clean-up, except for what `wpSetUpBeforeClass()` creates.
- Two suites are common (plain unit tests; tests loaded in WordPress, often a second config file): run both, since code that calls WordPress is only covered by the second.
- Security pass: every `register_rest_route()` has a `permission_callback` (`current_user_can()`, or a deliberate `__return_true`); form and AJAX handlers check a nonce **and** a capability; SQL goes through `$wpdb->prepare()`; sanitize input, escape output late (`esc_html()`, `esc_attr()`, `esc_url()`).
- WooCommerce extensions: the test bootstrap loads WooCommerce before the plugin and runs `WC_Install::install()`.

## Docs
Writing tests: <https://make.wordpress.org/core/handbook/testing/automated-testing/writing-phpunit-tests/> · PHPUnit versions: <https://make.wordpress.org/core/handbook/references/phpunit-compatibility-and-wordpress-versions/> · wp-env: <https://github.com/WordPress/gutenberg/tree/trunk/packages/env> · wp-phpunit: <https://github.com/wp-phpunit/docs>
