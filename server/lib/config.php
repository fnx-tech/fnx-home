<?php
declare(strict_types=1);

/** The settings, read from a file that is never served (`config.sample.php` shows the keys). */
final class Config
{
    private ?PDO $connection = null;

    /** @param array<string,mixed> $values */
    public function __construct(private array $values)
    {
    }

    /** The file: the `FNX_CONFIG` variable, else `fnx-config.php` beside the web root folder, else `config.php` in this folder's parent.
     * A missing, short (under 32 characters) or sample `secret` (one starting with "CHANGE") is refused. */
    public static function load(?string $path = null): self
    {
        $path ??= self::path();
        if (!is_file($path)) {
            throw new RuntimeException('config_missing');
        }
        $values = require $path;
        if (!is_array($values)) {
            throw new RuntimeException('config_invalid');
        }
        $secret = $values['secret'] ?? null;
        if (!is_string($secret) || strlen($secret) < 32 || str_starts_with($secret, 'CHANGE')) {
            throw new RuntimeException('secret_missing');
        }
        return new self($values);
    }

    public static function path(?string $root = null): string
    {
        $root ??= dirname(__DIR__);
        $named = getenv('FNX_CONFIG');
        if (is_string($named) && $named !== '') {
            return $named;
        }
        $outside = dirname($root, 2) . '/fnx-config.php';
        // `@`: a host may forbid PHP to look above the web root, which only means the file is not there for us
        return @is_file($outside) ? $outside : $root . '/config.php';
    }

    /** A value by dotted name, such as `backup.quota_bytes`. */
    public function get(string $name, mixed $default = null): mixed
    {
        $value = $this->values;
        foreach (explode('.', $name) as $part) {
            if (!is_array($value) || !array_key_exists($part, $value)) {
                return $default;
            }
            $value = $value[$part];
        }
        return $value;
    }

    public function dataDir(): string
    {
        $dir = $this->get('data_dir');
        if (!is_string($dir) || $dir === '') {
            throw new RuntimeException('data_dir_missing');
        }
        return rtrim($dir, '/\\');
    }

    /** The one database connection of this instance, opened on first use; a lock or transaction taken through it stays on it. */
    public function pdo(): PDO
    {
        return $this->connection ??= new PDO(
            (string) $this->get('db.dsn'),
            (string) $this->get('db.user', ''),
            (string) $this->get('db.pass', ''),
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false],
        );
    }
}
