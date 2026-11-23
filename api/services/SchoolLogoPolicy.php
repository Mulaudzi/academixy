<?php

final class SchoolLogoPolicy {
    public const MAX_BYTES = 2097152;
    public const MAX_DIMENSION = 2048;
    public const OUTPUT_DIMENSION = 512;

    public static function inspect(array $file): array {
        if (!is_scalar($file['error'] ?? null)) throw new InvalidArgumentException('A school logo is required');
        if (in_array($file['error'],[UPLOAD_ERR_INI_SIZE,UPLOAD_ERR_FORM_SIZE],true) || (int)($file['size'] ?? 0)>self::MAX_BYTES) throw new LengthException('School logo exceeds 2 MB');
        if ($file['error']!==UPLOAD_ERR_OK || !is_string($file['tmp_name'] ?? null) || !is_uploaded_file($file['tmp_name']) || (int)($file['size'] ?? 0)<1) throw new InvalidArgumentException('Invalid school logo upload');
        $types=['image/png'=>['png'],'image/jpeg'=>['jpg','jpeg'],'image/webp'=>['webp']];
        $dimensions=@getimagesize($file['tmp_name']);
        $mime=is_array($dimensions)&&is_string($dimensions['mime']??null)?$dimensions['mime']:null;
        $extension=strtolower(pathinfo((string)($file['name'] ?? ''),PATHINFO_EXTENSION));
        if (!isset($types[$mime]) || !in_array($extension,$types[$mime],true)) throw new DomainException('Upload a PNG, JPEG or WebP school logo');
        if (!$dimensions || $dimensions[0]<1 || $dimensions[1]<1 || $dimensions[0]>self::MAX_DIMENSION || $dimensions[1]>self::MAX_DIMENSION) throw new DomainException('School logo dimensions must be between 1 and 2048 pixels');
        return ['mime'=>$mime,'width'=>(int)$dimensions[0],'height'=>(int)$dimensions[1],'path'=>$file['tmp_name']];
    }
}
