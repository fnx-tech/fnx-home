<?php
declare(strict_types=1);

/**
 * S7: the optional cloud backup. An emailed 6-digit code (no password), a device token, encrypted snapshots.
 * The service takes its store, blob folder, mailer, clock and limiter, so tests run it whole with fakes.
 */

require_once __DIR__ . '/../lib/transaction.php';
require_once __DIR__ . '/../lib/mail.php';
require_once __DIR__ . '/../lib/mailtemplate.php';

const FNX_CODE_SECONDS = 600;
/** Wrong tries one code allows in all, from every network together. */
const FNX_CODE_TRIES = 25;
/** Tries one network may make at one email's code per `FNX_CODE_SECONDS`, whichever code is alive. */
const FNX_CODE_TRIES_PER_NETWORK = 5;
/** Code mails one network (an IPv4 address or an IPv6 /64) may ask for per hour; the total for everyone is `codes_per_hour`. */
const FNX_CODES_PER_HOUR_PER_NETWORK = 10;
/** New accounts per day for the whole server, whoever asks. */
const FNX_NEW_ACCOUNTS_PER_DAY_ALL = 200;

/** Whether `$times` times `$bytes` fits in what is left of the memory limit (decoding needs about 8 times, encrypting without decoding 3). */
function fnx_memory_headroom(int $bytes, ?int $limit = null, ?int $used = null, int $times = 8): bool
{
    if ($limit === null) {
        $text = trim((string) ini_get('memory_limit'));
        $number = (int) $text;
        $limit = match (strtolower(substr($text, -1))) {
            'g' => $number * 1024 ** 3,
            'm' => $number * 1024 ** 2,
            'k' => $number * 1024,
            default => $number,
        };
    }
    if ($limit <= 0) {
        return true;
    }
    return ($used ?? memory_get_usage()) + $bytes * $times <= $limit;
}

/** The end of the JSON string whose opening quote is at `$i`, or null when it never closes. */
function fnx_json_string_end(string $s, int $i, int $n): ?int
{
    $i++;
    while (true) {
        $i += strcspn($s, '"\\', $i);
        if ($i >= $n) {
            return null;
        }
        if ($s[$i] === '"') {
            return $i + 1;
        }
        $i += 2;
    }
}

/** The end of the JSON value that starts at `$i` (a non-blank character), or null when it is cut off. Does not check what is inside. */
function fnx_json_skip(string $s, int $i, int $n): ?int
{
    if ($s[$i] === '"') {
        return fnx_json_string_end($s, $i, $n);
    }
    if ($s[$i] !== '{' && $s[$i] !== '[') {
        $length = strcspn($s, ",}] \t\r\n", $i);
        return $length === 0 ? null : $i + $length;
    }
    $depth = 0;
    while ($i < $n) {
        $i += strcspn($s, '"{}[]', $i);
        if ($i >= $n) {
            return null;
        }
        if ($s[$i] === '"') {
            $i = fnx_json_string_end($s, $i, $n);
            if ($i === null) {
                return null;
            }
            continue;
        }
        $depth += $s[$i] === '{' || $s[$i] === '[' ? 1 : -1;
        $i++;
        if ($depth === 0) {
            return $i;
        }
    }
    return null;
}

/**
 * Whether the text is `{ "version": 1, "snapshot": { ... } }` (either key order, no other key), read without decoding it,
 * so a body too big to decode can still be checked. What is inside `snapshot` is not looked at.
 */
