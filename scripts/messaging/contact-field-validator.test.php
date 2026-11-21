<?php

require_once __DIR__ . '/../../api/services/ContactFieldValidator.php';

function expectInvalid(array $row, string $message): void
{
    try {
        ContactFieldValidator::validate($row);
    } catch (InvalidArgumentException $error) {
        if (!str_contains($error->getMessage(), $message)) {
            throw new RuntimeException("Expected {$message}, received {$error->getMessage()}");
        }
        return;
    }
    throw new RuntimeException("Expected invalid contact: {$message}");
}

$valid = ContactFieldValidator::validate([
    'first_name' => '  Nandi ',
    'last_name' => ' Dlamini ',
    'email' => 'NANDI@EXAMPLE.COM ',
    'phone' => '+27 82 555 0101',
    'contact_type' => 'parent',
]);
if ($valid['first_name'] !== 'Nandi' || $valid['email'] !== 'nandi@example.com') {
    throw new RuntimeException('Valid contact normalization failed');
}

$emailOnly = ContactFieldValidator::validate(['first_name' => 'Lebo', 'email' => 'lebo@example.com']);
if ($emailOnly['phone'] !== '') throw new RuntimeException('Email-only contacts must remain valid');

$directoryOnly = ContactFieldValidator::validate(['first_name' => 'Lebo'], [], false);
if ($directoryOnly['email'] !== '' || $directoryOnly['phone'] !== '') throw new RuntimeException('Synchronized directory contacts may omit external delivery channels');

expectInvalid(['first_name' => 'Nandi', 'email' => 'invalid'], 'email');
expectInvalid(['first_name' => 'Nandi', 'phone' => '123'], 'phone');
expectInvalid(['first_name' => "Nan\0di", 'phone' => '+27825550101'], 'control characters');
expectInvalid(['first_name' => 'Nandi', 'phone' => '+27825550101', 'contact_type' => 'superuser'], 'type');
expectInvalid(['first_name' => 'Nandi'], 'either phone or email');

echo "contact field validation: PASS\n";
