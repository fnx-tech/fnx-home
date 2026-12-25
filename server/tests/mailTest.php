<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/mail.php';
require_once __DIR__ . '/../lib/mailtemplate.php';

/** A mailer over a fake Resend that answers `$status`; the calls it got are in `$calls`. */
function resend_rig(int $status, ?array &$calls, string $from = 'noreply@fnx.tools'): ResendMailer
{
    $calls = [];
    return new ResendMailer('re_test_key', $from, static function (string $url, array $headers, string $body) use ($status, &$calls): int {
        $calls[] = ['url' => $url, 'headers' => $headers, 'body' => json_decode($body, true)];
        return $status;
    });
}

test('resend: one mail is one call with the key, the sender, one receiver and the text as it is', function () {
    $mailer = resend_rig(200, $calls);
    ok($mailer->send('sara@example.com', 'fnx.tools / رمز', "Code: 123456\nرمزك: 123456\n"));
    eq(null, $mailer->failedStep());
    eq(1, count($calls));
    eq('https://api.resend.com/emails', $calls[0]['url']);
    ok(in_array('Authorization: Bearer re_test_key', $calls[0]['headers'], true));
    eq(
        ['from' => 'fnx.tools <noreply@fnx.tools>', 'to' => ['sara@example.com'], 'subject' => 'fnx.tools / رمز', 'text' => "Code: 123456\nرمزك: 123456\n"],
        $calls[0]['body'],
    );
});

test('resend: a refused key, a refused sender, a limit and no connection are failures that name only the step', function () {
    foreach ([401 => 'status-401', 403 => 'status-403', 429 => 'status-429', 500 => 'status-500', 302 => 'status-302', 0 => 'connect'] as $status => $step) {
        $mailer = resend_rig($status, $calls);
        ok(!$mailer->send('sara@example.com', 's', 't'));
        eq($step, $mailer->failedStep());
    }
});

test('resend: an address that could name a second receiver, or a line break in the subject, sends nothing', function () {
    foreach ([["a@b.com\r\nBcc: x@y.com", 's'], ["a@b.com\n", 's'], ['a@b.com,x@y.com', 's'], ['a b@c.com', 's'], ['<a@b.com>', 's'], ['a@b.com', "s\r\nx"], ['a@b.com', "s\0"]] as [$to, $subject]) {
        $mailer = resend_rig(200, $calls);
        ok(!$mailer->send($to, $subject, 't'));
        eq('input', $mailer->failedStep());
        eq([], $calls);
    }
    $mailer = resend_rig(200, $calls, "noreply@fnx.tools\r\nBcc: x@y.com");
    ok(!$mailer->send('a@b.com', 's', 't'));
    eq([], $calls);
});

test('the mailer is Resend when its key is set, else PHP mail()', function () {
    ok(fnx_mailer(new Config([]), 'noreply@fnx.tools') instanceof PhpMailer);
    ok(fnx_mailer(new Config(['mail' => ['resend_api_key' => null]]), 'noreply@fnx.tools') instanceof PhpMailer);
    ok(fnx_mailer(new Config(['mail' => ['resend_api_key' => ' ']]), 'noreply@fnx.tools') instanceof PhpMailer);
    ok(fnx_mailer(new Config(['mail' => ['resend_api_key' => 're_x']]), 'noreply@fnx.tools') instanceof ResendMailer);
});

test('resend: the html part goes as `html` beside the text, and only when there is one', function () {
    $mailer = resend_rig(200, $calls);
    ok($mailer->send('sara@example.com', 's', 't', '<p>h</p>'));
    eq('t', $calls[0]['body']['text']);
    eq('<p>h</p>', $calls[0]['body']['html']);
    ok($mailer->send('sara@example.com', 's', 't'));
    ok(!array_key_exists('html', $calls[1]['body']));
});

/** A PHP mail() sender that keeps what it was given. */
function php_mail_rig(?array &$calls): PhpMailer
{
    $calls = [];
    return new PhpMailer('noreply@fnx.tools', static function (string $to, string $subject, string $body, string $headers) use (&$calls): bool {
        $calls[] = ['to' => $to, 'subject' => $subject, 'body' => $body, 'headers' => $headers];
        return true;
    });
}

test('php mail: text alone is plain text; with html it is one multipart mail holding both, text first', function () {
    $mailer = php_mail_rig($calls);
    ok($mailer->send('sara@example.com', 'fnx.tools / رمز', "Code: 123456\n"));
    has('Content-Type: text/plain; charset=UTF-8', $calls[0]['headers']);
    eq("Code: 123456\n", $calls[0]['body']);
    eq(mb_encode_mimeheader('fnx.tools / رمز', 'UTF-8'), $calls[0]['subject']);

    ok($mailer->send('sara@example.com', 's', "Code: 123456\nرمزك\n", '<p>123456 رمزك</p>'));
    ok(preg_match('~^From: noreply@fnx\.tools\r\nMIME-Version: 1\.0\r\nContent-Type: multipart/alternative; boundary="(fnx-[a-f0-9]{24})"\z~', $calls[1]['headers'], $m) === 1, 'multipart headers');
    $parts = explode("--{$m[1]}", $calls[1]['body']);
    eq(4, count($parts), 'two parts between the boundaries');
    eq("--\r\n", $parts[3]);
    $decode = static function (string $part): array {
        [$head, $content] = explode("\r\n\r\n", $part, 2);
        return [trim($head), base64_decode(str_replace("\r\n", '', $content), true)];
    };
    eq(["Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64", "Code: 123456\nرمزك\n"], $decode($parts[1]));
    eq(["Content-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64", '<p>123456 رمزك</p>'], $decode($parts[2]));
    foreach (explode("\r\n", $calls[1]['body']) as $line) {
        ok(strlen($line) <= 76, 'no mail line is longer than 76 characters');
    }
});

