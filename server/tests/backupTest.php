<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/app.php';
require_once __DIR__ . '/../backup/lib.php';

class ArrayBackupStore implements BackupStore
{
    public array $codes = [];
    public array $accounts = [];
    public array $sessions = [];
    public array $snaps = [];

    public function putCode(string $emailHash, string $codeHash, int $expiresAt, int $now): bool
    {
        $old = $this->codes[$emailHash] ?? null;
        if ($old !== null && $old['expiresAt'] > $now) {
            return false;
        }
        $this->codes[$emailHash] = ['codeHash' => $codeHash, 'expiresAt' => $expiresAt, 'attempts' => 0];
        return true;
    }

    public function getCode(string $emailHash): ?array
    {
        return $this->codes[$emailHash] ?? null;
    }

    public function tryCode(string $emailHash, string $codeHash, int $now): bool
    {
        $row = $this->codes[$emailHash] ?? null;
        if ($row === null || $row['expiresAt'] <= $now || $row['attempts'] >= FNX_CODE_TRIES) {
            return false;
        }
        if (!hash_equals($row['codeHash'], $codeHash)) {
            $this->codes[$emailHash]['attempts']++;
            return false;
        }
        return true;
    }

    public function deleteCode(string $emailHash, ?string $codeHash = null): void
    {
        if ($codeHash === null || ($this->codes[$emailHash]['codeHash'] ?? null) === $codeHash) {
            unset($this->codes[$emailHash]);
        }
    }

    public function accountFor(string $emailHash, int $now): int
    {
        return $this->accounts[$emailHash] ??= count($this->accounts) + 1;
    }

    public function createSession(string $tokenHash, int $accountId, int $expiresAt): void
    {
        $this->sessions[$tokenHash] = [$accountId, $expiresAt];
    }

    public function sessionAccount(string $tokenHash, int $now): ?int
    {
        $s = $this->sessions[$tokenHash] ?? null;
        return $s !== null && $s[1] > $now ? $s[0] : null;
    }

    public function snapshots(int $accountId): array
    {
        $list = array_values(array_filter($this->snaps, static fn (array $s): bool => $s['account'] === $accountId));
        usort($list, static fn (array $a, array $b): int => $b['createdAt'] <=> $a['createdAt']);
        return array_map(static fn (array $s): array => ['id' => $s['id'], 'createdAt' => $s['createdAt'], 'bytes' => $s['bytes']], $list);
    }

    public function findAccount(string $emailHash): ?int
    {
        return $this->accounts[$emailHash] ?? null;
    }

    public function addSnapshotWithinQuota(int $accountId, string $id, int $createdAt, int $bytes, int $quotaBytes): ?int
    {
        $used = array_sum(array_column(array_filter($this->snaps, static fn (array $s): bool => $s['account'] === $accountId), 'bytes'));
        if ($used + $bytes > $quotaBytes) {
            return null;
        }
        $this->snaps[$id] = ['account' => $accountId, 'id' => $id, 'createdAt' => $createdAt, 'bytes' => $bytes];
        return $used + $bytes;
    }

    public function snapshot(int $accountId, string $id): ?array
    {
        $s = $this->snaps[$id] ?? null;
        return $s !== null && $s['account'] === $accountId ? ['id' => $id, 'createdAt' => $s['createdAt'], 'bytes' => $s['bytes']] : null;
    }

    public function deleteSnapshot(int $accountId, string $id): bool
    {
        if ($this->snapshot($accountId, $id) === null) {
            return false;
        }
        unset($this->snaps[$id]);
        return true;
    }

    public function deleteAccount(int $accountId): array
    {
        $ids = array_column($this->snapshots($accountId), 'id');
        foreach ($ids as $id) {
            unset($this->snaps[$id]);
        }
        $this->sessions = array_filter($this->sessions, static fn (array $s): bool => $s[0] !== $accountId);
        $hash = array_search($accountId, $this->accounts, true);
        unset($this->accounts[$hash], $this->codes[$hash]);
        return $ids;
    }
}

final class ArrayBlobStore implements BlobStore
{
    public array $blobs = [];

    public function put(string $id, string $bytes): void
    {
        $this->blobs[$id] = $bytes;
    }

    public function get(string $id): ?string
    {
        return $this->blobs[$id] ?? null;
    }

    public function delete(string $id): void
    {
        unset($this->blobs[$id]);
    }
}

final class CaptureMailer implements Mailer
{
    public array $sent = [];
    public bool $works = true;

    public function send(string $to, string $subject, string $text, ?string $html = null): bool
    {
        $this->sent[] = [$to, $subject, $text, $html];
        return $this->works;
    }

    public function lastCode(): string
    {
        preg_match('~: (\d{6})~', end($this->sent)[2], $m);
        return $m[1];
    }
}

/** A service over fakes, with a clock the test moves. @return array{BackupService,ArrayBackupStore,ArrayBlobStore,CaptureMailer,object} */
function backup_rig(int $quota = 1000, int $codesPerHour = 100, int $newAccountsPerDay = 5, ?\Closure $headroom = null): array
{
    $store = new ArrayBackupStore();
    $blobs = new ArrayBlobStore();
    $mail = new CaptureMailer();
    $time = new class { public int $now = 1_800_000_000; };
    $service = new BackupService(
        $store, $blobs, $mail, new RateLimiter(new ArrayRateStore(), 'k', 0), 'secret',
        str_repeat('K', SODIUM_CRYPTO_SECRETBOX_KEYBYTES), $quota, 30, static fn (): int => $time->now,
        $codesPerHour, $newAccountsPerDay, $headroom,
    );
    return [$service, $store, $blobs, $mail, $time];
}

