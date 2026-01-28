<?php
/**
 * Router for PHP Development Server
 * Handles static files and routes everything else to index.php
 */

$requested_file = $_SERVER["SCRIPT_FILENAME"];

// Check if file is actually requested
if (file_exists($requested_file) && is_file($requested_file)) {
    // Return the file as-is
    return false;
}

// Everything else routes to index.php
require_once 'index.php';