function fnx_snapshot_wrapper_ok(string $body): bool
{
    $n = strlen($body);
    $i = strspn($body, " \t\r\n");
    if ($i >= $n || $body[$i] !== '{') {
        return false;
    }
    $i++;
    $seen = [];
    while (true) {
        $i += strspn($body, " \t\r\n", $i);
        if ($i >= $n || $body[$i] !== '"') {
            return false;
        }
        $end = fnx_json_string_end($body, $i, $n);
        $key = $end === null ? '' : substr($body, $i, $end - $i);
        if ($key !== '"version"' && $key !== '"snapshot"' || isset($seen[$key])) {
            return false;
        }
        $i = $end + strspn($body, " \t\r\n", $end);
        if ($i >= $n || $body[$i] !== ':') {
            return false;
        }
        $i += 1 + strspn($body, " \t\r\n", $i + 1);
        if ($i >= $n) {
            return false;
        }
        $valueEnd = fnx_json_skip($body, $i, $n);
        if ($valueEnd === null) {
            return false;
        }
        $valid = $key === '"version"' ? substr($body, $i, $valueEnd - $i) === '1' : $body[$i] === '{';
        if (!$valid) {
            return false;
        }
        $seen[$key] = true;
        $i = $valueEnd + strspn($body, " \t\r\n", $valueEnd);
        if ($i < $n && $body[$i] === ',') {
            $i++;
            continue;
        }
        if ($i >= $n || $body[$i] !== '}') {
            return false;
        }
        $i++;
        return count($seen) === 2 && $i + strspn($body, " \t\r\n", $i) === $n;
    }
}

interface BackupStore
{
    /** Store the code unless one is still alive for the email: a live code is never replaced, its tries never renewed and its expiry never moved (false). */
    public function putCode(string $emailHash, string $codeHash, int $expiresAt, int $now): bool;

    /** @return array{codeHash:string,expiresAt:int,attempts:int}|null */
    public function getCode(string $emailHash): ?array;

    /**
     * One try at the code, checked and counted in one step: false when there is no live code or its tries are used up;
     * a wrong code uses up one try; the right one leaves the code for `deleteCode`.
     */
    public function tryCode(string $emailHash, string $codeHash, int $now): bool;

    /** Remove the email's code; with a `$codeHash`, only when it is that one, so a newer code is never taken away. */
    public function deleteCode(string $emailHash, ?string $codeHash = null): void;

    /** The account for an email hash, made on first use. */
    public function accountFor(string $emailHash, int $now): int;

    public function createSession(string $tokenHash, int $accountId, int $expiresAt): void;

    public function sessionAccount(string $tokenHash, int $now): ?int;

    /** @return array<int,array{id:string,createdAt:int,bytes:int}> newest first */
    public function snapshots(int $accountId): array;

    /** The account's id, or null when it has none yet. */
    public function findAccount(string $emailHash): ?int;

    /**
     * Records the snapshot only if the account's total stays within the quota, checking and writing as one locked step.
     *
     * @return int|null the account's used bytes after the write, null when it would be over the quota
     */
    public function addSnapshotWithinQuota(int $accountId, string $id, int $createdAt, int $bytes, int $quotaBytes): ?int;

    /** @return array{id:string,createdAt:int,bytes:int}|null */
    public function snapshot(int $accountId, string $id): ?array;

    public function deleteSnapshot(int $accountId, string $id): bool;

    /** Removes the account, its sessions, its pending code and its snapshot rows. @return string[] the snapshot ids that were removed */
    public function deleteAccount(int $accountId): array;
}

interface BlobStore
{
    public function put(string $id, string $bytes): void;

    public function get(string $id): ?string;

    public function delete(string $id): void;
}

final class FileBlobStore implements BlobStore
{
    public function __construct(private readonly string $dir)
    {
    }

    public function put(string $id, string $bytes): void
    {
        if (!is_dir($this->dir) && !mkdir($this->dir, 0700, true) && !is_dir($this->dir)) {
            throw new RuntimeException('blob_dir');
        }
        $tmp = $this->path($id) . '.tmp';
        if (file_put_contents($tmp, $bytes, LOCK_EX) === false || !rename($tmp, $this->path($id))) {
            @unlink($tmp);
            throw new RuntimeException('blob_write');
        }
    }

    public function get(string $id): ?string
    {
        $bytes = @file_get_contents($this->path($id));
        return $bytes === false ? null : $bytes;
    }

    public function delete(string $id): void
    {
        @unlink($this->path($id));
    }

    private function path(string $id): string
    {
        if (preg_match('~^[a-f0-9]{32}$~', $id) !== 1) {
            throw new InvalidArgumentException('blob_id');
        }
        return $this->dir . '/' . $id . '.bin';
    }
}