function call(BackupService $service, string $method, string $path, mixed $body = null, ?string $token = null, string $ip = '203.0.113.7'): Response
{
    $headers = $token === null ? [] : ['Authorization' => 'Bearer ' . $token];
    return $service->handle(make_request($method, $path, $headers, is_string($body) ? $body : ($body === null ? '' : json_encode($body)), server: ['REMOTE_ADDR' => $ip]));
}

/** Sign in as an email and return the token. */
function sign_in(BackupService $service, CaptureMailer $mail, string $email = 'sara@example.com'): string
{
    eq(200, call($service, 'POST', '/backup/code', ['email' => $email])->status);
    $r = call($service, 'POST', '/backup/session', ['email' => $email, 'code' => $mail->lastCode()]);
    eq(200, $r->status);
    return body($r)['token'];
}

function snapshot_body(string $note = 'x'): string
{
    return json_encode(['version' => 1, 'snapshot' => ['note' => $note, 'values' => ['a' => 1]]]);
}

test('backup: the code is sent, valid for 10 minutes, and kept only as a hash', function () {
    [$service, $store, , $mail] = backup_rig();
    $r = call($service, 'POST', '/backup/code', ['email' => ' Sara@Example.com ']);
    eq(['version' => 1, 'ok' => true, 'expiresInSeconds' => 600], body($r));
    eq('sara@example.com', $mail->sent[0][0]);
    $code = $mail->lastCode();
    eq(6, strlen($code));
    eq(fnx_mail_backup_code($code), ['subject' => $mail->sent[0][1], 'text' => $mail->sent[0][2], 'html' => $mail->sent[0][3]], 'the mail is the template\'s, text and html');
    foreach ($store->codes as $hash => $row) {
        ok(!str_contains(json_encode($row), $code) && !str_contains($hash, 'sara'), 'neither the code nor the email is stored');
        eq(1_800_000_600, $row['expiresAt']);
    }
});

test('backup: sign in gives a token, the quota and the used bytes; the email is never stored', function () {
    [$service, $store, , $mail] = backup_rig(5000);
    call($service, 'POST', '/backup/code', ['email' => 'sara@example.com']);
    $r = call($service, 'POST', '/backup/session', ['email' => 'sara@example.com', 'code' => $mail->lastCode()]);
    $b = body($r);
    eq(['version', 'token', 'expiresAt', 'quotaBytes', 'usedBytes'], array_keys($b));
    eq(64, strlen($b['token']));
    eq(5000, $b['quotaBytes']);
    eq(0, $b['usedBytes']);
    eq(gmdate('Y-m-d\TH:i:s\Z', 1_800_000_000 + 30 * 86400), $b['expiresAt']);
    ok(preg_match('~^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$~', $b['expiresAt']) === 1);
    ok(!str_contains(json_encode([$store->accounts, $store->codes, $store->sessions]), 'sara@example.com'));
    ok(!str_contains(json_encode($store->sessions), $b['token']), 'the token is stored hashed');
    eq([], $store->codes, 'the code is used up');
});

test('backup: a wrong code is 401, five wrong tries from one network lock that network out, an old code is 401', function () {
    [$service, , , $mail, $time] = backup_rig();
    call($service, 'POST', '/backup/code', ['email' => 'sara@example.com']);
    $good = $mail->lastCode();
    $wrong = $good === '000000' ? '111111' : '000000';
    for ($i = 0; $i < 5; $i++) {
        eq(401, call($service, 'POST', '/backup/session', ['email' => 'sara@example.com', 'code' => $wrong])->status);
    }
    eq(401, call($service, 'POST', '/backup/session', ['email' => 'sara@example.com', 'code' => $good])->status, 'this network is out of tries');

    call($service, 'POST', '/backup/code', ['email' => 'omar@example.com']);
    $time->now += 601;
    eq(401, call($service, 'POST', '/backup/session', ['email' => 'omar@example.com', 'code' => $mail->lastCode()])->status);
    eq(401, call($service, 'POST', '/backup/session', ['email' => 'nobody@example.com', 'code' => '123456'])->status, 'no code was asked for');
});

test('backup: code requests are limited per address and per email, with Retry-After', function () {
    [$service] = backup_rig();
    for ($i = 0; $i < 3; $i++) {
        eq(200, call($service, 'POST', '/backup/code', ['email' => 'sara@example.com'], ip: '203.0.113.' . (10 + $i))->status);
    }
    $r = call($service, 'POST', '/backup/code', ['email' => 'sara@example.com'], ip: '203.0.113.99');
    eq(429, $r->status);
    ok((int) $r->headers['Retry-After'] > 0);

    [$service2] = backup_rig();
    for ($i = 0; $i < 5; $i++) {
        eq(200, call($service2, 'POST', '/backup/code', ['email' => "u$i@example.com"])->status);
    }
    eq(429, call($service2, 'POST', '/backup/code', ['email' => 'u9@example.com'])->status, 'same address, many emails');
});

