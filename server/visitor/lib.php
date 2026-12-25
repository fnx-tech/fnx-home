<?php
declare(strict_types=1);

/** S3: what the internet sees of the caller. Nothing here is kept, logged or sent on. */

const FNX_VISITOR_CREDIT = 'IP geolocation by DB-IP (db-ip.com), licensed CC-BY-4.0';

/** The request headers shown back to the visitor: a fixed list, never cookies or tokens. */
const FNX_VISITOR_HEADERS = ['User-Agent', 'Accept', 'Accept-Language', 'Accept-Encoding', 'DNT', 'Sec-GPC', 'Sec-CH-UA', 'Sec-CH-UA-Mobile', 'Sec-CH-UA-Platform'];

/** 16 bytes for any address; IPv4 is stored as ::ffff:a.b.c.d so one table holds both. */
function fnx_pack_ip(string $ip): ?string
{
    $packed = @inet_pton($ip);
    if ($packed === false) {
        return null;
    }
    return strlen($packed) === 4 ? str_repeat("\0", 10) . "\xff\xff" . $packed : $packed;
}

interface GeoLookup
{
    /** @return array{country?:string,city?:string,provider?:string} only what is known */
    public function lookup(string $packedIp): array;
}

/** DB-IP Lite in two MySQL tables (`schema.sql`, filled by `import.php`). */
final class PdoGeoLookup implements GeoLookup
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function lookup(string $packedIp): array
    {
        $found = [];
        $city = $this->row('SELECT country, city, ip_end FROM dbip_city WHERE ip_start <= :ip ORDER BY ip_start DESC LIMIT 1', $packedIp);
        if ($city !== null) {
            if (preg_match('~^[A-Z]{2}$~', (string) $city['country']) === 1) {
                $found['country'] = (string) $city['country'];
            }
            if ((string) $city['city'] !== '') {
                $found['city'] = (string) $city['city'];
            }
        }
        $asn = $this->row('SELECT provider, ip_end FROM dbip_asn WHERE ip_start <= :ip ORDER BY ip_start DESC LIMIT 1', $packedIp);
        if ($asn !== null && (string) $asn['provider'] !== '') {
            $found['provider'] = (string) $asn['provider'];
        }
        return $found;
    }

    /** @return array<string,mixed>|null the row whose range holds the address */
    private function row(string $sql, string $packedIp): ?array
    {
        $statement = $this->pdo->prepare($sql);
        $statement->bindValue(':ip', $packedIp, PDO::PARAM_LOB);
        $statement->execute();
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return is_array($row) && strcmp((string) $row['ip_end'], $packedIp) >= 0 ? $row : null;
    }
}

/**
 * The answer of `GET /visitor`. The place and provider are left out when there is no database or the lookup fails:
 * the address and the headers still go back.
 */
function fnx_visitor_answer(Request $request, ?GeoLookup $geo): Response
{
    $ip = $request->ip();
    if ($ip === null) {
        return Response::error(400, 'bad_request');
    }
    $packed = fnx_pack_ip($ip);
    $place = [];
    if ($geo !== null && $packed !== null) {
        try {
            $place = $geo->lookup($packed);
        } catch (Throwable) {
            // A broken database must not hide the address, which is the main answer.
            $place = [];
        }
    }

    $headers = [];
    foreach (FNX_VISITOR_HEADERS as $name) {
        $value = $request->header($name);
        if ($value !== null && $value !== '') {
            $headers[] = ['name' => $name, 'value' => mb_substr($value, 0, 300)];
        }
    }

    $data = ['ip' => $ip, 'ipVersion' => str_contains($ip, ':') ? 6 : 4];
    foreach (['country', 'city', 'provider'] as $key) {
        if (isset($place[$key])) {
            $data[$key] = $place[$key];
        }
    }
    $data['headers'] = $headers;
    $data['credit'] = FNX_VISITOR_CREDIT;
    return Response::json($data, 200, Response::cache(0));
}
