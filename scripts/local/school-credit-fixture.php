<?php
declare(strict_types=1);
/** Disposable adapter. Cannot be loaded by the actual application. The test runner alone injects it. */
if (PHP_SAPI!=='cli-server' || getenv('APP_ENV')!=='local' || getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1'
    || getenv('DB_NAME')!=='academixy_local_learning' || getenv('MAIL_TRANSPORT')!=='disabled'
    || getenv('MESSAGING_MODULE_ENABLED')!=='false' || ($_SERVER['REMOTE_ADDR']??'')!=='127.0.0.1') exit(1);

/** No destination or message content is accepted. Fail the first attempt once per channel. */
final class FictionalSchoolDelivery
{
    public static function attempt(SchoolOperations $ops,array $input): array
    {
        $plan=(new SchoolCommunications($ops))->deliveryPlan($input);
        $db=new PDO('sqlite:'.dirname(__DIR__,3).'/fictional-portal.sqlite');
        $db->exec('CREATE TABLE IF NOT EXISTS attempts (id TEXT PRIMARY KEY,channel TEXT,done INTEGER)');
        $check=$db->prepare('SELECT done FROM attempts WHERE id=?');
        $save=$db->prepare('INSERT OR REPLACE INTO attempts (id,channel,done) VALUES (?,?,?)');
        $report=['delivered'=>0,'failed'=>0,'replayed'=>0,'external_sent'=>false];
        foreach ($plan['items'] as $index=>$key) {
            $check->execute([$key]);
            $old=$check->fetchColumn();
            if ($old===1) { $report['replayed']++; continue; }
            $done=$old!==false || $index>0;
            $save->execute([$key,$plan['channel'],(int)$done]);
            $report[$done?'delivered':'failed']++;
        }
        return $report;
    }
}

final class FictionalCreditPortal implements SchoolHostedCreditGateway, SchoolDeliveryEstimates, SchoolCreditHistory
{
    public function estimate(array $measurement):?array
    {
        if ($measurement['school']!=='school_cdb8e45382e08'
            || array_diff(array_keys($measurement),['source_id','school','channel','included','key','characters','simple_text'])) {
            throw new LogicException('Unexpected provider fields.');
        }
        if ($measurement['channel']==='sms' && (!$measurement['simple_text'] || $measurement['characters']>100)) return null;
        $tenths=($measurement['channel']==='sms'?10:2)*$measurement['included'];
        return $measurement+['rehearsal'=>true,'tenths'=>$tenths,'version'=>'fixture-v1','expires'=>time()+3600];
    }