test('backup: sign-in tries are limited per address', function () {
    [$service] = backup_rig();
    for ($i = 0; $i < 10; $i++) {
        eq(401, call($service, 'POST', '/backup/session', ['email' => 'sara@example.com', 'code' => '123456'])->status);
    }
    eq(429, call($service, 'POST', '/backup/session', ['email' => 'sara@example.com', 'code' => '123456'])->status);
});

test('backup: bad requests are 400', function () {
    [$service] = backup_rig();
    $bodies = [['email' => 'not-an-email'], ['email' => "a@b.com\r\nBcc: x@y.com"], [], ['email' => 'a@example.com', 'extra' => 1], ['email' => 5], 'junk'];
    foreach ($bodies as $i => $body) {
        eq(400, call($service, 'POST', '/backup/code', $body, ip: '198.51.100.' . $i)->status);
    }
    foreach ([['email' => 'a@example.com', 'code' => '12345'], ['email' => 'a@example.com', 'code' => 'abcdef'], ['email' => 'a@example.com']] as $body) {
        eq(400, call($service, 'POST', '/backup/session', $body)->status);
    }
});

test('backup: a mail that cannot be sent is a 5xx and leaves no code', function () {
    [$service, $store, , $mail] = backup_rig();
    $mail->works = false;
    eq(500, call($service, 'POST', '/backup/code', ['email' => 'sara@example.com'])->status);
    eq([], $store->codes);
});

test('backup: every snapshot call needs a token', function () {
    [$service] = backup_rig();
    foreach ([['GET', '/backup/snapshots'], ['PUT', '/backup/snapshots'], ['GET', '/backup/snapshots/' . str_repeat('a', 32)],
        ['DELETE', '/backup/snapshots/' . str_repeat('a', 32)], ['DELETE', '/backup/account']] as [$method, $path]) {
        eq(401, call($service, $method, $path)->status, "$method $path");
        eq(401, call($service, $method, $path, token: str_repeat('z', 64))->status, "$method $path with a made-up token");
    }
});

test('backup: an expired token is 401', function () {
    [$service, , , $mail, $time] = backup_rig();
    $token = sign_in($service, $mail);
    eq(200, call($service, 'GET', '/backup/snapshots', token: $token)->status);
    $time->now += 31 * 86400;
    eq(401, call($service, 'GET', '/backup/snapshots', token: $token)->status);
});

test('backup: upload, list, download unchanged, delete', function () {
    [$service, , $blobs, $mail] = backup_rig(10_000);
    $token = sign_in($service, $mail);
    $text = snapshot_body('hello مرحبا');
    $put = call($service, 'PUT', '/backup/snapshots', $text, $token);
    eq(200, $put->status);
    $saved = body($put);
    eq(['version', 'snapshot', 'usedBytes'], array_keys($saved));
    eq(['id', 'createdAt', 'bytes'], array_keys($saved['snapshot']));
    eq(strlen($text), $saved['snapshot']['bytes']);
    eq(strlen($text), $saved['usedBytes']);

    $list = body(call($service, 'GET', '/backup/snapshots', token: $token));
    eq(1, count($list['snapshots']));
    eq($saved['snapshot'], $list['snapshots'][0]);
    eq(10_000, $list['quotaBytes']);
    eq(strlen($text), $list['usedBytes']);

    $get = call($service, 'GET', '/backup/snapshots/' . $saved['snapshot']['id'], token: $token);
    eq($text, $get->body, 'byte for byte');
    eq('no-store', $get->headers['Cache-Control']);

    $del = call($service, 'DELETE', '/backup/snapshots/' . $saved['snapshot']['id'], token: $token);
    eq(['version' => 1, 'ok' => true], body($del));
    eq([], $blobs->blobs, 'the stored file is gone');
    eq(404, call($service, 'GET', '/backup/snapshots/' . $saved['snapshot']['id'], token: $token)->status);
    eq(404, call($service, 'DELETE', '/backup/snapshots/' . $saved['snapshot']['id'], token: $token)->status);
});

test('backup: the stored bytes are encrypted and do not contain the snapshot', function () {
    [$service, , $blobs, $mail] = backup_rig(10_000);
    $token = sign_in($service, $mail);
    call($service, 'PUT', '/backup/snapshots', snapshot_body('plainly-visible-text'), $token);
    eq(1, count($blobs->blobs));
    ok(!str_contains(reset($blobs->blobs), 'plainly-visible-text'));
});

test('backup: over the quota is 413 and nothing is stored', function () {
    [$service, $store, $blobs, $mail] = backup_rig(150);
    $token = sign_in($service, $mail);
    $first = snapshot_body('a');
    eq(200, call($service, 'PUT', '/backup/snapshots', $first, $token)->status);
    $r = call($service, 'PUT', '/backup/snapshots', snapshot_body(str_repeat('b', 200)), $token);
    eq(413, $r->status);
    eq(1, count($blobs->blobs));
    eq(1, count($store->snaps));
});

