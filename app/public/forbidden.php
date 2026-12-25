<?php
// Stands in for the host's own 403 page, which prints the file's path on the host (.htaccess sends that page's request here).
http_response_code(403);
header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');
echo '403 Forbidden';
