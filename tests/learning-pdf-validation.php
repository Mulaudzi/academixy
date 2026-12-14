<?php
// Run with both `php tests/learning-pdf-validation.php` and `php -n tests/learning-pdf-validation.php`.
require __DIR__.'/../api/services/LearningPdf.php';
$validate = new ReflectionMethod(LearningPdf::class, 'isPdf');
$validate->setAccessible(true);
$pdf = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n";
$offset = strlen($pdf);
$pdf .= "xref\n0 2\n0000000000 65535 f \n0000000009 00000 n \ntrailer\n<< /Root 1 0 R /Size 2 >>\nstartxref\n$offset\n%%EOF\n";
if (!$validate->invoke(null, $pdf)) throw new RuntimeException('Valid PDF was rejected');
foreach (['not a PDF', "%PDF-1.4\nnot a PDF", str_replace("startxref\n$offset", "startxref\n999999", $pdf)] as $invalid) {
    // The fallback performs structural checks; fileinfo itself only checks the MIME signature.
    if (!class_exists('finfo') && $validate->invoke(null, $invalid)) throw new RuntimeException('Invalid PDF was accepted');
}
echo "Learning PDF validation checks passed.\n";
