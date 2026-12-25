<?php
declare(strict_types=1);

/**
 * The admin page. No password: the admin asks for a code, a 6-digit one-time code goes to the configured address,
 * and typing it starts a session. The service takes its store, mailer, clock and limiter, so tests run it with fakes.
 * Needs `Mailer` from lib/mail.php, `fnx_mail_admin_code` from lib/mailtemplate.php and `Response` from lib/.
 */

const FNX_ADMIN_CODE_SECONDS = 600;
/** Wrong tries one code allows in all, from every network together. */
const FNX_ADMIN_CODE_TRIES = 25;
const FNX_ADMIN_COOKIE = 'fnx_admin';

interface AdminStore
{
    /** Store the code unless one is still alive: a live code is never replaced and its tries are never renewed. */
    public function putCode(string $codeHash, int $expiresAt, int $now): bool;

    /**
     * One try at the code, checked and counted in one step. True once for the right code, which is used up by it;
     * false when there is no live code, its tries are used up, or the guess is wrong (a wrong one is counted).
     */
    public function tryCode(string $codeHash, int $now): bool;

    /** Remove the live code only when it is this one, so a newer code is never taken away. */
    public function deleteCode(string $codeHash): void;

    public function createSession(string $tokenHash, int $expiresAt): void;

    public function sessionValid(string $tokenHash, int $now): bool;

    public function deleteSession(string $tokenHash): void;

    /** @return array<int,array{t:int,v:float}> oldest first */
    public function dollarHistory(): array;

    /** @return array{updatedMs:int,dollar:?float,k21:?float,k18:?float}|null */
    public function latestPrices(): ?array;

    public function publishedAtMs(): ?int;

    /** @return array<int,array{ranAtMs:int,ok:bool,error:?string}> newest first */
    public function cronRuns(int $limit): array;
}

final class PdoAdminStore implements AdminStore
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function putCode(string $codeHash, int $expiresAt, int $now): bool
    {
        $renew = $this->pdo->prepare('UPDATE admin_codes SET code_hash = ?, expires_at = ?, attempts = 0 WHERE id = 1 AND expires_at <= ?');
        $renew->execute([$codeHash, $expiresAt, $now]);
        if ($renew->rowCount() > 0) {
            return true;
        }
        $first = $this->pdo->prepare('INSERT IGNORE INTO admin_codes (id, code_hash, expires_at, attempts) VALUES (1, ?, ?, 0)');
        $first->execute([$codeHash, $expiresAt]);
        return $first->rowCount() > 0;
    }

    public function tryCode(string $codeHash, int $now): bool
    {
        return fnx_in_transaction($this->pdo, function () use ($codeHash, $now): bool {
            $statement = $this->pdo->prepare('SELECT code_hash, expires_at, attempts FROM admin_codes WHERE id = 1 FOR UPDATE');
            $statement->execute();
            $row = $statement->fetch(PDO::FETCH_ASSOC);
            if ($row === false || (int) $row['expires_at'] <= $now || (int) $row['attempts'] >= FNX_ADMIN_CODE_TRIES) {
                return false;
            }
            $right = hash_equals((string) $row['code_hash'], $codeHash);
            $this->pdo->exec($right ? 'DELETE FROM admin_codes WHERE id = 1' : 'UPDATE admin_codes SET attempts = attempts + 1 WHERE id = 1');
            return $right;
        });
    }

    public function deleteCode(string $codeHash): void
    {
        $this->pdo->prepare('DELETE FROM admin_codes WHERE id = 1 AND code_hash = ?')->execute([$codeHash]);
    }

    public function createSession(string $tokenHash, int $expiresAt): void
    {
        $this->pdo->prepare('DELETE FROM admin_sessions WHERE expires_at < ?')->execute([time()]);
        $this->pdo->prepare('INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, ?)')->execute([$tokenHash, $expiresAt]);
    }

    public function sessionValid(string $tokenHash, int $now): bool
    {
        $statement = $this->pdo->prepare('SELECT 1 FROM admin_sessions WHERE token_hash = ? AND expires_at > ?');
        $statement->execute([$tokenHash, $now]);
        return $statement->fetchColumn() !== false;
    }

    public function deleteSession(string $tokenHash): void
    {
        $this->pdo->prepare('DELETE FROM admin_sessions WHERE token_hash = ?')->execute([$tokenHash]);
    }

    public function dollarHistory(): array
    {
        $rows = $this->pdo->query("SELECT t_ms, value FROM prices_history WHERE series = 'dollar' ORDER BY t_ms")->fetchAll(PDO::FETCH_ASSOC);
        return array_map(static fn (array $r): array => ['t' => (int) $r['t_ms'], 'v' => (float) $r['value']], $rows);
    }

    public function latestPrices(): ?array
    {
        $r = $this->pdo->query('SELECT updated_ms, dollar, k21, k18 FROM prices_latest WHERE id = 1')->fetch(PDO::FETCH_ASSOC);
        if ($r === false) {
            return null;
        }
        $num = static fn (mixed $v): ?float => $v === null ? null : (float) $v;
        return ['updatedMs' => (int) $r['updated_ms'], 'dollar' => $num($r['dollar']), 'k21' => $num($r['k21']), 'k18' => $num($r['k18'])];
    }

    public function publishedAtMs(): ?int
    {
        $value = $this->pdo->query('SELECT made_at_ms FROM prices_published WHERE id = 1')->fetchColumn();
        return $value === false ? null : (int) $value;
    }

    public function cronRuns(int $limit): array
    {
        $statement = $this->pdo->prepare('SELECT ran_at_ms, ok, error FROM prices_cron_runs ORDER BY id DESC LIMIT ' . max(1, $limit));
        $statement->execute();
        return array_map(
            static fn (array $r): array => ['ranAtMs' => (int) $r['ran_at_ms'], 'ok' => (int) $r['ok'] === 1, 'error' => $r['error'] === null ? null : (string) $r['error']],
            $statement->fetchAll(PDO::FETCH_ASSOC),
        );
    }
}

