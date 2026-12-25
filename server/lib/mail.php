<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

/**
 * The plain text always goes; the HTML, when given, goes beside it.
 */
interface Mailer
{
    public function send(string $to, string $subject, string $text, ?string $html = null): bool;
}

final class PhpMailer implements Mailer
{
    /** @var callable(string,string,string,string):bool */
    private $mail;

    /** @param (callable(string,string,string,string):bool)|null $mail to, subject, body and headers to PHP's `mail()` (tests replace it) */
    public function __construct(private readonly string $from, ?callable $mail = null)
    {
        $this->mail = $mail ?? static fn (string $to, string $subject, string $body, string $headers): bool => mail($to, $subject, $body, $headers);
    }

    public function send(string $to, string $subject, string $text, ?string $html = null): bool
    {
        $subject = mb_encode_mimeheader($subject, 'UTF-8');
        if ($html === null) {
            $headers = "From: {$this->from}\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit";
            return ($this->mail)($to, $subject, $text, $headers);
        }
        $boundary = 'fnx-' . bin2hex(random_bytes(12));
        $headers = "From: {$this->from}\r\nMIME-Version: 1.0\r\nContent-Type: multipart/alternative; boundary=\"$boundary\"";
        // Base64, because an HTML line can pass the 998-character limit of a mail line.
        $part = static fn (string $type, string $content): string => "--$boundary\r\nContent-Type: $type; charset=UTF-8\r\n"
            . "Content-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($content), 76, "\r\n");
        // Plain text first: a mail program shows the last part it can read.
        $body = $part('text/plain', $text) . $part('text/html', $html) . "--$boundary--\r\n";
        return ($this->mail)($to, $subject, $body, $headers);
    }
}

/**
 * Mail through Resend's API (https://resend.com/docs/api-reference/emails/send-email).
 * Nothing is logged and `failedStep()` names only the step, never an address, the key or an answer's text.
 */
final class ResendMailer implements Mailer
{
    private const ADDRESS = 'https://api.resend.com/emails';

    private ?string $failed = null;

    /** @var callable(string,string[],string):int */
    private $post;

    /** @param (callable(string,string[],string):int)|null $post address, headers and body to the answer's status, 0 when there was none (tests replace it) */
    public function __construct(private readonly string $key, private readonly string $from, ?callable $post = null)
    {
        $this->post = $post ?? self::curlPost(...);
    }

    /** The step the last `send` stopped at (`input`, `connect` or `status-<code>`), or null when Resend took the mail. */
    public function failedStep(): ?string
    {
        return $this->failed;
    }

    public function send(string $to, string $subject, string $text, ?string $html = null): bool
    {
        foreach ([$to, $this->from] as $address) {
            if (preg_match('~^[^\s<>@,]+@[^\s<>@,]+\z~', $address) !== 1) {
                return $this->stop('input');
            }
        }
        if (preg_match('~[\r\n\0]~', $subject . $this->key) === 1) {
            return $this->stop('input');
        }
        $mail = ['from' => 'fnx.tools <' . $this->from . '>', 'to' => [$to], 'subject' => $subject, 'text' => $text];
        if ($html !== null) {
            $mail['html'] = $html;
        }
        $body = json_encode($mail, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $status = ($this->post)(self::ADDRESS, ['Authorization: Bearer ' . $this->key, 'Content-Type: application/json'], $body);
        if ($status === 0) {
            return $this->stop('connect');
        }
        if ($status < 200 || $status > 299) {
            return $this->stop('status-' . $status);
        }
        $this->failed = null;
        return true;
    }

    private function stop(string $step): bool
    {
        $this->failed = $step;
        return false;
    }

    /** @param string[] $headers */
    private static function curlPost(string $url, array $headers, string $body): int
    {
        $curl = curl_init($url);
        if ($curl === false) {
            return 0;
        }
        curl_setopt_array($curl, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $body,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
            CURLOPT_CONNECTTIMEOUT => 5,
            // The page gives a call up after 8 seconds.
            CURLOPT_TIMEOUT => 7,
            CURLOPT_USERAGENT => 'fnx-tools-server/1.0 (+https://fnx.tools)',
        ]);
        $ok = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        curl_close($curl);
        return $ok === false ? 0 : $status;
    }
}

/** The mailer the settings ask for: Resend when `mail.resend_api_key` is set, else PHP's `mail()`. */
function fnx_mailer(Config $config, string $from): Mailer
{
    $key = trim((string) $config->get('mail.resend_api_key', ''));
    return $key === '' ? new PhpMailer($from) : new ResendMailer($key, $from);
}
