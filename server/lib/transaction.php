<?php
declare(strict_types=1);

/**
 * Runs `$work` in one transaction and returns its result. Anything thrown rolls the transaction back before it is
 * thrown again, so the connection is usable afterwards.
 *
 * @template T
 * @param callable():T $work
 * @return T
 */
function fnx_in_transaction(PDO $pdo, callable $work): mixed
{
    $pdo->beginTransaction();
    try {
        $result = $work();
        $pdo->commit();
        return $result;
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }
}