test('backup: an upload that is not { version: 1, snapshot: {...} } is 400', function () {
    [$service, , , $mail] = backup_rig(10_000);
    $token = sign_in($service, $mail);
    foreach ([
        'junk', '[]', '{"version":1}', '{"snapshot":{}}', '{"version":2,"snapshot":{}}', '{"version":1,"snapshot":"x"}',
        '{"version":1,"snapshot":[1]}', '{"version":1,"snapshot":{},"extra":1}',
    ] as $body) {
        eq(400, call($service, 'PUT', '/backup/snapshots', $body, $token)->status, $body);
    }
});

test('backup: one person cannot read or delete another person\'s snapshot', function () {
    [$service, , , $mail] = backup_rig(10_000);
    $sara = sign_in($service, $mail, 'sara@example.com');
    $omar = sign_in($service, $mail, 'omar@example.com');
    $id = body(call($service, 'PUT', '/backup/snapshots', snapshot_body(), $sara))['snapshot']['id'];
    eq(404, call($service, 'GET', "/backup/snapshots/$id", token: $omar)->status);
    eq(404, call($service, 'DELETE', "/backup/snapshots/$id", token: $omar)->status);
    eq([], body(call($service, 'GET', '/backup/snapshots', token: $omar))['snapshots']);
    eq(200, call($service, 'GET', "/backup/snapshots/$id", token: $sara)->status);
});

test('backup: signing in again as the same email finds the same snapshots', function () {
    [$service, , , $mail] = backup_rig(10_000);
    $first = sign_in($service, $mail);
    call($service, 'PUT', '/backup/snapshots', snapshot_body(), $first);
    $second = sign_in($service, $mail);
    eq(1, count(body(call($service, 'GET', '/backup/snapshots', token: $second))['snapshots']));
});

test('backup: deleting the account removes every snapshot, session and file', function () {
    [$service, $store, $blobs, $mail] = backup_rig(10_000);
    $token = sign_in($service, $mail);
    call($service, 'PUT', '/backup/snapshots', snapshot_body('1'), $token);
    call($service, 'PUT', '/backup/snapshots', snapshot_body('2'), $token);
    $other = sign_in($service, $mail, 'omar@example.com');
    call($service, 'PUT', '/backup/snapshots', snapshot_body('3'), $other);

    eq(['version' => 1, 'ok' => true], body(call($service, 'DELETE', '/backup/account', token: $token)));
    eq(1, count($blobs->blobs), 'only the other person\'s file is left');
    eq(1, count($store->snaps));
    eq(401, call($service, 'GET', '/backup/snapshots', token: $token)->status, 'the token no longer works');
    eq(200, call($service, 'GET', '/backup/snapshots', token: $other)->status);
});

test('backup: unknown paths and methods are 404', function () {
    [$service, , , $mail] = backup_rig();
    $token = sign_in($service, $mail);
    eq(404, call($service, 'GET', '/backup', token: $token)->status);
    eq(404, call($service, 'POST', '/backup/snapshots', token: $token)->status);
    eq(404, call($service, 'GET', '/backup/snapshots/not-an-id', token: $token)->status);
    eq(404, call($service, 'GET', '/backup/account', token: $token)->status);
});

test('backup: the service refuses a key of the wrong size', function () {
    $threw = false;
    try {
        new BackupService(new ArrayBackupStore(), new ArrayBlobStore(), new CaptureMailer(), new RateLimiter(new ArrayRateStore(), 'k'), 's', 'short', 1, 1, static fn (): int => 1);
    } catch (InvalidArgumentException) {
        $threw = true;
    }
    ok($threw);
});

test('backup: the file blob store keeps bytes, and refuses odd ids', function () {
    $store = new FileBlobStore(temp_dir() . '/blobs');
    $id = str_repeat('ab', 16);
    $store->put($id, "bytes\0\1");
    eq("bytes\0\1", $store->get($id));
    $store->delete($id);
    eq(null, $store->get($id));
    $threw = false;
    try {
        $store->get('../../etc/passwd');
    } catch (InvalidArgumentException) {
        $threw = true;
    }
    ok($threw);
});

test('backup: code emails are capped per hour across all callers, and the window reopens', function () {
    [$service, , , $mail, $time] = backup_rig(1000, 4);
    for ($i = 0; $i < 4; $i++) {
        eq(200, call($service, 'POST', '/backup/code', ['email' => "u$i@example.com"], ip: '203.0.113.' . (10 + $i))->status, "mail $i");
    }
    $r = call($service, 'POST', '/backup/code', ['email' => 'u9@example.com'], ip: '203.0.113.50');
    eq(429, $r->status, 'the overall cap, from a fresh address and a fresh email');
    ok((int) $r->headers['Retry-After'] > 0);
    eq(4, count($mail->sent));
    $time->now += 3601;
    eq(200, call($service, 'POST', '/backup/code', ['email' => 'u9@example.com'], ip: '203.0.113.50')->status);
});

test('backup: a bad request does not use up the overall code cap', function () {
    [$service] = backup_rig(1000, 1);
    eq(400, call($service, 'POST', '/backup/code', ['email' => 'nope'])->status);
    eq(200, call($service, 'POST', '/backup/code', ['email' => 'a@example.com'], ip: '203.0.113.20')->status);
});