final class PdoBackupStore implements BackupStore
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function putCode(string $emailHash, string $codeHash, int $expiresAt, int $now): bool
    {
        return fnx_in_transaction($this->pdo, function () use ($emailHash, $codeHash, $expiresAt, $now): bool {
            $this->pdo->prepare('DELETE FROM backup_codes WHERE expires_at < ?')->execute([$now]);
            $statement = $this->pdo->prepare('SELECT attempts, expires_at FROM backup_codes WHERE email_hash = ? FOR UPDATE');
            $statement->execute([$emailHash]);
            $row = $statement->fetch(PDO::FETCH_ASSOC);
            if ($row === false) {
                $this->pdo->prepare('INSERT INTO backup_codes (email_hash, code_hash, expires_at, attempts) VALUES (?, ?, ?, 0)')
                    ->execute([$emailHash, $codeHash, $expiresAt]);
                return true;
            }
            if ((int) $row['expires_at'] > $now) {
                return false;
            }
            $this->pdo->prepare('UPDATE backup_codes SET code_hash = ?, expires_at = ?, attempts = 0 WHERE email_hash = ?')
                ->execute([$codeHash, $expiresAt, $emailHash]);
            return true;
        });
    }

    public function getCode(string $emailHash): ?array
    {
        $statement = $this->pdo->prepare('SELECT code_hash, expires_at, attempts FROM backup_codes WHERE email_hash = ?');
        $statement->execute([$emailHash]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : ['codeHash' => (string) $row['code_hash'], 'expiresAt' => (int) $row['expires_at'], 'attempts' => (int) $row['attempts']];
    }

    public function tryCode(string $emailHash, string $codeHash, int $now): bool
    {
        return fnx_in_transaction($this->pdo, function () use ($emailHash, $codeHash, $now): bool {
            $statement = $this->pdo->prepare('SELECT code_hash, expires_at, attempts FROM backup_codes WHERE email_hash = ? FOR UPDATE');
            $statement->execute([$emailHash]);
            $row = $statement->fetch(PDO::FETCH_ASSOC);
            if ($row === false || (int) $row['expires_at'] <= $now || (int) $row['attempts'] >= FNX_CODE_TRIES) {
                return false;
            }
            $right = hash_equals((string) $row['code_hash'], $codeHash);
            if (!$right) {
                $this->pdo->prepare('UPDATE backup_codes SET attempts = attempts + 1 WHERE email_hash = ?')->execute([$emailHash]);
            }
            return $right;
        });
    }

    public function deleteCode(string $emailHash, ?string $codeHash = null): void
    {
        if ($codeHash === null) {
            $this->pdo->prepare('DELETE FROM backup_codes WHERE email_hash = ?')->execute([$emailHash]);
            return;
        }
        $this->pdo->prepare('DELETE FROM backup_codes WHERE email_hash = ? AND code_hash = ?')->execute([$emailHash, $codeHash]);
    }

    public function accountFor(string $emailHash, int $now): int
    {
        $this->pdo->prepare('INSERT IGNORE INTO backup_accounts (email_hash, created_at) VALUES (?, ?)')->execute([$emailHash, $now]);
        $statement = $this->pdo->prepare('SELECT id FROM backup_accounts WHERE email_hash = ?');
        $statement->execute([$emailHash]);
        return (int) $statement->fetchColumn();
    }

    public function createSession(string $tokenHash, int $accountId, int $expiresAt): void
    {
        $this->pdo->prepare('DELETE FROM backup_sessions WHERE expires_at < ?')->execute([time()]);
        $this->pdo->prepare('INSERT INTO backup_sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)')
            ->execute([$tokenHash, $accountId, $expiresAt]);
    }

    public function sessionAccount(string $tokenHash, int $now): ?int
    {
        $statement = $this->pdo->prepare('SELECT account_id FROM backup_sessions WHERE token_hash = ? AND expires_at > ?');
        $statement->execute([$tokenHash, $now]);
        $id = $statement->fetchColumn();
        return $id === false ? null : (int) $id;
    }

    public function snapshots(int $accountId): array
    {
        $statement = $this->pdo->prepare('SELECT id, created_at, bytes FROM backup_snapshots WHERE account_id = ? ORDER BY created_at DESC, id');
        $statement->execute([$accountId]);
        return array_map(
            static fn (array $r): array => ['id' => (string) $r['id'], 'createdAt' => (int) $r['created_at'], 'bytes' => (int) $r['bytes']],
            $statement->fetchAll(PDO::FETCH_ASSOC),
        );
    }

    public function findAccount(string $emailHash): ?int
    {
        $statement = $this->pdo->prepare('SELECT id FROM backup_accounts WHERE email_hash = ?');
        $statement->execute([$emailHash]);
        $id = $statement->fetchColumn();
        return $id === false ? null : (int) $id;
    }

    public function addSnapshotWithinQuota(int $accountId, string $id, int $createdAt, int $bytes, int $quotaBytes): ?int
    {
        return fnx_in_transaction($this->pdo, function () use ($accountId, $id, $createdAt, $bytes, $quotaBytes): ?int {
            // The row lock on the account makes two uploads of one account wait for each other.
            $this->pdo->prepare('SELECT id FROM backup_accounts WHERE id = ? FOR UPDATE')->execute([$accountId]);
            $statement = $this->pdo->prepare('SELECT COALESCE(SUM(bytes), 0) FROM backup_snapshots WHERE account_id = ?');
            $statement->execute([$accountId]);
            $used = (int) $statement->fetchColumn();
            if ($used + $bytes > $quotaBytes) {
                return null;
            }
            $this->pdo->prepare('INSERT INTO backup_snapshots (id, account_id, created_at, bytes) VALUES (?, ?, ?, ?)')
                ->execute([$id, $accountId, $createdAt, $bytes]);
            return $used + $bytes;
        });
    }

    public function snapshot(int $accountId, string $id): ?array
    {
        $statement = $this->pdo->prepare('SELECT id, created_at, bytes FROM backup_snapshots WHERE account_id = ? AND id = ?');
        $statement->execute([$accountId, $id]);
        $r = $statement->fetch(PDO::FETCH_ASSOC);
        return $r === false ? null : ['id' => (string) $r['id'], 'createdAt' => (int) $r['created_at'], 'bytes' => (int) $r['bytes']];
    }

    public function deleteSnapshot(int $accountId, string $id): bool
    {
        $statement = $this->pdo->prepare('DELETE FROM backup_snapshots WHERE account_id = ? AND id = ?');
        $statement->execute([$accountId, $id]);
        return $statement->rowCount() > 0;
    }

    public function deleteAccount(int $accountId): array
    {
        return fnx_in_transaction($this->pdo, function () use ($accountId): array {
            $ids = array_map(static fn (array $s): string => $s['id'], $this->snapshots($accountId));
            $this->pdo->prepare('DELETE c FROM backup_codes c JOIN backup_accounts a ON a.email_hash = c.email_hash WHERE a.id = ?')->execute([$accountId]);
            $this->pdo->prepare('DELETE FROM backup_snapshots WHERE account_id = ?')->execute([$accountId]);
            $this->pdo->prepare('DELETE FROM backup_sessions WHERE account_id = ?')->execute([$accountId]);
            $this->pdo->prepare('DELETE FROM backup_accounts WHERE id = ?')->execute([$accountId]);
            return $ids;
        });
    }
}