final class ArrayAdminStore implements AdminStore
{
    /** @var array{hash:string,expires:int,attempts:int}|null */
    public ?array $code = null;
    /** @var array<string,int> token hash => expiry */
    public array $sessions = [];
    public array $dollar = [];
    public ?array $latest = null;
    public ?int $publishedAt = null;
    public array $runs = [];

    public function putCode(string $codeHash, int $expiresAt, int $now): bool
    {
        if ($this->code !== null && $this->code['expires'] > $now) {
            return false;
        }
        $this->code = ['hash' => $codeHash, 'expires' => $expiresAt, 'attempts' => 0];
        return true;
    }

    public function tryCode(string $codeHash, int $now): bool
    {
        if ($this->code === null || $this->code['expires'] <= $now || $this->code['attempts'] >= FNX_ADMIN_CODE_TRIES) {
            return false;
        }
        if (hash_equals($this->code['hash'], $codeHash)) {
            $this->code = null;
            return true;
        }
        $this->code['attempts']++;
        return false;
    }

    public function deleteCode(string $codeHash): void
    {
        if ($this->code !== null && hash_equals($this->code['hash'], $codeHash)) {
            $this->code = null;
        }
    }

    public function createSession(string $tokenHash, int $expiresAt): void
    {
        $this->sessions[$tokenHash] = $expiresAt;
    }

    public function sessionValid(string $tokenHash, int $now): bool
    {
        return ($this->sessions[$tokenHash] ?? 0) > $now;
    }

    public function deleteSession(string $tokenHash): void
    {
        unset($this->sessions[$tokenHash]);
    }

    public function dollarHistory(): array
    {
        return $this->dollar;
    }

    public function latestPrices(): ?array
    {
        return $this->latest;
    }

    public function publishedAtMs(): ?int
    {
        return $this->publishedAt;
    }

    public function cronRuns(int $limit): array
    {
        return array_slice($this->runs, 0, $limit);
    }
}

final class AdminService
{
    /** @param \Closure():int $clock */
    public function __construct(
        private readonly AdminStore $store,
        private readonly Mailer $mailer,
        private readonly RateLimiter $limiter,
        private readonly string $secret,
        private readonly string $adminEmail,
        private readonly string $basePath,
        private readonly int $sessionSeconds,
        private readonly \Closure $clock,
        private readonly string $statsUrl = '',
        private readonly ?\Closure $defer = null,
    ) {
    }

    public static function fromConfig(Config $config): self
    {
        return new self(
            new PdoAdminStore($config->pdo()),
            fnx_mailer($config, (string) $config->get('admin.mail_from', 'noreply@fnx.tools')),
            RateLimiter::fromConfig($config),
            (string) $config->get('secret', ''),
            (string) $config->get('admin.email', ''),
            rtrim((string) $config->get('base_path', '/api'), '/'),
            max(1, (int) $config->get('admin.session_hours', 24)) * 3600,
            static fn (): int => time(),
            self::statsAddress((string) $config->get('matomo.url', '')),
            static fn (callable $job) => fnx_after_response($job, 30),
        );
    }