test('backup: requireSession answers 401 without a live token and null with one', function () {
    [$service, , , $mail] = backup_rig();
    $r = $service->requireSession(make_request('PUT', '/backup/snapshots'));
    eq(401, $r->status);
    $r = $service->requireSession(make_request('PUT', '/backup/snapshots', ['Authorization' => 'Bearer ' . str_repeat('z', 64)]));
    eq(401, $r->status);
    $token = sign_in($service, $mail);
    eq(null, $service->requireSession(make_request('PUT', '/backup/snapshots', ['Authorization' => 'Bearer ' . $token])));
});

test('backup: the locked store step refuses an upload the early check let through, and removes its file', function () {
    $store = new class extends ArrayBackupStore {
        public bool $stale = false;

        public function snapshots(int $accountId): array
        {
            return $this->stale ? [] : parent::snapshots($accountId);
        }
    };
    $blobs = new ArrayBlobStore();
    $mail = new CaptureMailer();
    $service = new BackupService(
        $store, $blobs, $mail, new RateLimiter(new ArrayRateStore(), 'k', 0), 'secret',
        str_repeat('K', SODIUM_CRYPTO_SECRETBOX_KEYBYTES), 150, 30, static fn (): int => 1_800_000_000,
    );
    $token = sign_in($service, $mail);
    eq(200, call($service, 'PUT', '/backup/snapshots', snapshot_body('a'), $token)->status);
    $store->addSnapshotWithinQuota(1, str_repeat('c', 32), 1, 150 - strlen(snapshot_body('a')), 150);
    $store->stale = true;
    $r = call($service, 'PUT', '/backup/snapshots', snapshot_body('a'), $token);
    eq(413, $r->status);
    eq('over_quota', body($r)['error']);
    eq(1, count($blobs->blobs), 'the refused upload leaves no file behind');
    eq(2, count($store->snaps));
});

test('backup: the store step allows exactly the quota and refuses one byte more', function () {
    $store = new ArrayBackupStore();
    eq(100, $store->addSnapshotWithinQuota(1, str_repeat('a', 32), 1, 100, 100));
    eq(null, $store->addSnapshotWithinQuota(1, str_repeat('b', 32), 2, 1, 100));
    eq(5, $store->addSnapshotWithinQuota(2, str_repeat('c', 32), 3, 5, 100), 'another account has its own total');
});

test('backup: an upload exactly at the quota is stored', function () {
    $size = strlen(snapshot_body('a'));
    [$service, , , $mail] = backup_rig($size);
    $token = sign_in($service, $mail);
    $r = call($service, 'PUT', '/backup/snapshots', snapshot_body('a'), $token);
    eq(200, $r->status);
    eq($size, body($r)['usedBytes']);
});

test('backup: a body over the quota is refused before it is decoded', function () {
    [$service, $store, , $mail] = backup_rig(100);
    $token = sign_in($service, $mail);
    $r = call($service, 'PUT', '/backup/snapshots', '{"version":1,"snapshot":{"a":"' . str_repeat('x', 500), $token);
    eq(413, $r->status, 'not a 400 from a failed decode: it never got that far');
    eq([], $store->snaps);
});

test('backup: an upload that would not fit in memory is refused with 413 before decoding', function () {
    [$service, $store, , $mail] = backup_rig(10_000, 100, 5, static fn (int $bytes): bool => false);
    $token = sign_in($service, $mail);
    $r = call($service, 'PUT', '/backup/snapshots', snapshot_body(), $token);
    eq(413, $r->status);
    eq('too_big', body($r)['error']);
    eq([], $store->snaps);
});

test('backup: the memory headroom check counts 8 times the body against the limit, or the given number of times', function () {
    ok(fnx_memory_headroom(1000, 100_000, 90_000), '8000 fits in 10000');
    ok(!fnx_memory_headroom(1500, 100_000, 90_000), '12000 does not');
    ok(fnx_memory_headroom(1250, 100_000, 90_000), 'exactly at the limit');
    ok(fnx_memory_headroom(1 << 30, -1, 0), 'no limit');
});

test('backup: new accounts are limited per address per day; existing accounts are not counted', function () {
    [$service, , , $mail, $time] = backup_rig(1000, 100, 2);
    $in = static function (string $email, string $ip) use ($service, $mail): int {
        call($service, 'POST', '/backup/code', ['email' => $email], ip: $ip);
        $mine = array_values(array_filter($mail->sent, static fn (array $m): bool => $m[0] === $email));
        preg_match('~: (\d{6})~', end($mine)[2], $m);
        return call($service, 'POST', '/backup/session', ['email' => $email, 'code' => $m[1]], ip: $ip)->status;
    };
    eq(200, $in('a@example.com', '203.0.113.1'));
    eq(200, $in('b@example.com', '203.0.113.1'));
    eq(429, $in('c@example.com', '203.0.113.1'), 'third new account from one address');
    eq(200, $in('a@example.com', '203.0.113.1'), 'an existing account signs in again');
    eq(200, $in('c@example.com', '203.0.113.2'), 'another address');
    $time->now += 86401;
    eq(200, $in('d@example.com', '203.0.113.1'), 'next day');
});

