<?php
declare(strict_types=1);

final class TransactionalEmail
{
    public static function render(
        string $category,
        string $title,
        array $paragraphs,
        ?string $action = null,
        ?string $url = null,
        ?string $note = null,
    ): string {
        $escape = static fn(string $value): string => htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $content = '';
        foreach ($paragraphs as $paragraph) {
            $content .= '<p style="margin:0 0 16px;color:#34453e;line-height:1.6">' . nl2br($escape($paragraph)) . '</p>';
        }
        if ($action !== null && $url !== null) {
            $safeUrl = $escape($url);
            $content .= '<p style="margin:24px 0"><a href="'.$safeUrl.'" style="display:inline-block;background:#087443;color:#fff;text-decoration:none;font-weight:bold;padding:14px 22px;border-radius:8px">'
                .$escape($action).'</a></p><p style="margin:0 0 16px;color:#4b5f56;font-size:13px;line-height:1.5">'
                .'If the button does not open, use this link:<br><a href="'.$safeUrl.'" style="color:#087443;word-break:break-all">'.$safeUrl.'</a></p>';
        }
        if ($note !== null) {
            $content .= '<p style="margin:22px 0 0;background:#edf7f0;padding:14px;border-radius:8px;color:#214b36;font-size:14px;line-height:1.5">'
                .$escape($note).'</p>';
        }
        return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            .'<title>'.$escape($title).'</title></head><body style="margin:0;background:#edf3ef;font-family:Arial,sans-serif;color:#14281e">'
            .'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#edf3ef"><tr><td align="center" style="padding:24px 12px">'
            .'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border:1px solid #dce8df;border-radius:16px">'
            .'<tr><td style="padding:26px 24px;background:#102c20;color:#fff;border-radius:15px 15px 0 0"><strong style="font-size:22px">Academixy</strong>'
            .'<div style="margin-top:8px;color:#b7e6c7;font-size:13px">'.$escape($category).'</div></td></tr>'
            .'<tr><td style="padding:28px 24px"><h1 style="margin:0 0 18px;font-size:26px;line-height:1.2;color:#14281e">'.$escape($title).'</h1>'.$content.'</td></tr>'
            .'<tr><td style="padding:18px 24px;border-top:1px solid #dce8df;color:#4b5f56;font-size:13px">Sent by Academixy</td></tr>'
            .'</table></td></tr></table></body></html>';
    }
}
