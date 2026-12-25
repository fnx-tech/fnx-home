<?php
declare(strict_types=1);

/**
 * Cloudflare's published proxy ranges, from https://www.cloudflare.com/ips/ (the IPv4 and IPv6 lists).
 * Only a call whose REMOTE_ADDR lies in one of them may name the visitor in `CF-Connecting-IP`.
 *
 * @return string[]
 */
function fnx_cloudflare_ranges(): array
{
    return [
        '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18',
        '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
        '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
        '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32',
    ];
}

/** True when the address lies in one of the CIDR ranges; an IPv4 address never matches an IPv6 range. @param string[] $ranges */
function fnx_ip_in_ranges(string $ip, array $ranges): bool
{
    $packed = @inet_pton($ip);
    if ($packed === false) {
        return false;
    }
    foreach ($ranges as $range) {
        [$base, $bits] = array_pad(explode('/', $range, 2), 2, '');
        $basePacked = @inet_pton($base);
        if ($basePacked === false || strlen($basePacked) !== strlen($packed) || !ctype_digit($bits)) {
            continue;
        }
        $bits = (int) $bits;
        $whole = intdiv($bits, 8);
        if ($bits > strlen($packed) * 8 || substr($packed, 0, $whole) !== substr($basePacked, 0, $whole)) {
            continue;
        }
        $rest = $bits % 8;
        if ($rest === 0) {
            return true;
        }
        $mask = (0xFF << (8 - $rest)) & 0xFF;
        if ((ord($packed[$whole]) & $mask) === (ord($basePacked[$whole]) & $mask)) {
            return true;
        }
    }
    return false;
}
