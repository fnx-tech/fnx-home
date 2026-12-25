<?php
declare(strict_types=1);

/**
 * Loads the free DB-IP Lite CSV files into MySQL (run by the owner, monthly if wanted):
 *   php visitor/import.php city dbip-city-lite-YYYY-MM.csv
 *   php visitor/import.php asn  dbip-asn-lite-YYYY-MM.csv
 * city columns: ip_start, ip_end, continent, country, stateprov, city, ...   asn columns: ip_start, ip_end, asn, organization
 * The old rows are replaced in one transaction.
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../lib/app.php';
require_once __DIR__ . '/lib.php';

[, $kind, $file] = $argv + [null, null, null];
if (!in_array($kind, ['city', 'asn'], true) || !is_string($file) || !is_file($file)) {
    fwrite(STDERR, "usage: php visitor/import.php city|asn <file.csv>\n");
    exit(2);
}

$pdo = Config::load()->pdo();
$table = $kind === 'city' ? 'dbip_city' : 'dbip_asn';
$sql = $kind === 'city'
    ? 'INSERT INTO dbip_city (ip_start, ip_end, country, city) VALUES (?, ?, ?, ?)'
    : 'INSERT INTO dbip_asn (ip_start, ip_end, provider) VALUES (?, ?, ?)';

$rows = fnx_in_transaction($pdo, function () use ($pdo, $table, $sql, $file, $kind): int {
    $pdo->exec('DELETE FROM ' . $table);
    $insert = $pdo->prepare($sql);
    $handle = fopen($file, 'rb');
    $rows = 0;
    while (($row = fgetcsv($handle, 0, ',', '"', '')) !== false) {
        $start = isset($row[0]) ? fnx_pack_ip($row[0]) : null;
        $end = isset($row[1]) ? fnx_pack_ip($row[1]) : null;
        if ($start === null || $end === null) {
            continue;
        }
        $insert->bindValue(1, $start, PDO::PARAM_LOB);
        $insert->bindValue(2, $end, PDO::PARAM_LOB);
        if ($kind === 'city') {
            $insert->bindValue(3, substr((string) ($row[3] ?? ''), 0, 2));
            $insert->bindValue(4, mb_substr((string) ($row[5] ?? ''), 0, 128));
        } else {
            $insert->bindValue(3, mb_substr((string) ($row[3] ?? ''), 0, 255));
        }
        $insert->execute();
        $rows++;
    }
    fclose($handle);
    return $rows;
});
echo "$rows rows loaded into $table\n";
