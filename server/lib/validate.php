<?php
declare(strict_types=1);

function fnx_valid_day(mixed $value): bool
{
    if (!is_string($value) || preg_match('~^(\d{4})-(\d{2})-(\d{2})$~', $value, $m) !== 1) {
        return false;
    }
    return checkdate((int) $m[2], (int) $m[3], (int) $m[1]);
}
