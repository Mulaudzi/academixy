<?php
// Isolated multipart harness for the same upload helper and size limit used by School Inbox.
require __DIR__.'/../../api/services/LearningPdf.php';
header('Content-Type: application/json');
try {
    $bytes = LearningPdf::upload('document', 2);
    echo json_encode(['fileinfo' => class_exists('finfo'), 'sha256' => $bytes === null ? null : hash('sha256', $bytes)]);
} catch (DomainException $error) {
    http_response_code(422);
    echo json_encode(['fileinfo' => class_exists('finfo'), 'error' => $error->getMessage()]);
}
