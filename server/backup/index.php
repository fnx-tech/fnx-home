<?php
declare(strict_types=1);

/**
 * /backup/code, /backup/session, /backup/snapshots[/<id>], /backup/account (see contracts/server.md).
 * Needs PHP's sodium extension; mails the code through `fnx_mailer()` (Resend, or PHP's `mail()` when no key is set).
 * A snapshot is held in memory while it is encrypted, so memory_limit must be at least 3 times the quota.
 */
require_once __DIR__ . '/../lib/app.php';
require_once __DIR__ . '/lib.php';

// Only an upload may be big (the quota plus the wrapper); everything else is a few bytes, so a stranger cannot make PHP read 50 MB.
// An upload must carry a live session before its body is read.
fnx_run(
    static fn (Config $config, Request $request): Response => BackupService::fromConfig($config)->handle($request),
    static fn (Config $config): int => ($_SERVER['REQUEST_METHOD'] ?? '') === 'PUT'
        ? (int) $config->get('backup.quota_bytes', 25 * 1024 * 1024) + 65536
        : 2048,
    static fn (Config $config, Request $request): ?Response => $request->method === 'PUT' && $request->path === '/backup/snapshots'
        ? BackupService::fromConfig($config)->requireSession($request)
        : null,
);
