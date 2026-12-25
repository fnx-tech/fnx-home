<?php
declare(strict_types=1);

require_once __DIR__ . '/response.php';
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/transaction.php';

interface RateStore
{
    /** Count one hit on a key; a key whose window ended starts over. @return array{0:int,1:int} [count, expiresAt] */
    public function hit(string $key, int $now, int $window): array;

    /** Forget every key whose window has ended. */
    public function sweep(int $now): void;
}

/** One row per hashed key in `rate_limits`: a count and an expiry, never an address. */
final class PdoRateStore implements RateStore
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function hit(string $key, int $now, int $window): array
    {
        $row = fnx_in_transaction($this->pdo, function () use ($key, $now, $window): array {
            $this->pdo->prepare(
                'INSERT INTO rate_limits (key_hash, hits, expires_at) VALUES (?, 1, ?) ON DUPLICATE KEY UPDATE '
                . 'hits = IF(expires_at <= ?, 1, hits + 1), expires_at = IF(expires_at <= ?, VALUES(expires_at), expires_at)',
            )->execute([$key, $now + $window, $now, $now]);
            $statement = $this->pdo->prepare('SELECT hits, expires_at FROM rate_limits WHERE key_hash = ?');
            $statement->execute([$key]);
            return $statement->fetch(PDO::FETCH_ASSOC);
        });
        return [(int) $row['hits'], (int) $row['expires_at']];
    }

    public function sweep(int $now): void
    {
        $this->pdo->prepare('DELETE FROM rate_limits WHERE expires_at <= ?')->execute([$now]);
    }
}

final class ArrayRateStore implements RateStore
{
    /** @var array<string,array{0:int,1:int}> */
    public array $items = [];

    public function hit(string $key, int $now, int $window): array
    {
        [$count, $expires] = $this->items[$key] ?? [0, 0];
        if ($expires <= $now) {
            [$count, $expires] = [0, $now + $window];
        }
        return $this->items[$key] = [$count + 1, $expires];
    }

    public function sweep(int $now): void
    {
        $this->items = array_filter($this->items, static fn (array $item): bool => $item[1] > $now);
    }
}

/** The limit of one endpoint per network, from `<configKey>.limit` and `<configKey>.window` (seconds). */
function fnx_rate_guard(Config $config, Request $request, string $bucket, string $configKey, int $limit, int $window): ?Response
{
    return RateLimiter::fromConfig($config)->guard(
        $bucket,
        $request->network(),
        (int) $config->get($configKey . '.limit', $limit),
        (int) $config->get($configKey . '.window', $window),
    );
}

/**
 * A limit per caller. The caller is only ever seen as an HMAC of its address with the server's secret, so the
 * store cannot be turned back into addresses, and a key disappears when its window ends. Nothing is logged.
 */
final class RateLimiter
{
    public function __construct(
        private readonly RateStore $store,
        private readonly string $secret,
        private readonly int $sweepOneIn = 50,
    ) {
    }

    public static function fromConfig(Config $config): self
    {
        return new self(new PdoRateStore($config->pdo()), (string) $config->get('secret', ''));
    }

    /** @return array{allowed:bool,retryAfter:int} */
    public function check(string $bucket, string $subject, int $limit, int $window, ?int $now = null): array
    {
        $now ??= time();
        $key = hash_hmac('sha256', $bucket . '|' . $subject, $this->secret);
        [$count, $expires] = $this->store->hit($key, $now, $window);
        if ($this->sweepOneIn > 0 && random_int(1, $this->sweepOneIn) === 1) {
            $this->store->sweep($now);
        }
        return ['allowed' => $count <= $limit, 'retryAfter' => max(1, $expires - $now)];
    }

    /** A 429 answer when the caller is over the limit, else null. A caller with no readable address is refused. */
    public function guard(string $bucket, ?string $subject, int $limit, int $window, ?int $now = null): ?Response
    {
        if ($subject === null) {
            return Response::error(400, 'bad_request');
        }
        $result = $this->check($bucket, $subject, $limit, $window, $now);
        return $result['allowed'] ? null : Response::tooMany($result['retryAfter']);
    }
}
