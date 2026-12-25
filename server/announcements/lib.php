<?php
declare(strict_types=1);

/** S5: the announcements file the owner uploads, its checker and the answer built from it. */

const FNX_ANNOUNCEMENT_KEYS = ['id', 'date', 'title', 'body', 'link', 'endDate', 'pinned'];

function fnx_valid_web_address(mixed $value): bool
{
    return is_string($value) && strlen($value) <= 2048 && preg_match('~^https?://[^\s/$.?#][^\s]*$~i', $value) === 1;
}

/** A text per language: `en` is required, every key is a language code, every value a non-empty text. */
function fnx_valid_localized(mixed $value, int $max): ?string
{
    if (!is_array($value) || $value === [] || array_is_list($value)) {
        return 'must be an object with an "en" text';
    }
    if (!isset($value['en']) || !is_string($value['en']) || trim($value['en']) === '') {
        return 'needs an "en" text';
    }
    foreach ($value as $lang => $text) {
        if (!is_string($lang) || preg_match('~^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$~', $lang) !== 1) {
            return 'has a bad language code "' . $lang . '"';
        }
        if (!is_string($text) || trim($text) === '' || mb_strlen($text) > $max) {
            return 'text for "' . $lang . '" is empty or longer than ' . $max;
        }
    }
    return null;
}

/**
 * Checks the decoded file `{ "items": [...] }` (a `version` of 1 is allowed). Returns every problem found, and
 * the items in the contract's shape when there are none.
 *
 * @return array{errors:string[],items:array<int,array<string,mixed>>}
 */
function fnx_announcements_validate(mixed $doc): array
{
    $errors = [];
    if (!is_array($doc) || array_is_list($doc) || !isset($doc['items']) || !is_array($doc['items']) || !array_is_list($doc['items'])) {
        return ['errors' => ['the file must be an object with an "items" list'], 'items' => []];
    }
    foreach (array_keys($doc) as $key) {
        if ($key !== 'items' && $key !== 'version') {
            $errors[] = 'unknown top-level key "' . $key . '"';
        }
    }
    if (isset($doc['version']) && $doc['version'] !== 1) {
        $errors[] = '"version" must be 1';
    }

    $items = [];
    $ids = [];
    foreach ($doc['items'] as $i => $item) {
        $at = 'item ' . ($i + 1);
        if (!is_array($item) || array_is_list($item)) {
            $errors[] = "$at: must be an object";
            continue;
        }
        foreach (array_keys($item) as $key) {
            if (!in_array($key, FNX_ANNOUNCEMENT_KEYS, true)) {
                $errors[] = "$at: unknown key \"$key\"";
            }
        }
        if (!isset($item['id']) || !is_string($item['id']) || preg_match('~^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$~', $item['id']) !== 1) {
            $errors[] = "$at: \"id\" must be 1-64 letters, digits, dot, dash or underscore";
        } elseif (isset($ids[$item['id']])) {
            $errors[] = "$at: duplicate id \"{$item['id']}\"";
        } else {
            $ids[$item['id']] = true;
        }
        if (!fnx_valid_day($item['date'] ?? null)) {
            $errors[] = "$at: \"date\" must be a real YYYY-MM-DD day";
        }
        if (($problem = fnx_valid_localized($item['title'] ?? null, 200)) !== null) {
            $errors[] = "$at: title $problem";
        }
        if (($problem = fnx_valid_localized($item['body'] ?? null, 2000)) !== null) {
            $errors[] = "$at: body $problem";
        }
        if (array_key_exists('link', $item) && !fnx_valid_web_address($item['link'])) {
            $errors[] = "$at: \"link\" must be an http or https address";
        }
        if (array_key_exists('endDate', $item) && !fnx_valid_day($item['endDate'])) {
            $errors[] = "$at: \"endDate\" must be a real YYYY-MM-DD day";
        }
        if (array_key_exists('pinned', $item) && !is_bool($item['pinned'])) {
            $errors[] = "$at: \"pinned\" must be true or false";
        }
        if ($errors === []) {
            $clean = [];
            foreach (FNX_ANNOUNCEMENT_KEYS as $key) {
                if (array_key_exists($key, $item)) {
                    $clean[$key] = $item[$key];
                }
            }
            $items[] = $clean;
        }
    }
    return ['errors' => $errors, 'items' => $errors === [] ? $items : []];
}

/** The answer of `GET /announcements` from the file's text. A missing file is an empty list: nothing was announced yet. Answers 500 when the file is wrong, 304 when the visitor has it. */
function fnx_announcements_answer(?string $fileText, ?string $ifNoneMatch): Response
{
    $result = $fileText === null
        ? ['errors' => [], 'items' => []]
        : fnx_announcements_validate(json_decode($fileText, true));
    if ($result['errors'] !== []) {
        return Response::error(500, 'bad_file');
    }
    $response = Response::json(['items' => $result['items']], 200, Response::cache(3600));
    $etag = '"' . substr(hash('sha256', $response->body), 0, 32) . '"';
    $response = $response->withHeaders(['ETag' => $etag]);
    if ($ifNoneMatch !== null && in_array($etag, array_map('trim', explode(',', str_replace('W/', '', $ifNoneMatch))), true)) {
        return new Response(304, $response->headers, '');
    }
    return $response;
}
