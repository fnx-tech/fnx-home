<?php
declare(strict_types=1);

/**
 * /admin, /admin/code, /admin/enter, /admin/logout: the owner's page. Mails the code through `fnx_mailer()` (Resend, or PHP's `mail()` when no key is set).
 * Not under the JSON contract: it answers HTML and sets one cookie.
 */
require_once __DIR__ . '/../lib/app.php';
require_once __DIR__ . '/../backup/lib.php';
require_once __DIR__ . '/../prices/lib.php';
require_once __DIR__ . '/lib.php';

fnx_run(static fn (Config $config, Request $request): Response => AdminService::fromConfig($config)->handle($request), 2048);