final class BackupService
{
    /** @param \Closure():int $clock */
    public function __construct(
        private readonly BackupStore $store,
        private readonly BlobStore $blobs,
        private readonly Mailer $mailer,
        private readonly RateLimiter $limiter,
        private readonly string $secret,
        private readonly string $key,
        private readonly int $quotaBytes,
        private readonly int $sessionDays,
        private readonly \Closure $clock,
        private readonly int $codesPerHour = 100,
        private readonly int $newAccountsPerDay = 5,
        private readonly ?\Closure $headroom = null,
    ) {
        if (strlen($key) !== SODIUM_CRYPTO_SECRETBOX_KEYBYTES) {
            throw new InvalidArgumentException('backup_key');
        }
    }

    public static function fromConfig(Config $config): self
    {
        $key = base64_decode((string) $config->get('backup.key', ''), true);
        $quota = (int) $config->get('backup.quota_bytes', 25 * 1024 * 1024);
        return new self(
            new PdoBackupStore($config->pdo()),
            new FileBlobStore($config->dataDir() . '/backup'),
            fnx_mailer($config, (string) $config->get('backup.mail_from', 'noreply@fnx.tools')),
            RateLimiter::fromConfig($config),
            (string) $config->get('secret', ''),
            $key === false ? '' : $key,
            $quota,
            (int) $config->get('backup.session_days', 30),
            static fn (): int => time(),
            (int) $config->get('backup.codes_per_hour', 100),
            (int) $config->get('backup.new_accounts_per_day', 5),
        );
    }

