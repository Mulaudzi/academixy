<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli' || getenv('APP_ENV') !== 'local'
    || getenv('ACADEMIXY_CHECKPOINT') !== 'isolated-synthetic-v1'
    || getenv('DB_HOST') !== '127.0.0.1'
    || !preg_match('/\Aacademixy_local_demo[a-f0-9]{12}\z/', getenv('DB_NAME') ?: '')) {
    throw new RuntimeException('Disposable school delivery fixture required');
}

$db = new PDO('mysql:host=127.0.0.1;port='.getenv('DB_PORT').';dbname='.getenv('DB_NAME').';charset=utf8mb4',
    getenv('DB_USERNAME'), getenv('DB_PASSWORD'), [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
require dirname(__DIR__, 2) . '/api/services/CampaignDeliveryWorker.php';

final class FixtureSchoolTransport implements CommunicationTransport
{
    public array $calls = [];

    public function sendSms(string $phone, string $message): array
    {
        $this->calls[] = ['sms', $phone, $message];
        return ['accepted'=>true, 'provider'=>'fixture', 'reference'=>'sms-fixture', 'error'=>null];
    }

    public function sendEmail(string $email, string $name, string $subject, string $html): array
    {
        $this->calls[] = ['email', $email, $html];
        return ['accepted'=>false, 'provider'=>'fixture', 'reference'=>null, 'error'=>'Synthetic rejection'];
    }
}

$school = $db->query("SELECT id FROM schools WHERE code='QA-SCHOOL'")->fetchColumn();
$actor = $db->query("SELECT id FROM users WHERE email='admin@academy.test' AND school_id=".(int)$school)->fetchColumn();
if (!$actor) throw new RuntimeException('Seeded school not found');

foreach ([
    'MESSAGING_MODULE_ENABLED=1', 'TWILIO_ACCOUNT_SID=fixture', 'TWILIO_AUTH_TOKEN=fixture',
    'TWILIO_PHONE_NUMBER=fixture', 'SMTP_HOST=fixture', 'SMTP_USERNAME=fixture', 'SMTP_PASSWORD=fixture',
    'SMTP_FROM_EMAIL=fixture@academy.test',
] as $setting) putenv($setting);

$contacts = [];
foreach ([0, 1] as $optedOut) {
    $db->prepare("INSERT INTO contacts(school_id,first_name,last_name,email,phone,is_opted_out,created_by)
        VALUES(?,'QA','Learner','student@academy.test','0000000000',?,?)")->execute([$school, $optedOut, $actor]);
    $contacts[] = $db->lastInsertId();
}
foreach (['sms', 'email'] as $channel) {
    $db->prepare("INSERT INTO campaigns(school_id,campaign_type,name,subject,message,status,created_by)
        VALUES(?,?,'QA fixture campaign','Fixture notice','Hello {name}','sending',?)")->execute([$school, $channel, $actor]);
    $campaign = $db->lastInsertId();
    foreach ($contacts as $contact) {
        $db->prepare("INSERT INTO campaign_recipients(campaign_id,contact_id,phone_number,email_address)
            VALUES(?,?,'0000000000','student@academy.test')")->execute([$campaign, $contact]);
    }
}

$transport = new FixtureSchoolTransport();
$worker = new CampaignDeliveryWorker($db, $transport);
$first = $worker->run();
$second = $worker->run();
$checks = [
    'all_four_recipient_rows_completed' => $first['processed_recipients'] === 4,
    'opt_outs_uncontacted_and_no_replays' => count($transport->calls) === 2 && $second['processed_recipients'] === 0,
    'placeholders_rendered' => array_reduce($transport->calls, fn($ok, $call) => $ok && str_contains($call[2], 'QA Learner'), true),
    'sms_acceptance_logged' => (int)$db->query("SELECT COUNT(*) FROM sms_logs WHERE provider='fixture' AND status='sent'")->fetchColumn() === 1,
    'email_rejection_logged' => (int)$db->query("SELECT COUNT(*) FROM email_logs WHERE provider='fixture' AND status='failed'")->fetchColumn() === 1,
];
echo json_encode($checks, JSON_THROW_ON_ERROR), PHP_EOL;
exit(in_array(false, $checks, true) ? 1 : 0);