    /** The address of Matomo's pages, from its tracking address; empty when none is set or it is not a web address. */
    private static function statsAddress(string $trackingUrl): string
    {
        $page = preg_replace('~matomo\.php$~', '', $trackingUrl);
        return is_string($page) && preg_match('~^https://[^\s"<>]+$~', $page) === 1 ? $page : '';
    }

    public function handle(Request $request): Response
    {
        $route = $request->method . ' ' . $request->path;
        return match ($route) {
            'GET /admin' => $this->home($request),
            'POST /admin/code' => $this->sendCode($request),
            'POST /admin/enter' => $this->enter($request),
            'POST /admin/logout' => $this->logout($request),
            default => Response::error(404, 'not_found'),
        };
    }

    private function now(): int
    {
        return ($this->clock)();
    }

    private function codeHash(string $code): string
    {
        return hash_hmac('sha256', $code, $this->secret . '|admin-code');
    }

    private function tokenHash(string $token): string
    {
        return hash_hmac('sha256', $token, $this->secret . '|admin-token');
    }

    private function sessionToken(Request $request): ?string
    {
        $cookie = $request->header('cookie');
        if ($cookie !== null && preg_match('~(?:^|;\s*)' . FNX_ADMIN_COOKIE . '=([a-f0-9]{64})(?:;|$)~', $cookie, $m) === 1) {
            return $m[1];
        }
        return null;
    }

    private function signedIn(Request $request): bool
    {
        $token = $this->sessionToken($request);
        return $token !== null && $this->store->sessionValid($this->tokenHash($token), $this->now());
    }

    /** @return array<string,string> the form fields of a POST body */
    private static function form(Request $request): array
    {
        if (strlen($request->body) > 1024) {
            return [];
        }
        parse_str($request->body, $fields);
        return array_filter($fields, 'is_string');
    }

    private function cookie(string $value, int $maxAge): string
    {
        return FNX_ADMIN_COOKIE . '=' . $value . '; Max-Age=' . $maxAge . '; Path=' . $this->basePath . '/admin; HttpOnly; Secure; SameSite=Strict';
    }

    private function redirectHome(string $cookie): Response
    {
        return new Response(303, [
            'Location' => $this->basePath . '/admin',
            'Set-Cookie' => $cookie,
            'Cache-Control' => 'no-store',
        ], '');
    }

    private function page(string $title, string $body, int $status = 200): Response
    {
        $nonce = base64_encode(random_bytes(16));
        $html = '<!doctype html><html lang="en"><head><meta charset="utf-8">'
            . '<meta name="viewport" content="width=device-width, initial-scale=1">'
            . '<meta name="robots" content="noindex">'
            . '<meta name="color-scheme" content="light dark">'
            . '<title>' . self::e($title) . '</title><style nonce="' . $nonce . '">' . self::css() . '</style></head>'
            . '<body><main>' . $body . '</main></body></html>';
        return new Response($status, [
            'Content-Type' => 'text/html; charset=utf-8',
            'Cache-Control' => 'no-store',
            'X-Content-Type-Options' => 'nosniff',
            'X-Frame-Options' => 'DENY',
            'Referrer-Policy' => 'no-referrer',
            'X-Robots-Tag' => 'noindex',
            'Content-Security-Policy' => "default-src 'none'; style-src 'nonce-$nonce'; img-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
        ], $html);
    }