/** Every address an html mail names: links, sources and CSS urls. @return string[] */
function mail_addresses(string $html): array
{
    preg_match_all('~(?:href|src|background|action)\s*=\s*["\']?([^"\'\s>]*)|url\(\s*["\']?([^"\')]*)|(?:https?:)?//[a-z0-9.\-]+[^\s"\'<>)]*~i', $html, $m, PREG_SET_ORDER);
    return array_values(array_unique(array_map(static fn (array $hit): string => $hit[1] ?? '' ?: ($hit[2] ?? '' ?: $hit[0]), $m)));
}

test('mail template: the backup code mail keeps today\'s words, with the code in both parts and Arabic right to left', function () {
    $mail = fnx_mail_backup_code('123456');
    eq('fnx.tools backup code / رمز النسخ الاحتياطي في fnx.tools', $mail['subject']);
    eq("Your fnx.tools backup code: 123456\nIt works for 10 minutes. If you did not ask for it, ignore this message.\n\n"
        . "رمز النسخ الاحتياطي في fnx.tools: 123456\nصالح لمدة 10 دقائق. إن لم تطلبه فتجاهل هذه الرسالة.\n", $mail['text']);
    ok(preg_match('~user-select:all;"><span[^>]*>123456</span>~', $mail['html']) === 1, 'the code is one selectable run of digits');
    ok(preg_match('~<p class="fx-muted" lang="ar" dir="rtl" style="direction:rtl;[^"]*">رمز النسخ الاحتياطي في <a [^>]*>fnx\.tools</a></p>~u', $mail['html']) === 1, 'Arabic label is its own rtl block');
    ok(preg_match('~<p class="fx-text" lang="ar" dir="rtl" style="direction:rtl;[^"]*">صالح لمدة 10 دقائق\. إن لم تطلبه فتجاهل هذه الرسالة\.</p>~u', $mail['html']) === 1, 'Arabic note is its own rtl block');
    has('Your fnx.tools backup code: 123456 / رمز النسخ الاحتياطي في fnx.tools: 123456', $mail['html']);
    has('It works for 10 minutes. If you did not ask for it, ignore this message.', $mail['html']);
});

test('mail template: the admin code mail is English only, with the code in both parts and in the inbox preview', function () {
    $mail = fnx_mail_admin_code('654321');
    eq('fnx.tools admin sign-in', $mail['subject']);
    eq("Your fnx.tools admin sign-in code: 654321\nIt works once, for 10 minutes. If you did not ask for it, ignore this message.\n", $mail['text']);
    ok(preg_match('~user-select:all;"><span[^>]*>654321</span>~', $mail['html']) === 1, 'the code is one selectable run of digits');
    ok(preg_match('~<div style="display:none[^>]*>Your fnx\.tools admin sign-in code: 654321 ~', $mail['html']) === 1, 'the preview line starts with the code');
    ok(!str_contains($mail['html'], 'lang="ar"'));
});

test('mail template: the mail check carries today\'s words in both parts', function () {
    $mail = fnx_mail_check();
    eq('fnx.tools mail check', $mail['subject']);
    eq("This is a test of the mail the fnx.tools server sends. Nothing to do.\n", $mail['text']);
    has('>Mail check</p>', $mail['html']);
    has('This is a test of the mail the <a href="https://fnx.tools" class="fx-text" style="color:#404040;text-decoration:none;">fnx.tools</a> server sends. Nothing to do.', $mail['html']);
});

test('mail template: every value is escaped in the html and left as it is in the text', function () {
    $bad = '<img src=x onerror="a()">&\'';
    foreach ([fnx_mail_backup_code($bad), fnx_mail_admin_code($bad)] as $mail) {
        ok(!str_contains($mail['html'], '<img') && !str_contains($mail['html'], 'onerror="'), 'no markup from the value');
        has('&lt;img src=x onerror=&quot;a()&quot;&gt;&amp;&#039;', $mail['html']);
        has($bad, $mail['text']);
    }
});

test('mail template: no outside address but https://fnx.tools, no image, no script, at most 600 px wide', function () {
    foreach ([fnx_mail_backup_code('123456'), fnx_mail_admin_code('123456'), fnx_mail_check()] as $mail) {
        eq(['https://fnx.tools'], mail_addresses($mail['html']));
        foreach (['<img', '<script', '@import', '@font-face', '<link', 'src='] as $banned) {
            ok(!str_contains(strtolower($mail['html']), $banned), "no $banned");
        }
        has('max-width:600px', $mail['html']);
        preg_match_all('~width="(\d+)"~', $mail['html'], $widths);
        ok(max(array_map('intval', $widths[1])) <= 600, 'no fixed width over 600');
        has('<meta name="color-scheme" content="light dark">', $mail['html']);
    }
});
