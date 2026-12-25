<?php
declare(strict_types=1);

require_once __DIR__ . '/response.php';
require_once __DIR__ . '/cors.php';
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/request.php';
require_once __DIR__ . '/transaction.php';
require_once __DIR__ . '/ratelimit.php';
require_once __DIR__ . '/fetch.php';
require_once __DIR__ . '/validate.php';

/**
 * The common path of every call: answer OPTIONS, refuse a body that is too big, run the handler, add CORS.
 * A failure inside the handler becomes a bare 500: no message and no log, so nothing about the caller is written.
 *
 * @param callable(Request):Response $handler
 */
function fnx_dispatch(Config $config, Request $request, callable $handler): Response
{
    $allowed = (string) $config->get('origin', 'https://fnx.tools');
    if ($request->method === 'OPTIONS') {
        return fnx_preflight($request->origin(), $allowed);
    }
    if ($request->bodyTooBig) {
        $response = Response::error(413, 'too_big');
    } else {
        try {
            $response = $handler($request);
        } catch (Throwable) {
            $response = Response::error(500, 'server_error');
        }
    }
    return $response->withHeaders(fnx_cors_headers($request->origin(), $allowed));
}

/** No PHP warning or error text may reach a response body. */
function fnx_quiet_errors(): void
{
    ini_set('display_errors', '0');
    ini_set('html_errors', '0');
}

/**
 * Runs the gate before the body is read; a response from it (with CORS) answers the call, null lets it go on.
 *
 * @param callable(Config,Request):?Response $gate
 */
function fnx_gate(Config $config, Request $request, callable $gate): ?Response
{
    if ($request->method === 'OPTIONS' || $request->bodyTooBig) {
        return null;
    }
    try {
        $denied = $gate($config, $request);
    } catch (Throwable) {
        $denied = Response::error(500, 'server_error');
    }
    return $denied?->withHeaders(fnx_cors_headers($request->origin(), (string) $config->get('origin', 'https://fnx.tools')));
}

/**
 * Read the call from PHP's globals, run it and send the answer. Each endpoint's `index.php` ends with this.
 * A `$gate` runs on the headers alone: the body is read only if it lets the call through.
 *
 * @param callable(Config,Request):Response $handler
 * @param int|callable(Config):int $maxBody
 * @param (callable(Config,Request):?Response)|null $gate
 */
function fnx_run(callable $handler, int|callable $maxBody = 8192, ?callable $gate = null): void
{
    fnx_quiet_errors();
    try {
        $config = Config::load();
        $max = is_int($maxBody) ? $maxBody : $maxBody($config);
        $request = Request::fromGlobals((string) $config->get('base_path', '/api'), $max, $config->get('behind_cloudflare') === true, $gate !== null);
        if ($gate !== null) {
            $denied = fnx_gate($config, $request, $gate);
            if ($denied !== null) {
                $denied->send();
                return;
            }
            if (!$request->bodyTooBig) {
                [$body, $tooBig] = Request::readBody($request->method, $max);
                $request = $request->withBody($body, $tooBig);
            }
        }
        fnx_dispatch($config, $request, static fn (Request $r): Response => $handler($config, $r))->send();
    } catch (Throwable) {
        Response::error(500, 'server_error')->send();
    }
}

/** Any method other than the one the contract names is answered as a missing page. */
function fnx_only(Request $request, string $method): ?Response
{
    return $request->method === $method ? null : Response::error(404, 'not_found');
}

/** The decoded JSON object, or null when the text is not a JSON object (an array or a number is not). */
function fnx_json_object(string $text): ?stdClass
{
    $value = json_decode($text, false, 64);
    return $value instanceof stdClass ? $value : null;
}

/** Closes the connection with the answer sent where the server allows it (PHP-FPM, LiteSpeed); false where it does not. */
function fnx_finish_request(): bool
{
    if (function_exists('fastcgi_finish_request')) {
        return fastcgi_finish_request();
    }
    if (function_exists('litespeed_finish_request')) {
        litespeed_finish_request();
        return true;
    }
    return false;
}

/**
 * Runs the job once the response is sent; where PHP cannot close the connection first, the caller waits for it.
 * A failure in the job is dropped: the response is already gone.
 */
function fnx_after_response(callable $job, int $seconds = 90): void
{
    // Apache's mod_deflate holds a compressed answer until the script ends, which would put the job before the answer.
    if (!function_exists('fastcgi_finish_request') && !function_exists('litespeed_finish_request') && function_exists('apache_setenv')) {
        apache_setenv('no-gzip', '1');
    }
    register_shutdown_function(static function () use ($job, $seconds): void {
        ignore_user_abort(true);
        set_time_limit($seconds);
        if (!fnx_finish_request()) {
            while (ob_get_level() > 0) {
                ob_end_flush();
            }
            flush();
        }
        try {
            $job();
        } catch (Throwable) {
        }
    });
}
