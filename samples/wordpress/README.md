# WordPress sample — the stack matrix's third real row

A deliberately small WordPress plugin whose only job is to run the [WordPress stack
profile](../../instructions/stacks/wordpress.md)'s documented commands **for real** in CI, so a
profile that goes stale fails loudly instead of silently degrading the kit for the stack
(issue #50, following the pattern of the [PHP](../php/README.md) and
[Python](../python/README.md) rows; the completeness lint in
`scripts/stack-profiles.test.mjs` is the other half).

What sets this row apart: its tests are **loaded in WordPress**. They start the WordPress
test suite on a real database and send requests through the REST server, because that is
where a plugin's defects live — a permission callback, a capability, an argument schema.

What the CI job (`.github/workflows/stacks.yml`, job `wordpress`) proves on every run:

| Gate | Command (from the profile) | Enforced how |
|---|---|---|
| Install | `composer install` | job fails on error — it also installs WordPress and its test suite |
| Lint | `vendor/bin/phpcs` | job fails on findings (WordPress Coding Standards) |
| Tests, loaded in WordPress | `vendor/bin/phpunit` | job fails on failure |
| Coverage ≥ 95% per file | `vendor/bin/phpunit --coverage-clover coverage.xml` under **PCOV** | `scripts/check-clover.mjs coverage.xml 95` |
| E2E | — | **not applicable** and reported as such: the plugin has no screen, only two REST routes, which the tests call through the REST server; the adaptive-gates doctrine forbids scaffolding a framework to fake one |

Notes:

- **The suite gets a database of its own.** On each run it drops WordPress's tables there
  and installs WordPress again. The CI job gives it a MariaDB service container with no
  password, which lives for that job only. `tests/wp-tests-config.php` reads the connection from the
  `WP_TESTS_DB_*` environment variables and stores no credential.
- **`composer.lock` is deliberately not committed**, as for the PHP row, and WordPress is a
  dev dependency with no upper bound: the sample runs on the current WordPress release, so
  a release that breaks the profile's commands surfaces here first. PHPUnit stays on 9.x on
  purpose — the WordPress test suite does not run on PHPUnit 10+ yet (see the profile).
- **The main plugin file is covered by a test that loads it again**
  (`tests/test-plugin-load.php`). The bootstrap loads the plugin before PHPUnit starts
  collecting coverage, so without that test the file reports 0% while every route works.
  The profile describes the trap; this is the way out that excludes nothing.
- The classes under test mirror the kit's own coverage gate, like the PHP and Python
  samples', which keeps the rows comparable. Here the bar is a WordPress option and the
  verdict a REST route, so the tests exercise WordPress, not plain PHP.
- PCOV reports no branch data, so `check-clover.mjs` prints branches as n/a, as for the
  PHP row.

Run it locally (PHP with PCOV or Xdebug, Composer, and a MySQL or MariaDB server with a
database to spare — **the suite drops WordPress's tables in it**):

```bash
cd samples/wordpress
composer install
export WP_TESTS_DB_NAME=wordpress_test WP_TESTS_DB_USER=<user> WP_TESTS_DB_PASSWORD=<password>
vendor/bin/phpcs
vendor/bin/phpunit --coverage-clover coverage.xml
node ../../scripts/check-clover.mjs coverage.xml 95
```