    public function hostedCheckoutBase(): string
    {
        return getenv('ACADEMIXY_FAKE_CHECKOUT').'/rehearsal/';
    }
    private PDO $db;
    public function __construct()
    {
        $this->db=new PDO('sqlite:'.dirname(__DIR__,3).'/fictional-portal.sqlite');
        $this->db->exec('CREATE TABLE IF NOT EXISTS institutions (school TEXT PRIMARY KEY,consent INTEGER,units INTEGER,version INTEGER);
            CREATE TABLE IF NOT EXISTS orders (request_key TEXT PRIMARY KEY,body TEXT,state TEXT,receipt TEXT);');
    }
    private function query(string $sql,array $args=[]): array
    {
        $stmt=$this->db->prepare($sql);$stmt->execute($args);
        return $stmt->fetch(PDO::FETCH_ASSOC) ?: [];
    }
    public function wallet(array $buyer): array
    {
        if (!preg_match('/^[1-9][0-9]*$/D',$buyer['source_id']) || $buyer['school']!=='school_cdb8e45382e08' || $buyer['issuer']!=='https://auth.fixture.test') throw new DomainException('Unknown fixture school.',403);
        $w=$this->query('SELECT * FROM institutions WHERE school=?',[$buyer['school']]);
        return $buyer+['bound'=>(bool)($w['consent']??false),'version'=>$w['version']??1,'label'=>'Fictional school payer',
            'payer'=>'fixture_payer_1','policy'=>'fixture-consent-v1','buyer_allowed'=>true,'rehearsal'=>true,
            'currency'=>'ZAR','tariff_kind'=>'shared_school_credits','minimum'=>30,'maximum'=>500,'available_tenths'=>$w['units']??0,'sms_per_credit'=>1,'email_per_credit'=>5];
    }
    private function binding(array $buyer): string
    {
        $w=$this->wallet($buyer);
        return hash('sha256',json_encode([$w['source_id'],$w['school'],$w['payer'],$w['version'],$w['policy']],JSON_THROW_ON_ERROR));
    }
    public function accept(array $buyer,string $review): void
    {
        if (!$buyer['owner'] || $review!==$this->binding($buyer)) throw new DomainException('Unknown payer.',403);
        $this->query('INSERT OR IGNORE INTO institutions VALUES (?,1,0,2)',[$buyer['school']]);
    }
    public function quote(array $buyer,string $key,string $purpose,int $quantity): array
    {
        if (!$this->wallet($buyer)['bound']) throw new DomainException('Consent required.',403);
        $body=$buyer+['checkout_session'=>bin2hex(random_bytes(24)),'binding'=>$this->binding($buyer),'key'=>$key,'purpose'=>$purpose,'quantity'=>$quantity,
            'currency'=>'ZAR','pricing_version'=>'rehearsal-only-1','quote'=>'demo-'.$key,'expires'=>time()+900,
            'cents'=>$quantity*($quantity<=100?35:33)];
        $this->query("INSERT OR IGNORE INTO orders VALUES (?,?,'quoted',NULL)",[$key,json_encode($body,JSON_THROW_ON_ERROR)]);
        return $this->status($buyer,$key);
    }
    public function checkout(array $buyer,string $key,string $quote): array
    {
        $record=$this->status($buyer,$key);
        if ($record['quote']!==$quote || $record['expires']<=time()) throw new DomainException('Quote changed.',409);
        $this->query("UPDATE orders SET state='checkout' WHERE request_key=? AND state='quoted'",[$key]);
        return $this->status($buyer,$key);
    }
    public function status(array $buyer,string $key): array
    {
        $order=$this->query('SELECT * FROM orders WHERE request_key=?',[$key]);
        if (!$order) throw new DomainException('No order.',404);
        $record=json_decode($order['body'],true,8,JSON_THROW_ON_ERROR);
        foreach ($buyer as $field=>$value) if ($record[$field]!==$value) throw new DomainException('Buyer changed.',403);
        return $record+['state'=>$order['state'],'verified'=>$order['state']==='paid','receipt'=>$order['receipt']];
    }
    public function inspectOrder(array $owner,string $key):array
    {
        if (!$owner['owner'] || !$this->wallet($owner)['bound']) throw new DomainException('Only the current school owner can check this purchase.',403);
        $result=$this->query('SELECT * FROM orders WHERE request_key=?',[$key]);
        if (!$result) throw new DomainException('No order.',404);
        $body=json_decode($result['body'],true,8,JSON_THROW_ON_ERROR);
        if ($body['school']!==$owner['school'] || $body['source_id']!==$owner['source_id']) throw new DomainException('Different school.',403);
        unset($body['checkout_session']);
        return $owner+['original_identity'=>hash('sha256',$body['issuer'].'|'.$body['subject']),
            'original_authority'=>$body['authority'],'read_only'=>true,'state'=>$result['state'],
            'verified'=>$result['state']==='paid','receipt'=>$result['receipt']]+$body;
    }
    public function cancel(array $buyer,string $key): array
    {
        $this->status($buyer,$key);
        $this->query("UPDATE orders SET state='cancelled' WHERE request_key=? AND state IN ('quoted','checkout')",[$key]);
        return $this->status($buyer,$key);
    }
}