test('backup: a refused new account keeps its code for a later try', function () {
    [$service, $store, , $mail] = backup_rig(1000, 100, 0);
    call($service, 'POST', '/backup/code', ['email' => 'a@example.com']);
    eq(429, call($service, 'POST', '/backup/session', ['email' => 'a@example.com', 'code' => $mail->lastCode()])->status);
    eq(1, count($store->codes));
    eq([], $store->accounts);
});

test('backup: an IPv6 caller is limited as its /64 for codes, sign-ins and new accounts', function () {
    [$service, , , $mail] = backup_rig(1000, 100, 2);
    for ($i = 0; $i < 5; $i++) {
        eq(200, call($service, 'POST', '/backup/code', ['email' => "u$i@example.com"], ip: "2001:db8:5:6:$i::1")->status);
    }
    eq(429, call($service, 'POST', '/backup/code', ['email' => 'u9@example.com'], ip: '2001:db8:5:6:ffff::9')->status, 'same /64');
    eq(200, call($service, 'POST', '/backup/code', ['email' => 'u9@example.com'], ip: '2001:db8:5:7::1')->status, 'next /64');

    [$service, , , $mail] = backup_rig(1000, 100, 2);
    $in = static function (string $email, string $ip) use ($service, $mail): int {
        call($service, 'POST', '/backup/code', ['email' => $email], ip: $ip);
        return call($service, 'POST', '/backup/session', ['email' => $email, 'code' => $mail->lastCode()], ip: $ip)->status;
    };
    eq(200, $in('a@example.com', '2001:db8:9:9:1::1'));
    eq(200, $in('b@example.com', '2001:db8:9:9:2::2'));
    eq(429, $in('c@example.com', '2001:db8:9:9:3::3'), 'third new account from one /64');
});

test('backup: one network may ask for 10 code mails an hour and does not use up the total of everyone', function () {
    [$service, , , $mail, $time] = backup_rig(1000, 15);
    $ask = static fn (int $n, string $ip): int => call($service, 'POST', '/backup/code', ['email' => "n$n@example.com"], ip: $ip)->status;
    $sent = 0;
    for ($i = 0; $i < 40; $i++) {
        $time->now += 61;
        if ($ask($i, '2001:db8:a:b:' . dechex($i) . '::1') === 200) {
            $sent++;
        }
    }
    eq(FNX_CODES_PER_HOUR_PER_NETWORK, $sent, 'the /64 got its share only');
    eq(200, $ask(100, '198.51.100.20'), 'someone else still gets a code');
    eq(FNX_CODES_PER_HOUR_PER_NETWORK + 1, count($mail->sent));
});

test('backup: the server as a whole opens 200 new accounts a day', function () {
    [$service, , , $mail, $time] = backup_rig(1000, 100000, 100000);
    $in = static function (int $n) use ($service, $mail): int {
        $ip = '10.' . intdiv($n, 250) . '.' . ($n % 250) . '.1';
        call($service, 'POST', '/backup/code', ['email' => "p$n@example.com"], ip: $ip);
        return call($service, 'POST', '/backup/session', ['email' => "p$n@example.com", 'code' => $mail->lastCode()], ip: $ip)->status;
    };
    for ($n = 0; $n < FNX_NEW_ACCOUNTS_PER_DAY_ALL; $n++) {
        eq(200, $in($n), "account $n");
    }
    eq(429, $in(FNX_NEW_ACCOUNTS_PER_DAY_ALL), 'the 201st');
    $time->now += 86401;
    eq(200, $in(FNX_NEW_ACCOUNTS_PER_DAY_ALL + 1), 'next day');
});

test('backup: asking for a code while the earlier one is alive stores and mails nothing, and answers the time left', function () {
    [$service, $store, , $mail, $time] = backup_rig();
    $email = 'sara@example.com';
    call($service, 'POST', '/backup/code', ['email' => $email]);
    $old = $mail->lastCode();
    $before = $store->codes;
    $wrong = $old === '000000' ? '111111' : '000000';
    for ($i = 0; $i < 3; $i++) {
        eq(401, call($service, 'POST', '/backup/session', ['email' => $email, 'code' => $wrong])->status);
    }
    $time->now += 100;
    $r = call($service, 'POST', '/backup/code', ['email' => $email], ip: '192.0.2.5');
    eq(200, $r->status);
    eq(['version' => 1, 'ok' => true, 'expiresInSeconds' => 500], body($r), 'the time left on the live code');
    eq(1, count($mail->sent), 'no second mail');
    eq($before[array_key_first($before)]['codeHash'], array_values($store->codes)[0]['codeHash'], 'the code is not replaced');
    eq($before[array_key_first($before)]['expiresAt'], array_values($store->codes)[0]['expiresAt'], 'the expiry is not moved');
    eq(3, array_values($store->codes)[0]['attempts'], 'no fresh tries');
    eq(200, call($service, 'POST', '/backup/session', ['email' => $email, 'code' => $old], ip: '198.51.100.9')->status, 'the first code still works');
});

