<?php
declare(strict_types=1);

/**
 * POST /usage: checks the events against fixed lists and passes them to Matomo's tracking address as one bulk request.
 * Only the body is read: the caller's address, user agent and language header never leave this file.
 */

const FNX_USAGE_MAX_EVENTS = 10;
const FNX_USAGE_PAGE = 'https://fnx.tools/';
const FNX_USAGE_TIMEOUT = 2;
/** The name a widget added by link or file is counted under. */
const FNX_USAGE_OUTSIDE = 'outside';
const FNX_USAGE_TOOL_FROM = ['tools-card', 'tools-dialog', 'search', 'visitor-page'];
const FNX_USAGE_HOME_KINDS = ['visitor', 'normal', 'extension', 'home'];

/**
 * @param string[] $allowedTools ids of the tools list; an empty list accepts no tool event
 * @param string[] $allowedWidgets ids of the official widgets; `outside` is always accepted
 * @param string[] $allowedLanguages
 * @return array{visitor:string,events:array<int,array{event:string,name?:string,from?:string}>}|null null when the body is not exactly the contract
 */
function fnx_usage_parse(string $body, array $allowedTools, array $allowedWidgets, array $allowedLanguages): ?array
{
    $request = fnx_json_object($body);
    if ($request === null) {
        return null;
    }
    $keys = array_keys((array) $request);
    sort($keys);
    if ($keys !== ['events', 'version', 'visitor'] || $request->version !== 1) {
        return null;
    }
    if (!is_string($request->visitor) || preg_match('~^[0-9a-f]{16}$~', $request->visitor) !== 1) {
        return null;
    }
    if (!is_array($request->events) || count($request->events) < 1 || count($request->events) > FNX_USAGE_MAX_EVENTS) {
        return null;
    }
    $events = [];
    foreach ($request->events as $raw) {
        $event = fnx_usage_event($raw, $allowedTools, array_merge($allowedWidgets, [FNX_USAGE_OUTSIDE]), $allowedLanguages);
        if ($event === null) {
            return null;
        }
        $events[] = $event;
    }
    return ['visitor' => $request->visitor, 'events' => $events];
}

/**
 * @param string[] $tools
 * @param string[] $widgets
 * @param string[] $languages
 * @return array{event:string,name?:string,from?:string}|null
 */
function fnx_usage_event(mixed $raw, array $tools, array $widgets, array $languages): ?array
{
    if (!$raw instanceof stdClass || !isset($raw->event) || !is_string($raw->event)) {
        return null;
    }
    // each event: the list its name comes from (null: no name allowed) and the list its from comes from (null: none allowed)
    $rules = [
        'tool-opened' => [$tools, FNX_USAGE_TOOL_FROM],
        'widget-added' => [$widgets, null],
        'widget-removed' => [$widgets, null],
        'home-opened' => [null, FNX_USAGE_HOME_KINDS],
        'language' => [null, $languages],
        'extension-installed' => [null, null],
    ];
    if (!isset($rules[$raw->event])) {
        return null;
    }
    [$names, $froms] = $rules[$raw->event];
    $allowed = ['event' => true, 'name' => $names !== null, 'from' => $froms !== null];
    $event = ['event' => $raw->event];
    foreach ((array) $raw as $key => $value) {
        if (($allowed[$key] ?? false) !== true) {
            return null;
        }
    }
    foreach (['name' => $names, 'from' => $froms] as $key => $list) {
        if ($list === null) {
            continue;
        }
        if (!isset($raw->$key) || !is_string($raw->$key) || !in_array($raw->$key, $list, true)) {
            return null;
        }
        $event[$key] = $raw->$key;
    }
    return $event;
}

/**
 * One Matomo bulk request: a JSON body of query strings, one per event.
 *
 * @param array<int,array{event:string,name?:string,from?:string}> $events
 */
function fnx_usage_matomo_body(string $visitor, array $events, int $siteId): string
{
    $requests = [];
    foreach ($events as $event) {
        $query = [
            'idsite' => $siteId,
            'rec' => 1,
            // Not `_id`: every event comes from this server's address, and Matomo would then take all visitors for one.
            'cid' => $visitor,
            'url' => FNX_USAGE_PAGE,
            'e_c' => $event['event'],
            'e_a' => $event['from'] ?? 'none',
        ];
        if (isset($event['name'])) {
            $query['e_n'] = $event['name'];
        }
        $query += ['ca' => 1, 'bots' => 1, 'send_image' => 0];
        $requests[] = '?' . http_build_query($query, '', '&', PHP_QUERY_RFC3986);
    }
    return json_encode(['requests' => $requests], JSON_THROW_ON_ERROR);
}

/** Posts the body to Matomo; false on any failure. Sends no header but the content type. */
function fnx_usage_post(string $url, string $body, int $timeout = FNX_USAGE_TIMEOUT): bool
{
    $curl = curl_init($url);
    if ($curl === false) {
        return false;
    }
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_CONNECTTIMEOUT => $timeout,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_RETURNTRANSFER => true,
    ]);
    $done = curl_exec($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    curl_close($curl);
    return $done !== false && $status >= 200 && $status < 300;
}

/**
 * `POST /usage`. A Matomo that is down, or no Matomo address, still answers `ok`: the app never retries and the event is lost.
 *
 * @param string[] $allowedTools
 * @param string[] $allowedWidgets
 * @param string[] $allowedLanguages
 * @param callable(string,string):bool|null $send receives Matomo's address and the bulk body; null drops the events
 */
function fnx_usage_handle(
    Request $request,
    array $allowedTools,
    array $allowedWidgets,
    array $allowedLanguages,
    string $matomoUrl = '',
    int $siteId = 1,
    ?callable $send = null,
): Response {
    if (($wrong = fnx_only($request, 'POST')) !== null) {
        return $wrong;
    }
    $parsed = fnx_usage_parse($request->body, $allowedTools, $allowedWidgets, $allowedLanguages);
    if ($parsed === null) {
        return Response::error(400, 'bad_report');
    }
    if ($matomoUrl !== '') {
        try {
            ($send ?? 'fnx_usage_post')($matomoUrl, fnx_usage_matomo_body($parsed['visitor'], $parsed['events'], $siteId));
        } catch (Throwable) {
            // the events are lost, nothing is written about them
        }
    }
    return Response::json(['ok' => true], 200, Response::cache(0));
}

/** The widget ids in the store's list; none when the file is missing or broken. @return string[] */
function fnx_usage_store_ids(string $file): array
{
    $text = @file_get_contents($file, false, null, 0, 1_000_000);
    $list = is_string($text) ? json_decode($text, true) : null;
    $widgets = is_array($list) && is_array($list['widgets'] ?? null) ? $list['widgets'] : [];
    $ids = array_map(static fn (mixed $w): mixed => is_array($w) ? ($w['id'] ?? null) : null, $widgets);
    return array_values(array_filter($ids, static fn (mixed $id): bool => is_string($id) && preg_match('~^[a-z0-9-]{1,40}$~', $id) === 1));
}