    public function handle(Request $request): Response
    {
        $route = $request->method . ' ' . $request->path;
        if ($route === 'POST /backup/code') {
            return $this->sendCode($request);
        }
        if ($route === 'POST /backup/session') {
            return $this->openSession($request);
        }
        $isSnapshots = $request->path === '/backup/snapshots';
        $one = preg_match('~^/backup/snapshots/([a-f0-9]{32})$~', $request->path, $m) === 1 ? $m[1] : null;
        $known = ($isSnapshots && in_array($request->method, ['GET', 'PUT'], true))
            || ($one !== null && in_array($request->method, ['GET', 'DELETE'], true))
            || $route === 'DELETE /backup/account';
        if (!$known) {
            return Response::error(404, 'not_found');
        }

        $account = $this->account($request);
        if ($account === null) {
            return Response::error(401, 'unauthorized');
        }
        if ($isSnapshots) {
            return $request->method === 'GET' ? $this->list($account) : $this->upload($account, $request);
        }
        if ($one !== null) {
            return $request->method === 'GET' ? $this->download($account, $one) : $this->deleteOne($account, $one);
        }
        return $this->deleteAccount($account);
    }

    /** Null when the call carries a live session, else the 401 answer. Lets an upload be refused before its body is read. */
    public function requireSession(Request $request): ?Response
    {
        return $this->account($request) === null ? Response::error(401, 'unauthorized') : null;
    }

    private function now(): int
    {
        return ($this->clock)();
    }

    private static function iso(int $time): string
    {
        return gmdate('Y-m-d\TH:i:s\Z', $time);
    }

    private function emailHash(string $email): string
    {
        return hash_hmac('sha256', $email, $this->secret . '|email');
    }

    private function codeHash(string $emailHash, string $code): string
    {
        return hash_hmac('sha256', $emailHash . '|' . $code, $this->secret . '|code');
    }

    private function account(Request $request): ?int
    {
        $token = $request->bearer();
        return $token === null ? null : $this->store->sessionAccount(hash_hmac('sha256', $token, $this->secret . '|token'), $this->now());
    }

    /** The body as an object with exactly these keys (and an optional `version` of 1), or null. */
    private function small(Request $request, array $keys): ?stdClass
    {
        if (strlen($request->body) > 1024) {
            return null;
        }
        $body = fnx_json_object($request->body);
        if ($body === null) {
            return null;
        }
        $given = array_keys((array) $body);
        $extra = array_diff($given, [...$keys, 'version']);
        if ($extra !== [] || array_diff($keys, $given) !== [] || (isset($body->version) && $body->version !== 1)) {
            return null;
        }
        return $body;
    }

    private static function cleanEmail(mixed $email): ?string
    {
        if (!is_string($email)) {
            return null;
        }
        $email = strtolower(trim($email));
        // PHP's own check accepts quoted names ("a,b"@x.com) and comments; a mail program may read those as two recipients.
        return strlen($email) <= 254 && filter_var($email, FILTER_VALIDATE_EMAIL) !== false
            && preg_match('~^[a-z0-9._+\-]+@[a-z0-9.\-]+$~', $email) === 1 ? $email : null;
    }