test('backup: a live code answers the same for an address with an account and one without', function () {
    [$service, , , $mail, $time] = backup_rig();
    $known = 'known@example.com';
    ok(sign_in($service, $mail, $known) !== '');
    call($service, 'POST', '/backup/code', ['email' => $known], ip: '192.0.2.7');
    call($service, 'POST', '/backup/code', ['email' => 'stranger@example.com'], ip: '192.0.2.7');
    $sent = count($mail->sent);
    $answers = [];
    foreach ([$known, 'stranger@example.com'] as $email) {
        $time->now += 50;
        $r = call($service, 'POST', '/backup/code', ['email' => $email], ip: '192.0.2.8');
        $answers[] = [$r->status, body($r)['expiresInSeconds'] ?? null, $r->headers['Retry-After'] ?? null];
    }
    eq(200, $answers[0][0]);
    eq($answers[0][0], $answers[1][0]);
    ok($answers[0][1] > 0 && $answers[1][1] > 0 && $answers[0][1] < FNX_CODE_SECONDS);
    eq($answers[0][2], $answers[1][2]);
    eq($sent, count($mail->sent), 'nothing mailed for either');
});

test('backup: a code with all its tries used is kept, and asking again answers 200 with the time left and mails nothing', function () {
    [$service, $store, , $mail, $time] = backup_rig();
    $email = 'sara@example.com';
    call($service, 'POST', '/backup/code', ['email' => $email]);
    $good = $mail->lastCode();
    $wrong = $good === '000000' ? '111111' : '000000';
    for ($n = 1; $n <= 5; $n++) {
        for ($i = 0; $i < FNX_CODE_TRIES_PER_NETWORK; $i++) {
            eq(401, call($service, 'POST', '/backup/session', ['email' => $email, 'code' => $wrong], ip: "198.51.100.$n")->status);
        }
    }
    eq(FNX_CODE_TRIES, array_values($store->codes)[0]['attempts']);
    eq(401, call($service, 'POST', '/backup/session', ['email' => $email, 'code' => $good], ip: '198.51.100.99')->status, 'a sixth network meets a spent code');
    $r = call($service, 'POST', '/backup/code', ['email' => $email], ip: '192.0.2.78');
    eq(200, $r->status);
    eq(600, body($r)['expiresInSeconds']);
    eq(1, count($mail->sent));
    $time->now += 601;
    eq(200, call($service, 'POST', '/backup/code', ['email' => $email], ip: '192.0.2.79')->status);
    eq(2, count($mail->sent), 'after it expires a new code is made and mailed');
    eq(200, call($service, 'POST', '/backup/session', ['email' => $email, 'code' => $mail->lastCode()], ip: '192.0.2.80')->status);
});

test('backup: a failed send removes only the code it stored', function () {
    [$service, $store, , $mail] = backup_rig();
    $mail->works = false;
    eq(500, call($service, 'POST', '/backup/code', ['email' => 'sara@example.com'])->status);
    eq([], $store->codes);
    $store->codes['h'] = ['codeHash' => 'newer', 'expiresAt' => 1_800_000_600, 'attempts' => 0];
    $store->deleteCode('h', 'older');
    ok(isset($store->codes['h']), 'another code stays');
    $store->deleteCode('h', 'newer');
    eq([], $store->codes);
});

test('backup: one network cannot use up the tries of an email for everyone else', function () {
    [$service, , , $mail] = backup_rig();
    $email = 'sara@example.com';
    call($service, 'POST', '/backup/code', ['email' => $email]);
    $good = $mail->lastCode();
    $wrong = $good === '000000' ? '111111' : '000000';
    for ($i = 0; $i < FNX_CODE_TRIES_PER_NETWORK; $i++) {
        eq(401, call($service, 'POST', '/backup/session', ['email' => $email, 'code' => $wrong], ip: '198.51.100.1')->status);
    }
    eq(401, call($service, 'POST', '/backup/session', ['email' => $email, 'code' => $good], ip: '198.51.100.1')->status, 'that network is out of tries');
    eq(200, call($service, 'POST', '/backup/session', ['email' => $email, 'code' => $good], ip: '198.51.100.2')->status, 'another network still signs in');
});

test('backup: tries are counted per network and email, not per email alone', function () {
    [$service, , , $mail] = backup_rig();
    foreach (['sara@example.com', 'omar@example.com'] as $email) {
        call($service, 'POST', '/backup/code', ['email' => $email], ip: '198.51.100.9');
    }
    $good = $mail->lastCode();
    $wrong = $good === '000000' ? '111111' : '000000';
    for ($i = 0; $i < FNX_CODE_TRIES_PER_NETWORK; $i++) {
        call($service, 'POST', '/backup/session', ['email' => 'sara@example.com', 'code' => $wrong], ip: '198.51.100.1');
    }
    eq(200, call($service, 'POST', '/backup/session', ['email' => 'omar@example.com', 'code' => $good], ip: '198.51.100.1')->status, 'the same network, another email');
});

