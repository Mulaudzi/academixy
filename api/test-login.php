<?php
require_once 'config/db.php';
require_once 'controllers/AuthController.php';

$auth = new AuthController();

$data = [
    'email' => 'developer@academixy.com',
    'password' => 'password'
];

$response = $auth->login($data);
echo json_encode($response);
?>
