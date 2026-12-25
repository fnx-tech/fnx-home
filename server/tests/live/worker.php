<?php
declare(strict_types=1);

/** One child of `live_parallel()`: waits for the shared start time, does one job on its own connection, prints {"result": ...}. */
require_once __DIR__ . '/support.php';

[, $start, $json] = $argv;
$args = json_decode($json, true, 64, JSON_THROW_ON_ERROR);

$pdo = live_pdo();
$wait = (float) $start - microtime(true);
if ($wait > 0) {
    usleep((int) ($wait * 1_000_000));
}

$result = match ($args['job']) {
    'rate' => (static function () use ($pdo, $args): array {
        $store = new PdoRateStore($pdo);
        $counts = [];
        for ($i = 0; $i < $args['times']; $i++) {
            $counts[] = $store->hit($args['key'], $args['now'], $args['window'])[0];
        }
        return $counts;
    })(),
    'lock' => (static function () use ($pdo, $args): array {
        $store = new PdoPricesStore($pdo);
        $got = $store->tryLock();
        if ($got) {
            usleep($args['hold_ms'] * 1000);
            $store->unlock();
        }
        return ['got' => $got];
    })(),
    'upload' => (static function () use ($pdo, $args): array {
        $used = (new PdoBackupStore($pdo))->addSnapshotWithinQuota($args['account'], $args['id'], $args['now'], $args['bytes'], $args['quota']);
        return ['used' => $used];
    })(),
    'trycode' => (static function () use ($pdo, $args): array {
        $store = new PdoBackupStore($pdo);
        $answers = [];
        for ($i = 0; $i < $args['times']; $i++) {
            $answers[] = $store->tryCode($args['hash'], $args['guess'], $args['now']);
        }
        return $answers;
    })(),
    'admintry' => (static function () use ($pdo, $args): array {
        $store = new PdoAdminStore($pdo);
        $answers = [];
        for ($i = 0; $i < $args['times']; $i++) {
            $answers[] = $store->tryCode($args['hash'], $args['now']);
        }
        return $answers;
    })(),
    'adminenter' => (static function () use ($args): array {
        $statuses = [];
        for ($i = 0; $i < $args['times']; $i++) {
            $statuses[] = live_http('POST', $args['url'], ['Content-Type: application/x-www-form-urlencoded'], 'code=' . $args['code'])['status'];
        }
        return $statuses;
    })(),
    'mail' => (static function () use ($args): array {
        return ['sent' => (new PhpMailer($args['from']))->send($args['to'], $args['subject'], $args['text'])];
    })(),
    default => throw new InvalidArgumentException('job'),
};
echo json_encode(['result' => $result], JSON_THROW_ON_ERROR);