test('backup: an address with an account has its own hourly allowance of code mails', function () {
    [$service, , , $mail, $time] = backup_rig(codesPerHour: 3);
    sign_in($service, $mail);
    foreach (['a', 'b'] as $i => $name) {
        eq(200, call($service, 'POST', '/backup/code', ['email' => "$name@example.com"], ip: "192.0.2.$i")->status);
    }
    eq(429, call($service, 'POST', '/backup/code', ['email' => 'c@example.com'], ip: '192.0.2.9')->status, 'strangers used up the shared allowance');
    $answers = [];
    for ($i = 0; $i < 3; $i++) {
        $answers[] = call($service, 'POST', '/backup/code', ['email' => 'sara@example.com'], ip: "192.0.2.5$i")->status;
        $time->now += 601;
    }
    eq([200, 200, 200], $answers, 'the account holder still gets codes');
    eq(429, call($service, 'POST', '/backup/code', ['email' => 'sara@example.com'], ip: '192.0.2.60')->status, 'and has a limit of the same size');
    eq(429, call($service, 'POST', '/backup/code', ['email' => 'd@example.com'], ip: '192.0.2.61')->status, 'the shared allowance is still used up');
    $time->now += 3600;
    eq(200, call($service, 'POST', '/backup/code', ['email' => 'd@example.com'], ip: '192.0.2.62')->status, 'both reset with the hour');
});

test('backup: a person who mistypes twice and then types the right code signs in', function () {
    [$service, , , $mail] = backup_rig();
    call($service, 'POST', '/backup/code', ['email' => 'sara@example.com']);
    $good = $mail->lastCode();
    $wrong = $good === '000000' ? '111111' : '000000';
    eq(401, call($service, 'POST', '/backup/session', ['email' => 'sara@example.com', 'code' => $wrong])->status);
    eq(401, call($service, 'POST', '/backup/session', ['email' => 'sara@example.com', 'code' => $wrong])->status);
    eq(200, call($service, 'POST', '/backup/session', ['email' => 'sara@example.com', 'code' => $good])->status);
});

test('backup: the mail address check refuses quoted names and anything that reads as two addresses', function () {
    [$service, , , $mail] = backup_rig();
    $n = 0;
    foreach (['"a,b"@example.com', '"a b"@example.com', 'a@example.com,b@example.com', 'a@example.com;b@example.com', 'a@example.com b@example.com',
        '<a@example.com>', 'a(comment)@example.com', 'a@[192.0.2.1]', 'a\\@example.com', '"a"@example.com'] as $bad) {
        eq(400, call($service, 'POST', '/backup/code', ['email' => $bad], ip: '198.51.100.' . $n++)->status, $bad);
    }
    eq([], $mail->sent);
    foreach (['sara@example.com', 'first.last+tag@sub.example.co.uk', 'a_b-c@example.com'] as $good) {
        eq(200, call($service, 'POST', '/backup/code', ['email' => $good], ip: '198.51.100.' . random_int(1, 200))->status, $good);
    }
});

test('backup: the wrapper check reads { version: 1, snapshot: {...} } in either order, without decoding', function () {
    foreach ([
        '{"version":1,"snapshot":{}}', ' {"snapshot":{"a":[1,"}",{"b":"\\"]"}]},"version":1}', "{\n\"version\" : 1 ,\n \"snapshot\" : { \"x\": \"y\\\\\" }\n}\n",
    ] as $good) {
        ok(fnx_snapshot_wrapper_ok($good), $good);
    }
    foreach ([
        '', '[]', '{}', '{"version":1}', '{"snapshot":{}}', '{"version":2,"snapshot":{}}', '{"version":1.0,"snapshot":{}}', '{"version":"1","snapshot":{}}',
        '{"version":1,"snapshot":[]}', '{"version":1,"snapshot":"x"}', '{"version":1,"snapshot":{},"x":1}', '{"version":1,"version":1,"snapshot":{}}',
        '{"version":1,"snapshot":{"a":1}', '{"version":1,"snapshot":{"a":"unclosed}}', '{"version":1,"snapshot":{}} x', '{"version":1,"snapshot":{}}}', '{"version":1 "snapshot":{}}',
        '{"version":1,"snapshot":{},"x":{}}',
    ] as $bad) {
        ok(!fnx_snapshot_wrapper_ok($bad), $bad);
    }
});

test('backup: a body too big to decode but small enough to encrypt is stored and comes back unchanged', function () {
    $fitsOnlyUndecoded = static fn (int $bytes, ?int $limit = null, ?int $used = null, int $times = 8): bool => $times <= 3;
    [$service, $store, , $mail] = backup_rig(10_000, 100, 5, $fitsOnlyUndecoded);
    $token = sign_in($service, $mail);
    $text = '{"version":1,"snapshot":{"items":[{"id":1},{"id":2}],"note":"نسخة"}}';
    $put = call($service, 'PUT', '/backup/snapshots', $text, $token);
    eq(200, $put->status);
    $id = body($put)['snapshot']['id'];
    eq($text, call($service, 'GET', '/backup/snapshots/' . $id, null, $token)->body);
    foreach (['{"version":1,"snapshot":{},"x":1}', '{"version":2,"snapshot":{}}', '[1]', '{"version":1,"snapshot":[]}'] as $bad) {
        eq(400, call($service, 'PUT', '/backup/snapshots', $bad, $token)->status, $bad);
    }
    eq(1, count($store->snaps));
});

test('backup: a body that does not fit even without decoding is refused with 413', function () {
    [$service, $store, , $mail] = backup_rig(10_000, 100, 5, static fn (int $bytes): bool => false);
    $token = sign_in($service, $mail);
    eq(413, call($service, 'PUT', '/backup/snapshots', '{"version":1,"snapshot":{}}', $token)->status);
    eq([], $store->snaps);
});