    private function sendCode(Request $request): Response
    {
        if (($limited = $this->limiter->guard('backup-code-ip', $request->network(), 5, FNX_CODE_SECONDS, $this->now())) !== null) {
            return $limited;
        }
        if (($limited = $this->limiter->guard('backup-code-ip-hour', $request->network(), FNX_CODES_PER_HOUR_PER_NETWORK, 3600, $this->now())) !== null) {
            return $limited;
        }
        $body = $this->small($request, ['email']);
        $email = $body === null ? null : self::cleanEmail($body->email);
        if ($email === null) {
            return Response::error(400, 'bad_request');
        }
        $emailHash = $this->emailHash($email);
        if (($limited = $this->limiter->guard('backup-code-email', $emailHash, 3, FNX_CODE_SECONDS, $this->now())) !== null) {
            return $limited;
        }
        // An address with an account has an hourly allowance of its own, so strangers using up the shared one cannot block it.
        $pool = $this->store->findAccount($emailHash) === null ? 'backup-code-all' : 'backup-code-known';
        if (($limited = $this->limiter->guard($pool, 'all', $this->codesPerHour, 3600, $this->now())) !== null) {
            return $limited;
        }
        $code = str_pad((string) random_int(0, 999_999), 6, '0', STR_PAD_LEFT);
        $hash = $this->codeHash($emailHash, $code);
        $now = $this->now();
        // While a code is alive a request stores and mails nothing, so a stranger who knows an email can neither replace
        // the code its owner got nor push its expiry on. The answer is the same as for a fresh code.
        if (!$this->store->putCode($emailHash, $hash, $now + FNX_CODE_SECONDS, $now)) {
            $left = $this->store->getCode($emailHash);
            return Response::json(['ok' => true, 'expiresInSeconds' => max(1, ($left['expiresAt'] ?? $now) - $now)], 200, Response::cache(0));
        }
        $mail = fnx_mail_backup_code($code);
        if (!$this->mailer->send($email, $mail['subject'], $mail['text'], $mail['html'])) {
            $this->store->deleteCode($emailHash, $hash);
            return Response::error(500, 'mail_failed');
        }
        return Response::json(['ok' => true, 'expiresInSeconds' => FNX_CODE_SECONDS], 200, Response::cache(0));
    }

    private function openSession(Request $request): Response
    {
        if (($limited = $this->limiter->guard('backup-session-ip', $request->network(), 10, FNX_CODE_SECONDS, $this->now())) !== null) {
            return $limited;
        }
        $body = $this->small($request, ['email', 'code']);
        $email = $body === null ? null : self::cleanEmail($body->email);
        if ($body === null || $email === null || !is_string($body->code) || preg_match('~^\d{6}$~', $body->code) !== 1) {
            return Response::error(400, 'bad_request');
        }
        $emailHash = $this->emailHash($email);
        // Counted before the code is looked at, and by network and email, so a stranger who knows an email can use up only their own tries.
        $mine = $this->limiter->check('backup-try', $request->network() . '|' . $emailHash, FNX_CODE_TRIES_PER_NETWORK, FNX_CODE_SECONDS, $this->now());
        if (!$mine['allowed'] || !$this->store->tryCode($emailHash, $this->codeHash($emailHash, $body->code), $this->now())) {
            return Response::error(401, 'bad_code');
        }
        if ($this->store->findAccount($emailHash) === null) {
            $limited = $this->limiter->guard('backup-new-account', $request->network(), $this->newAccountsPerDay, 86400, $this->now())
                ?? $this->limiter->guard('backup-new-account-all', 'all', FNX_NEW_ACCOUNTS_PER_DAY_ALL, 86400, $this->now());
            if ($limited !== null) {
                return $limited;
            }
        }
        $this->store->deleteCode($emailHash);
        $account = $this->store->accountFor($emailHash, $this->now());
        $token = bin2hex(random_bytes(32));
        $expires = $this->now() + $this->sessionDays * 86400;
        $this->store->createSession(hash_hmac('sha256', $token, $this->secret . '|token'), $account, $expires);
        return Response::json([
            'token' => $token,
            'expiresAt' => self::iso($expires),
            'quotaBytes' => $this->quotaBytes,
            'usedBytes' => $this->used($account),
        ], 200, Response::cache(0));
    }

