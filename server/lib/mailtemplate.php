<?php
declare(strict_types=1);

/*
 * The mails the server sends, each as subject, plain text and HTML.
 * Mail programs read no CSS variables, strip most <style> and ignore classes in Outlook, so every colour is written out
 * inline from the Fenix brand (fenix_ui brands/fenix.css); the <style> block only adds dark mode where a program reads it.
 * The only address in any mail is https://fnx.tools: no images, fonts or other links, so a blocked-images view is complete.
 */

const FNX_MAIL_SITE = 'https://fnx.tools';

const FNX_MAIL_LIGHT = [
    'page' => '#fcfcfc',
    'card' => '#ffffff',
    'panel' => '#f2f2f2',
    'border' => '#d9d9d9',
    'text' => '#404040',
    'muted' => '#5c5b5b',
    'brand' => '#8b1f0f',
    'accent' => '#f0843d',
];

const FNX_MAIL_DARK = [
    'page' => '#120c0a',
    'card' => '#2c2522',
    'panel' => '#1b1412',
    'border' => '#47403d',
    'text' => '#f5eeeb',
    'muted' => '#c5bfbc',
    'brand' => '#f58c7a',
];

// Outlook for Windows falls back to Times when the first named font is missing, so the <head> pins it to Arial there.
const FNX_MAIL_FONT = "Rubik,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const FNX_MAIL_FONT_AR = "Cairo,Tahoma,'Segoe UI',Arial,sans-serif";

/** @return array{subject:string,text:string,html:string} */
function fnx_mail_backup_code(string $code): array
{
    $en = 'Your fnx.tools backup code';
    $ar = 'رمز النسخ الاحتياطي في fnx.tools';
    $enNote = 'It works for 10 minutes. If you did not ask for it, ignore this message.';
    $arNote = 'صالح لمدة 10 دقائق. إن لم تطلبه فتجاهل هذه الرسالة.';
    $subject = 'fnx.tools backup code / رمز النسخ الاحتياطي في fnx.tools';
    return [
        'subject' => $subject,
        'text' => "$en: $code\n$enNote\n\n$ar: $code\n$arNote\n",
        'html' => fnx_mail_html(
            $subject,
            "$en: $code / $ar: $code",
            fnx_mail_line($en, 'en') . fnx_mail_line($ar, 'ar'),
            fnx_mail_code($code),
            fnx_mail_note($enNote, 'en') . fnx_mail_rule() . fnx_mail_note($arNote, 'ar'),
        ),
    ];
}

/** @return array{subject:string,text:string,html:string} */
function fnx_mail_admin_code(string $code): array
{
    $line = 'Your fnx.tools admin sign-in code';
    $note = 'It works once, for 10 minutes. If you did not ask for it, ignore this message.';
    $subject = 'fnx.tools admin sign-in';
    return [
        'subject' => $subject,
        'text' => "$line: $code\n$note\n",
        'html' => fnx_mail_html($subject, "$line: $code", fnx_mail_line($line, 'en'), fnx_mail_code($code), fnx_mail_note($note, 'en')),
    ];
}

/** @return array{subject:string,text:string,html:string} */
function fnx_mail_check(): array
{
    $subject = 'fnx.tools mail check';
    $note = 'This is a test of the mail the fnx.tools server sends. Nothing to do.';
    return [
        'subject' => $subject,
        'text' => "$note\n",
        'html' => fnx_mail_html($subject, $note, '', fnx_mail_title('Mail check'), fnx_mail_note($note, 'en')),
    ];
}

