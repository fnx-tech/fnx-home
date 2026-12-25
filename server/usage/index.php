<?php
declare(strict_types=1);

/**
 * POST /usage. Limited per network (`usage.limit`, 1500 per 10 minutes: a mobile network shares one address). Checks the events against the lists in `usage.*` and passes them to Matomo (`matomo.url`, `matomo.site_id`).
 * A missing `matomo.url` accepts and drops them.
 */
require_once __DIR__ . '/../lib/app.php';
require_once __DIR__ . '/lib.php';

fnx_run(static function (Config $config, Request $request): Response {
    $limited = fnx_rate_guard($config, $request, 'usage', 'usage', 1500, 600);
    if ($limited !== null) {
        return $limited;
    }
    $list = static fn (string $key, array $default = []): array => array_values(array_filter((array) $config->get($key, $default), 'is_string'));
    return fnx_usage_handle(
        $request,
        $list('usage.allowed_tools'),
        array_merge($list('usage.allowed_widgets'), fnx_usage_store_ids((string) ($config->get('usage.store_list') ?? dirname(__DIR__, 2) . '/widgets/store.json'))),
        $list('usage.allowed_languages', ['en', 'ar']),
        (string) $config->get('matomo.url', ''),
        (int) $config->get('matomo.site_id', 1),
    );
}, 4096);