    private function used(int $account): int
    {
        return array_sum(array_column($this->store->snapshots($account), 'bytes'));
    }

    /** @param array{id:string,createdAt:int,bytes:int} $s */
    private static function info(array $s): array
    {
        return ['id' => $s['id'], 'createdAt' => self::iso($s['createdAt']), 'bytes' => $s['bytes']];
    }

    private function list(int $account): Response
    {
        return Response::json([
            'snapshots' => array_map([self::class, 'info'], $this->store->snapshots($account)),
            'usedBytes' => $this->used($account),
            'quotaBytes' => $this->quotaBytes,
        ], 200, Response::cache(0));
    }

    private function snapshotKey(int $account): string
    {
        return sodium_crypto_generichash('fnx-snapshot|' . $account, $this->key, SODIUM_CRYPTO_SECRETBOX_KEYBYTES);
    }

    private function upload(int $account, Request $request): Response
    {
        if (($limited = $this->limiter->guard('backup-put', 'account-' . $account, 60, 3600, $this->now())) !== null) {
            return $limited;
        }
        $bytes = strlen($request->body);
        if ($this->used($account) + $bytes > $this->quotaBytes) {
            return Response::error(413, 'over_quota');
        }
        $fits = $this->headroom ?? 'fnx_memory_headroom';
        $decodes = $fits($bytes);
        if (!$decodes && !$fits($bytes, null, null, 3)) {
            return Response::error(413, 'too_big');
        }
        if ($decodes) {
            $body = fnx_json_object($request->body);
            $keys = $body === null ? [] : array_keys((array) $body);
            sort($keys);
            $valid = $body !== null && $keys === ['snapshot', 'version'] && $body->version === 1 && $body->snapshot instanceof stdClass;
            unset($body);
        } else {
            // Too big to decode: the wrapper is read in place, and the text is checked as JSON where PHP can do that without building it.
            $valid = fnx_snapshot_wrapper_ok($request->body) && (!function_exists('json_validate') || json_validate($request->body, 64));
        }
        if (!$valid) {
            return Response::error(400, 'bad_request');
        }
        $nonce = random_bytes(SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
        $id = bin2hex(random_bytes(16));
        $this->blobs->put($id, $nonce . sodium_crypto_secretbox($request->body, $nonce, $this->snapshotKey($account)));
        $now = $this->now();
        try {
            $used = $this->store->addSnapshotWithinQuota($account, $id, $now, $bytes, $this->quotaBytes);
        } catch (Throwable $error) {
            $this->blobs->delete($id);
            throw $error;
        }
        if ($used === null) {
            $this->blobs->delete($id);
            return Response::error(413, 'over_quota');
        }
        return Response::json([
            'snapshot' => self::info(['id' => $id, 'createdAt' => $now, 'bytes' => $bytes]),
            'usedBytes' => $used,
        ], 200, Response::cache(0));
    }

    private function download(int $account, string $id): Response
    {
        $blob = $this->store->snapshot($account, $id) === null ? null : $this->blobs->get($id);
        if ($blob === null || strlen($blob) <= SODIUM_CRYPTO_SECRETBOX_NONCEBYTES) {
            return Response::error(404, 'not_found');
        }
        $nonce = substr($blob, 0, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
        $plain = sodium_crypto_secretbox_open(substr($blob, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES), $nonce, $this->snapshotKey($account));
        if ($plain === false) {
            return Response::error(500, 'server_error');
        }
        // The stored body is `{ "version": 1, "snapshot": ... }`, which is the answer itself, so the file comes back unchanged.
        return Response::raw($plain, 200, Response::cache(0));
    }

    private function deleteOne(int $account, string $id): Response
    {
        if (!$this->store->deleteSnapshot($account, $id)) {
            return Response::error(404, 'not_found');
        }
        $this->blobs->delete($id);
        return Response::json(['ok' => true], 200, Response::cache(0));
    }

    private function deleteAccount(int $account): Response
    {
        foreach ($this->store->deleteAccount($account) as $id) {
            $this->blobs->delete($id);
        }
        return Response::json(['ok' => true], 200, Response::cache(0));
    }
}