function fnx_mail_e(string $text): string
{
    return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/**
 * Escaped text with each "fnx.tools" as a plain-looking link to the site.
 * Gmail and Apple Mail turn a bare "fnx.tools" into a blue link of their own; this keeps it in the text's colour.
 */
function fnx_mail_text(string $text, string $colour, string $class): string
{
    $link = '<a href="' . FNX_MAIL_SITE . '" class="' . $class . '" style="color:' . $colour . ';text-decoration:none;">fnx.tools</a>';
    return str_replace('fnx.tools', $link, fnx_mail_e($text));
}

/** Language attributes and font for a block: Arabic runs right to left in its own block. */
function fnx_mail_lang(string $lang): string
{
    return $lang === 'ar'
        ? ' lang="ar" dir="rtl" style="direction:rtl;font-family:' . FNX_MAIL_FONT_AR . ';'
        : ' lang="en" dir="ltr" style="direction:ltr;font-family:' . FNX_MAIL_FONT . ';';
}

/** One line of the label above the code. */
function fnx_mail_line(string $text, string $lang): string
{
    $c = FNX_MAIL_LIGHT;
    $size = $lang === 'ar' ? '15px' : '14px';
    return '<p class="fx-muted"' . fnx_mail_lang($lang) . "margin:0 0 4px;font-size:$size;line-height:1.5;color:{$c['muted']};text-align:center;\">"
        . fnx_mail_text($text, $c['muted'], 'fx-muted') . '</p>';
}

/** The code as one run of digits: tracking spaces it out on screen but a copy holds no space. */
function fnx_mail_code(string $code): string
{
    $c = FNX_MAIL_LIGHT;
    return '<p class="fx-brand" lang="en" dir="ltr" style="margin:12px 0 0;direction:ltr;font-family:' . FNX_MAIL_FONT . ';'
        . "font-size:40px;line-height:1.15;font-weight:700;letter-spacing:0.16em;color:{$c['brand']};text-align:center;"
        . 'font-variant-numeric:tabular-nums;-webkit-user-select:all;user-select:all;">'
        // The trailing tracking would pull the digits off centre; the same amount on the left puts them back.
        . '<span style="padding-left:0.16em;">' . fnx_mail_e($code) . '</span></p>';
}

function fnx_mail_title(string $text): string
{
    $c = FNX_MAIL_LIGHT;
    return '<p class="fx-brand" lang="en" dir="ltr" style="margin:0;font-family:' . FNX_MAIL_FONT . ';'
        . "font-size:24px;line-height:1.3;font-weight:700;color:{$c['brand']};text-align:center;\">" . fnx_mail_e($text) . '</p>';
}

function fnx_mail_note(string $text, string $lang): string
{
    $c = FNX_MAIL_LIGHT;
    $size = $lang === 'ar' ? '16px' : '15px';
    return '<p class="fx-text"' . fnx_mail_lang($lang) . "margin:0;font-size:$size;line-height:1.7;color:{$c['text']};text-align:center;\">"
        . fnx_mail_text($text, $c['text'], 'fx-text') . '</p>';
}

function fnx_mail_rule(): string
{
    $c = FNX_MAIL_LIGHT;
    $gap = '<div style="height:16px;line-height:16px;font-size:0;">&nbsp;</div>';
    return $gap . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
        . '<td class="fx-rule" height="1" style="height:1px;line-height:1px;font-size:0;padding:0;border-top:1px solid ' . $c['border'] . ';">&nbsp;</td>'
        . '</tr></table>' . $gap;
}

/**
 * The whole mail: the name, a panel holding the code (or the title), the notes under it.
 * `$label`, `$panel` and `$notes` are HTML built by the fnx_mail_* parts above; `$subject` and `$preview` are plain text.
 */
function fnx_mail_html(string $subject, string $preview, string $label, string $panel, string $notes): string
{
    $c = FNX_MAIL_LIGHT;
    $d = FNX_MAIL_DARK;
    $font = FNX_MAIL_FONT;
    $site = FNX_MAIL_SITE;
    $title = fnx_mail_e($subject);
    $previewText = fnx_mail_e($preview);
    // Without filler after it, a mail program fills the rest of the inbox preview with the start of the body.
    $previewFill = str_repeat('&#8199;&#847; ', 40);
    $space = $label === '' ? '' : '<div style="height:4px;line-height:4px;font-size:0;">&nbsp;</div>';
    return <<<HTML
<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>$title</title>
<!--[if mso]><style>body,table,td,p,a,span{font-family:Arial,sans-serif !important;}</style><![endif]-->
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark;}
@media (prefers-color-scheme: dark){
.fx-page{background-color:{$d['page']} !important;}
.fx-card{background-color:{$d['card']} !important;border-color:{$d['border']} !important;}
.fx-panel{background-color:{$d['panel']} !important;}
.fx-rule{border-color:{$d['border']} !important;}
.fx-text{color:{$d['text']} !important;}
.fx-muted{color:{$d['muted']} !important;}
.fx-brand{color:{$d['brand']} !important;}
}
</style>
</head>
<body class="fx-page" style="margin:0;padding:0;width:100%;background-color:{$c['page']};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:{$c['page']};">$previewText $previewFill</div>
<table role="presentation" class="fx-page" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{$c['page']}" style="background-color:{$c['page']};">
<tr><td align="center" style="padding:24px 12px;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="fx-card" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{$c['card']}" style="width:100%;max-width:600px;background-color:{$c['card']};border:1px solid {$c['border']};border-radius:8px;">
<tr><td style="padding:28px 24px 32px;font-family:$font;">
<p style="margin:0;text-align:center;font-family:$font;font-size:18px;line-height:1.3;font-weight:700;"><a href="$site" class="fx-brand" style="color:{$c['brand']};text-decoration:none;">fnx.tools</a></p>
<table role="presentation" width="48" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:12px auto 24px;"><tr><td height="2" bgcolor="{$c['accent']}" style="height:2px;line-height:2px;font-size:0;background-color:{$c['accent']};">&nbsp;</td></tr></table>
<table role="presentation" class="fx-panel" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{$c['panel']}" style="background-color:{$c['panel']};border-radius:8px;">
<tr><td style="padding:20px 16px 24px;">
$label$space$panel
</td></tr>
</table>
<div style="height:24px;line-height:24px;font-size:0;">&nbsp;</div>
$notes
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>

HTML;
}