    private static function e(string $text): string
    {
        return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    private function loginPage(string $notice = '', int $status = 200): Response
    {
        $note = $notice === '' ? '' : '<p class="note">' . self::e($notice) . '</p>';
        return $this->page('Admin', '<h1>Admin</h1>' . $note
            . '<form method="post" action="' . self::e($this->basePath) . '/admin/code"><label>Admin email'
            . '<input type="email" name="email" autocomplete="email" required maxlength="254"></label>'
            . '<button type="submit">Email me a sign-in code</button></form>', $status);
    }

    private function codePage(string $notice, int $status = 200): Response
    {
        return $this->page('Admin', '<h1>Admin</h1><p class="note">' . self::e($notice) . '</p>'
            . '<form method="post" action="' . self::e($this->basePath) . '/admin/enter"><label>Sign-in code'
            . '<input type="text" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]*" required maxlength="12"></label>'
            . '<button type="submit">Sign in</button></form>'
            . '<p><a href="' . self::e($this->basePath) . '/admin">Use another address</a></p>', $status);
    }

    private function sendCode(Request $request): Response
    {
        $now = $this->now();
        if (($limited = $this->limiter->guard('admin-code-ip', $request->network(), 5, FNX_ADMIN_CODE_SECONDS, $now)) !== null) {
            return $limited;
        }
        $email = strtolower(trim(self::form($request)['email'] ?? ''));
        $isAdmin = $email !== '' && strlen($email) <= 254 && $this->adminEmail !== ''
            && hash_equals(strtolower($this->adminEmail), $email);
        // Every request gets the same page, so the answer never tells a stranger whether the address is the admin's.
        // A request while a code is alive stores and mails nothing: a stranger who types the admin's address can neither
        // cancel the code the admin just got nor give anyone fresh tries at it.
        if ($isAdmin) {
            $code = str_pad((string) random_int(0, 999_999), 6, '0', STR_PAD_LEFT);
            $hash = $this->codeHash($code);
            if ($this->store->putCode($hash, $now + FNX_ADMIN_CODE_SECONDS, $now)) {
                $message = fnx_mail_admin_code($code);
                // A code that was not mailed is dropped, so the admin can ask again at once.
                $mail = function () use ($hash, $message): void {
                    if (!$this->mailer->send($this->adminEmail, $message['subject'], $message['text'], $message['html'])) {
                        $this->store->deleteCode($hash);
                    }
                };
                // Sent once the page has gone out, so the page is not slower for the real admin address.
                $this->defer === null ? $mail() : ($this->defer)($mail);
            }
        }
        return $this->codePage('If that is the admin address, a sign-in code is on its way. It works once, for 10 minutes.');
    }

    private function enter(Request $request): Response
    {
        $now = $this->now();
        if (($limited = $this->limiter->guard('admin-enter-ip', $request->network(), 10, FNX_ADMIN_CODE_SECONDS, $now)) !== null) {
            return $limited;
        }
        $code = preg_replace('~\s+~', '', self::form($request)['code'] ?? '');
        if (preg_match('~^\d{6}$~', (string) $code) !== 1 || !$this->store->tryCode($this->codeHash($code), $now)) {
            return $this->codePage('That code is wrong or has expired.', 401);
        }
        $session = bin2hex(random_bytes(32));
        $this->store->createSession($this->tokenHash($session), $now + $this->sessionSeconds);
        return $this->redirectHome($this->cookie($session, $this->sessionSeconds));
    }

    private function logout(Request $request): Response
    {
        $token = $this->sessionToken($request);
        if ($token !== null) {
            $this->store->deleteSession($this->tokenHash($token));
        }
        return $this->redirectHome($this->cookie('', 0));
    }

    private function home(Request $request): Response
    {
        if (!$this->signedIn($request)) {
            return $this->loginPage();
        }
        $now = $this->now();
        $body = '<header><h1>Admin</h1><form method="post" action="' . self::e($this->basePath) . '/admin/logout">'
            . '<button type="submit">Sign out</button></form></header>'
            . $this->statsSection()
            . $this->pricesSection($now)
            . $this->cronSection($now);
        return $this->page('Admin', $body);
    }

    /** The usage counts live in Matomo: the page only links to it. */
    private function statsSection(): string
    {
        if ($this->statsUrl === '') {
            return '';
        }
        return '<section><h2>Usage</h2><p><a href="' . self::e($this->statsUrl) . '">Open Matomo</a></p></section>';
    }

    private function pricesSection(int $nowSeconds): string
    {
        $latest = $this->store->latestPrices();
        $html = '<section><h2>Prices</h2>';
        if ($latest === null) {
            return $html . '<p class="muted">No prices read yet.</p></section>';
        }
        $fmt = static fn (?float $v): string => $v === null ? '-' : number_format($v, 0, '.', ',');
        $published = $this->store->publishedAtMs();
        $html .= '<table><tbody><tr><th>Dollar (100)</th><td class="num">' . $fmt($latest['dollar']) . '</td></tr>'
            . '<tr><th>Gold 21</th><td class="num">' . $fmt($latest['k21']) . '</td></tr>'
            . '<tr><th>Gold 18</th><td class="num">' . $fmt($latest['k18']) . '</td></tr>'
            . '<tr><th>Last reading</th><td class="num">' . self::when($latest['updatedMs'], $nowSeconds) . '</td></tr>'
            . '<tr><th>Last published</th><td class="num">' . ($published === null ? '-' : self::when($published, $nowSeconds)) . '</td></tr>'
            . '</tbody></table><h3>Dollar, last 30 days</h3>' . self::lineChart($this->store->dollarHistory());
        return $html . '</section>';
    }

    /** @param array<int,array{t:int,v:float}> $points */
    private static function lineChart(array $points): string
    {
        if (count($points) < 2) {
            return '<p class="muted">Not enough history yet.</p>';
        }
        $width = 720;
        $height = 180;
        $t0 = $points[0]['t'];
        $span = max(1, $points[count($points) - 1]['t'] - $t0);
        $values = array_column($points, 'v');
        $min = min($values);
        $range = max(1e-9, max($values) - $min);
        $line = [];
        foreach ($points as $p) {
            $line[] = sprintf('%.1f,%.1f', ($p['t'] - $t0) / $span * $width, 10 + (1 - ($p['v'] - $min) / $range) * ($height - 30));
        }
        return '<svg class="chart" viewBox="0 0 ' . $width . ' ' . $height . '" role="img" aria-label="Dollar price">'
            . '<polyline class="line" points="' . implode(' ', $line) . '"/>'
            . '<text class="axis" x="2" y="10">' . number_format(max($values), 0, '.', ',') . '</text>'
            . '<text class="axis" x="2" y="' . ($height - 2) . '">' . number_format($min, 0, '.', ',') . '</text></svg>';
    }

    private function cronSection(int $nowSeconds): string
    {
        $runs = $this->store->cronRuns(10);
        $html = '<section><h2>Prices timer</h2>';
        if ($runs === []) {
            return $html . '<p class="muted">The timer has not run yet.</p></section>';
        }
        $last = $runs[0];
        $html .= '<p class="' . ($last['ok'] ? 'ok' : 'bad') . '">Last run ' . self::when($last['ranAtMs'], $nowSeconds) . ': '
            . ($last['ok'] ? 'ok' : 'failed') . '</p>';
        if (!$last['ok']) {
            $html .= '<p class="bad">' . self::e((string) $last['error']) . '</p>';
        }
        $html .= '<div class="scroll"><table><thead><tr><th>When (UTC)</th><th>Result</th><th>Error</th></tr></thead><tbody>';
        foreach ($runs as $run) {
            $html .= '<tr><td>' . gmdate('Y-m-d H:i', intdiv($run['ranAtMs'], 1000)) . '</td><td class="'
                . ($run['ok'] ? 'ok' : 'bad') . '">' . ($run['ok'] ? 'ok' : 'failed') . '</td><td>' . self::e((string) $run['error']) . '</td></tr>';
        }
        return $html . '</tbody></table></div></section>';
    }

    private static function when(int $ms, int $nowSeconds): string
    {
        $seconds = max(0, $nowSeconds - intdiv($ms, 1000));
        $ago = $seconds < 3600 ? intdiv($seconds, 60) . ' min ago' : ($seconds < 172800 ? intdiv($seconds, 3600) . ' h ago' : intdiv($seconds, 86400) . ' days ago');
        return gmdate('Y-m-d H:i', intdiv($ms, 1000)) . ' UTC (' . $ago . ')';
    }

    private static function css(): string
    {
        return ':root{--bg:#fff;--fg:#1a1a1a;--muted:#666;--line:#ddd;--accent:#2563eb;--ok:#15803d;--bad:#b91c1c}'
            . '@media(prefers-color-scheme:dark){:root{--bg:#111;--fg:#eee;--muted:#999;--line:#333;--accent:#60a5fa;--ok:#4ade80;--bad:#f87171}}'
            . 'body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,sans-serif}'
            . 'main{max-width:60rem;margin:0 auto;padding:1rem}header{display:flex;justify-content:space-between;align-items:center;gap:1rem}'
            . 'h1{font-size:1.5rem}h2{font-size:1.2rem;margin-top:2rem}h3{font-size:1rem}'
            . 'label{display:block;margin:1rem 0 .5rem}input{display:block;width:100%;box-sizing:border-box;padding:.6rem;font:inherit;color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:.4rem}'
            . 'button{padding:.6rem 1rem;font:inherit;color:#fff;background:var(--accent);border:0;border-radius:.4rem;margin-top:.5rem}'
            . 'header button{margin:0}.note{padding:.6rem;border:1px solid var(--line);border-radius:.4rem}'
            . '.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%}th,td{padding:.35rem .6rem;border-bottom:1px solid var(--line);text-align:start;white-space:nowrap}'
            . '.num{text-align:end;font-variant-numeric:tabular-nums}.sum th,.sum td{font-weight:700}'
            . '.chart{width:100%;height:auto;display:block}.line{fill:none;stroke:var(--accent);stroke-width:2}.axis{fill:var(--muted);font-size:10px}'
            . '.muted{color:var(--muted)}.ok{color:var(--ok)}.bad{color:var(--bad)}';
    }
}
