<?php
declare(strict_types=1);

require_once __DIR__.'/UploadPathService.php';

final class LearningPdf {
    public static function upload(string $field, int $maxMegabytes = 5): ?string {
        $file = $_FILES[$field] ?? null;
        if ($file === null || ($file['error'] ?? null) === UPLOAD_ERR_NO_FILE) return null;
        if (($file['error'] ?? null) !== UPLOAD_ERR_OK || !is_int($file['size'] ?? null)
            || $file['size'] < 1 || $file['size'] > $maxMegabytes*1024*1024 || !is_string($file['tmp_name'] ?? null)
            || !is_uploaded_file($file['tmp_name']) || UploadPathService::detectUploadedMime($file['tmp_name']) !== 'application/pdf') {
            throw new DomainException("Upload a PDF of up to $maxMegabytes MB",422);
        }
        $bytes = file_get_contents($file['tmp_name']);
        if (!is_string($bytes) || strlen($bytes) !== $file['size']) throw new DomainException('Document could not be read',422);
        return $bytes;
    }

    /** @return array{string,string,string} Actual bytes, display name and duplicate key. */
    public static function document(string $field='file'): array
    {
        $bytes=self::upload($field,2);
        $name=$_FILES[$field]['name'] ?? '';
        if (!$bytes || !is_string($name) || !preg_match('/\.pdf$/iD',$name)
            || !preg_match('/\A%PDF-[12]\.\d[\r\n]/',$bytes) || !preg_match('/%%EOF\s*\z/',substr($bytes,-1024))) {
            throw new DomainException('Choose a complete PDF up to 2 MB.',422);
        }
        $digest=hash('sha256',$bytes);
        $label=mb_substr(preg_replace('/[^\pL\pN ._-]/u','_',substr($name,0,-4)) ?? 'document',0,120).'.pdf';
        return [$bytes,$label,$digest];
    }

    public static function download(string $bytes, string $name): never {
        header('Cache-Control: no-store');
        header('Content-Type: application/pdf');
        header('X-Content-Type-Options: nosniff');
        header("Content-Disposition: attachment; filename=document.pdf; filename*=UTF-8''".rawurlencode($name));
        header('Content-Length: '.strlen($bytes));
        echo $bytes;
        exit;
    }
}
