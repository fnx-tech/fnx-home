<?php
declare(strict_types=1);

/** Before uploading: `php announcements/validate.php announcements.json` lists every problem, or says OK. */
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../lib/response.php';
require_once __DIR__ . '/lib.php';

$file = $argv[1] ?? '';
if (!is_file($file)) {
    fwrite(STDERR, "usage: php announcements/validate.php <file.json>\n");
    exit(2);
}
$doc = json_decode((string) file_get_contents($file), true);
if ($doc === null) {
    fwrite(STDERR, 'not valid JSON: ' . json_last_error_msg() . "\n");
    exit(1);
}
$result = fnx_announcements_validate($doc);
foreach ($result['errors'] as $error) {
    fwrite(STDERR, "- $error\n");
}
echo $result['errors'] === [] ? 'OK: ' . count($result['items']) . " item(s)\n" : '';
exit($result['errors'] === [] ? 0 : 1);
