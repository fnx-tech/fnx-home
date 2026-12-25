<?php
// The app's own page with status 404, for an address that does not exist (.htaccess sends it here: the host ignores ErrorDocument).
http_response_code(404);
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store, no-transform');
readfile(__DIR__ . '/index.html');
