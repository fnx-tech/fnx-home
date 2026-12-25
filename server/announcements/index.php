<?php
declare(strict_types=1);

/** GET /announcements: the file the owner uploads, checked, with an ETag. Limited per network (`announcements.limit`, 600 per 10 minutes). Nothing else about the visitor is read. */
require_once __DIR__ . '/../lib/app.php';
require_once __DIR__ . '/lib.php';

fnx_run(static function (Config $config, Request $request): Response {
    if (($wrong = fnx_only($request, 'GET')) !== null) {
        return $wrong;
    }
    $limited = fnx_rate_guard($config, $request, 'announcements', 'announcements', 600, 600);
    if ($limited !== null) {
        return $limited;
    }
    $file = $config->get('announcements.file') ?? $config->dataDir() . '/announcements.json';
    $text = @file_get_contents((string) $file);
    return fnx_announcements_answer($text === false ? null : $text, $request->header('If-None-Match'));
});
