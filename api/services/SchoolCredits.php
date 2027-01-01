<?php
declare(strict_types=1);

require_once __DIR__.'/SchoolOperations.php';
require_once __DIR__.'/SchoolCreditGateway.php';
require_once __DIR__.'/SchoolBillingPreparation.php';
require_once __DIR__.'/CentralIdentityService.php';

/** Uses server-generated identity and provider-bound orders. The browser never supplies a payer or receipt. */
final class SchoolCredits
{
    private array $buyer;
    private string $identity;
    private string $authority;
    private string $schoolName;
    private ?SchoolCreditGateway $source;

    public static function canOpen(SchoolOperations $o): bool
    {
        // The constructor checks local authority and identity without contacting the provider.
        try { new self($o); return true; }
        catch (DomainException) { return false; }
    }

    public function __construct(private SchoolOperations $o)
    {
        $o->need('credits.purchase');
        $o->requireWrite();
        if (!$o->ownSession) SchoolOperations::deny();
        $proof=$o->actor['central_login'] ?? null;
        if (!is_array($proof) || ($proof['issuer']??null)!==CentralIdentityService::issuer()
            || !is_string($proof['sub']??null)
            || preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/',$proof['sub'])!==1)
            SchoolOperations::deny('Sign in through IEOSUIA to manage school credit purchases.');
        $record=$o->rows("SELECT s.school_code,s.name,u.identity_subject,u.identity_issuer
            FROM schools s JOIN users u ON u.id=? WHERE s.id=? AND s.status='active' AND u.status='active'
            AND u.email_verified_at IS NOT NULL AND u.session_version=?",[$o->user,$o->school,$o->actor['session_version']])[0] ?? [];
        if (($record['identity_subject']??null)!==$proof['sub'] || ($record['identity_issuer']??null)!==$proof['issuer']
            || !preg_match('/\A[A-Za-z0-9]{13}\z/',(string)($record['school_code']??''))) SchoolOperations::deny('A verified school account is required.');
        $ticket=$o->owner?'school-owner':($o->rules($o->user)['credits.purchase']['ticket']??null);
        if (!$ticket) SchoolOperations::deny();
        $this->schoolName=$record['name'];
        $this->identity=hash('sha256',$proof['issuer'].'|'.$proof['sub']);
        $this->authority=hash('sha256',implode('|',[$this->identity,$o->school,$record['school_code'],AuthMiddleware::schoolGeneration($o->user,$o->school),$o->role,$ticket,$o->member($o->user)['access_level'],$o->actor['session_version']]));
        $this->buyer=['source_id'=>(string)$o->school,'school'=>'school_'.$record['school_code'],'issuer'=>$proof['issuer'],'subject'=>$proof['sub'],
            'authority'=>$this->authority,'owner'=>$o->owner];
        $this->source=SchoolCreditSource::gateway();
    }

    private static function unavailable(): never
    {
        throw new DomainException('School billing could not be verified. Check the previous request before retrying.',503);
    }

    private static function reference(mixed $text): bool
    {
        return is_string($text) && preg_match('/\A[a-zA-Z0-9._-]{1,100}\z/',$text)===1;
    }

    private function validate(array $reply): void
    {
        foreach (['source_id','school','subject','issuer','authority'] as $field) {
            if (($reply[$field]??null)!==$this->buyer[$field]) self::unavailable();
        }
    }

    private function wallet(): array
    {
        if (!$this->source) self::unavailable();
        $wallet=$this->source->wallet($this->buyer);
        $this->validate($wallet);
        if (!self::reference($wallet['payer']??null) || !is_string($wallet['label']??null) || trim($wallet['label'])===''
            || !is_bool($wallet['bound']??null) || !is_bool($wallet['buyer_allowed']??null)
            || !self::reference($wallet['policy']??null) || !is_int($wallet['version']??null) || $wallet['version']<1
            || !is_bool($wallet['rehearsal']??null)) self::unavailable();
        if ($wallet['bound']) {
            // Display a shared balance only if the provider explicitly prices both channels on it.
            if (($wallet['tariff_kind']??null)!=='shared_school_credits' || ($wallet['currency']??null)!=='ZAR') self::unavailable();
            foreach (['available_tenths','minimum','maximum','sms_per_credit','email_per_credit'] as $field)
                if (!is_int($wallet[$field]??null) || $wallet[$field]<($field==='available_tenths'?0:1)) self::unavailable();
            if ($wallet['maximum']<$wallet['minimum']) self::unavailable();
        }
        $wallet['binding']=hash('sha256',json_encode([$wallet['source_id'],$wallet['school'],$wallet['payer'],$wallet['version'],$wallet['policy']],JSON_THROW_ON_ERROR));
        return $wallet;
    }

    private function lastPreparation(): ?array
    {
        $o=$this->o;
        return $o->rows("SELECT request_id AS target,created_at FROM school_billing_setup
            WHERE school_id=? AND buyer=? AND identity_ref=?",[$o->school,$o->user,$this->identity])[0]??null;
    }

    public function page(array $input=[]): array
    {
        $o=$this->o;
        $number=$input['page']??'1';
        $filter=$input['history']??'all';
        if (!is_string($number) || !preg_match('/^[1-9][0-9]{0,6}$/D',$number) || !in_array($filter,['all','checkout','paid'],true)) {
            throw new DomainException('Choose an existing payment history filter and a positive page.',422);
        }
        // A later status check must not bury an older outstanding payment.
        $where='school_id=? AND (buyer=? OR ?=1)';
        $args=[$o->school,$o->user,(int)$o->owner];
        if ($filter!=='all') {
            $where.=' AND state=?';
            $args[]=$filter;
        }
        $size=20;
        $offset=((int)$number-1)*$size;
        $list=$o->rows('SELECT request_key,buyer,purpose,quantity,state,quoted_cents,pricing_version,receipt_ref,quote_expires,created_at,updated_at,authority_ref
            FROM school_credit_requests WHERE '.$where.' ORDER BY created_at DESC,request_key DESC LIMIT '.($size+1).' OFFSET '.$offset,$args);
        $more=count($list)>$size;
        if ($more) array_pop($list);
        foreach ($list as &$row) {
            $row['mine']=(int)$row['buyer']===$o->user;
            $row['current']=$row['mine'] && hash_equals($this->authority,$row['authority_ref']);
            $row['can_check']=$o->owner && $this->source instanceof SchoolCreditHistory
                && $row['state']==='checkout';
            unset($row['authority_ref'],$row['buyer']);
        }
        unset($row);
        $result=['owner'=>$o->owner,'school'=>$this->schoolName,'orders'=>$list,'page'=>(int)$number,'history'=>$filter,'has_more'=>$more,'can_prepare'=>$o->owner && !$this->source && SchoolBillingPreparation::connected(),'available'=>false,'external_delivery'=>false,
            'reason'=>'SMS Portal has not activated school billing. You can record a purchase request here. No payment will be taken.'];
        if ($result['can_prepare']) {
            $last=$this->lastPreparation();
            if ($last) {
                $result['last_prepared']=$last['created_at'];
                try {
                    $confirmed=SchoolBillingPreparation::status($this->buyer,$last['target']);
                    $result['setup_state']=$confirmed['state'];
                    $result['setup_expires']=$confirmed['expires'];
                } catch (Throwable) {
                    // No automatic reissue if the provider cannot confirm the previous decision.
                    $result['setup_state']='unavailable';
                }
            }
        }
        if (!$this->source) return $result;
        try {
            $w=$this->wallet();
            $eligible=$w['bound'] && $w['buyer_allowed'];
            if (!$o->owner && !$eligible) {
                $result['reason']='The school owner and SMS Portal must both authorise this buyer.';
                return $result;
            }
            $result['available']=true;
            $result['reason']='';
            $result['billing']=['payer'=>$w['label'],'bound'=>$w['bound'],'policy'=>$w['policy'],'can_buy'=>$eligible,
                'review'=>$o->owner && !$w['bound']?$w['binding']:null,'rehearsal'=>$w['rehearsal']];
            if ($eligible) $result['billing']+=array_intersect_key($w,array_flip(['available_tenths','minimum','maximum','sms_per_credit','email_per_credit']));
        } catch (Throwable) {
            $result['reason']='SMS Portal is unavailable. Refresh before retrying any open purchase.';
        }
        return $result;
    }

    public function handle(array $data): array
    {
        $action=$data['action']??'';
        $o=$this->o;
        $fields=match($action){
            'prepare_school'=>['request_key','reviewed'],
            'consent'=>['accepted','review'],
            'request','quote'=>['request_key','purpose','quantity'],
            'confirm'=>['request_key','confirmed','quoted_cents','pricing_version'],
            'refresh','cancel','inspect'=>['request_key'],
            default=>throw new DomainException('Unknown purchase action.',422)
        };
        if (array_diff(array_keys($data),['action',...$fields])) throw new DomainException('Only the reviewed purchase fields are allowed.',422);
        if ($action==='prepare_school') {
            if (!$o->owner || $this->source || ($data['reviewed']??false)!==true) SchoolOperations::deny();
            $key=SchoolOperations::text($data,'request_key',32);
            if (!preg_match('/\A[a-f0-9]{32}\z/',$key)) throw new DomainException('Invalid setup reference.',422);
            $last=$this->lastPreparation();
            if ($last) {
                try { $status=SchoolBillingPreparation::status($this->buyer,$last['target']); }
                catch (Throwable) { self::unavailable(); }
                if ($status['state']==='revoked') SchoolOperations::deny('Contact SMS Portal to review the revoked school workspace.');
                if (in_array($status['state'],['pending_consent','consented_pending_decisions'],true)) return $status;
            }
            $reply=SchoolBillingPreparation::prepare($this->buyer,$key);
            // SchoolOperationsController serialises writes for this school. Keep only
            // the active request pointer. The separate audit history survives renewal.
            $o->write('DELETE FROM school_billing_setup WHERE school_id=? AND buyer=? AND identity_ref=?',
                [$o->school,$o->user,$this->identity]);
            $o->write('INSERT INTO school_billing_setup(school_id,buyer,identity_ref,request_id,created_at) VALUES(?,?,?,?,?)',
                [$o->school,$o->user,$this->identity,$reply['request'],gmdate('Y-m-d H:i:s')]);
            if (!$o->rows("SELECT 1 FROM school_operations_history WHERE school_id=? AND event_name='billing.setup_requested' AND target=?",
                [$o->school,$reply['request']])) $o->event('billing.setup_requested',$reply['request'],['state'=>$reply['state']]);
            return $reply;
        }
        if ($action==='consent') {
            if (!$o->owner || ($data['accepted']??false)!==true) SchoolOperations::deny();
            $wallet=$this->wallet();
            if ($wallet['bound'] || $wallet['binding']!==($data['review']??null)) throw new DomainException('The school payer has changed. Review again.',409);
            $this->source->accept($this->buyer,$wallet['binding']);
            $o->event('billing.consent_requested',$this->buyer['school']);
            return ['accepted'=>true];
        }
        $key=SchoolOperations::text($data,'request_key',32);
        if (!preg_match('/\A[a-f0-9]{32}\z/',$key)) throw new DomainException('Invalid purchase reference.',422);
        if ($action==='inspect') return $this->checkHistoricalOrder($key);
        $row=$o->rows('SELECT * FROM school_credit_requests WHERE request_key=? AND school_id=? AND buyer=?',
            [$key,$o->school,$o->user])[0] ?? null;
        if ($row && ($row['identity_ref']!==$this->identity || $row['authority_ref']!==$this->authority)) SchoolOperations::deny('This request belongs to a previous permission grant.');
        if ($action==='quote' || $action==='request') return $this->prepare($row,$key,$action,$data);
        if (!$row) throw new DomainException('Purchase request not found.',404);
        if (in_array($row['state'],['paid','failed','cancelled','expired'],true)) return ['state'=>$row['state'],'replayed'=>true];
        if ($row['state']==='requested') {
            if ($action!=='cancel') throw new DomainException('A saved request is not a payment. Request a new quote when billing is available.',409);
            return $this->change($row,'cancelled');
        }
        $w=$this->wallet();
        if (!$w['bound'] || !$w['buyer_allowed'] || !hash_equals($row['binding_ref'],$w['binding'])) SchoolOperations::deny('The payer or billing permissions changed.');
        if ($action==='confirm') {
            if (($data['confirmed']??null)!==true || ($data['quoted_cents']??null)!==(int)$row['quoted_cents']
                || ($data['pricing_version']??null)!==$row['pricing_version']) throw new DomainException('Check the exact price before confirming.',409);
            if ($row['state']==='quoted' && (int)$row['quote_expires']<=time()) throw new DomainException('Quote expired. Request a fresh quote.',409);
            // A second click or a retried response can only recover the original checkout.
            // Do not ask the provider to start another one, even after the quote expires.
            $reply=$row['state']==='checkout'
                ? $this->source->status($this->buyer,$key)
                : $this->source->checkout($this->buyer,$key,$row['quote_ref']);
        } elseif ($action==='cancel') $reply=$this->source->cancel($this->buyer,$key);
        else $reply=$this->source->status($this->buyer,$key);
        return $this->reconcile($row,$reply,$w);
    }

    private function prepare(?array $row,string $key,string $action,array $data): array
    {
        $o=$this->o;
        $quantity=$data['quantity'] ?? null;
        $purpose=$data['purpose'] ?? null;
        if (!is_int($quantity) || $quantity<1 || $quantity>10000000 || !in_array($purpose,['sms','email','both'],true)) {
            throw new DomainException('Choose SMS, email or both and enter a whole number of credits.',422);
        }
        if ($row) {
            if ((int)$row['quantity']!==$quantity || $row['purpose']!==$purpose || ($action==='request' && $row['binding_ref']!==null))
                throw new DomainException('This request already has different purchase details.',409);
            if ($action!=='quote' || $row['state']!=='requested') return ['request_key'=>$key,'state'=>$row['state'],'replayed'=>true];
        }
        $quote=[]; $binding=null; $state='requested';
        if ($action==='quote') {
            $w=$this->wallet();
            if (!$w['bound'] || !$w['buyer_allowed']) SchoolOperations::deny('Confirm school billing before buying credits.');
            if ($quantity<$w['minimum'] || $quantity>$w['maximum']) throw new DomainException('Choose a quantity within the portal limits.',422);
            $binding=$w['binding'];
            $quote=$this->source->quote($this->buyer,$key,$purpose,$quantity);
            $this->validate($quote);
            if (($quote['binding']??null)!==$binding || ($quote['key']??null)!==$key || ($quote['quantity']??null)!==$quantity
                || ($quote['purpose']??null)!==$purpose || !is_int($quote['cents']??null) || $quote['cents']<=0 || $quote['cents']>2147483647
                || ($quote['currency']??null)!=='ZAR' || !self::reference($quote['quote']??null)
                || !self::reference($quote['pricing_version']??null) || strlen($quote['pricing_version'])>80
                || !is_int($quote['expires']??null) || $quote['expires']<=time() || $quote['expires']>time()+3600) self::unavailable();
            $state='quoted';
        }
        $now=gmdate('Y-m-d H:i:s');
        if ($row) {
            // Promote only the same buyer’s reviewed request to a quote. This can never open checkout.
            $changed=$o->write("UPDATE school_credit_requests SET binding_ref=?, state='quoted', quoted_cents=?, quote_ref=?,
                quote_expires=?, pricing_version=?, updated_at=? WHERE request_key=? AND school_id=? AND buyer=? AND state='requested'",
                [$binding,$quote['cents'],$quote['quote'],$quote['expires'],$quote['pricing_version'],$now,$key,$o->school,$o->user]);
            if ($changed!==1) throw new DomainException('Review the current request before continuing.',409);
        } else $o->write('INSERT INTO school_credit_requests(request_key,school_id,buyer,identity_ref,authority_ref,binding_ref,purpose,quantity,state,quoted_cents,
            quote_ref,quote_expires,pricing_version,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [$key,$o->school,$o->user,$this->identity,$this->authority,$binding,$purpose,$quantity,$state,
            $quote['cents']??null,$quote['quote']??null,$quote['expires']??null,$quote['pricing_version']??null,$now,$now]);
        $o->event('credit.'.$state,$key,['quantity'=>$quantity,'purpose'=>$purpose]);
        return ['request_key'=>$key,'state'=>$state,'replayed'=>false];
    }

    /** Read-only provider inquiry. Never resume, cancel, change payer or capture another person's order. */
    private function checkHistoricalOrder(string $key):array
    {
        $o=$this->o;
        if (!$o->owner || !$this->source instanceof SchoolCreditHistory) SchoolOperations::deny();
        $row=$o->rows('SELECT * FROM school_credit_requests WHERE school_id=? AND request_key=?',[$o->school,$key])[0]??null;
        if (!$row) throw new DomainException('Purchase request not found.',404);
        if (in_array($row['state'],['paid','failed','cancelled','expired'],true)) return ['state'=>$row['state'],'replayed'=>true];
        if ($row['state']!=='checkout') throw new DomainException('Only an existing payment can be checked.',409);
        $reply=$this->source->inspectOrder($this->buyer,$key);
        if (($reply['original_identity']??null)!==$row['identity_ref'] || ($reply['original_authority']??null)!==$row['authority_ref']
            || ($reply['read_only']??null)!==true || array_key_exists('checkout_session',$reply) || array_key_exists('checkout_url',$reply)) {
            self::unavailable();
        }
        return $this->reconcile($row,$reply,null);
    }

    private function reconcile(array $row,array $reply,?array $wallet): array
    {
        $this->validate($reply);
        $expected=['key'=>$row['request_key'],'quote'=>$row['quote_ref'],'binding'=>$row['binding_ref'],'quantity'=>(int)$row['quantity'],
            'purpose'=>$row['purpose'],'currency'=>'ZAR','cents'=>(int)$row['quoted_cents'],'pricing_version'=>$row['pricing_version']];
        foreach ($expected as $field=>$value) if (($reply[$field]??null)!==$value) self::unavailable();
        $state=$reply['state']??'';
        $allowed=$row['state']==='quoted'?['quoted','checkout','cancelled','failed','expired']:['checkout','paid','cancelled','failed','expired'];
        if (!in_array($state,$allowed,true)) self::unavailable();
        $receipt=null;
        if ($state==='paid') {
            $receipt=$reply['receipt']??null;
            if (!self::reference($receipt) || ($reply['verified']??false)!==true
                || $this->o->rows('SELECT 1 FROM school_credit_requests WHERE receipt_ref=? AND request_key<>?',[$receipt,$row['request_key']])) self::unavailable();
        }
        $result=['state'=>$state];
        if ($state==='checkout' && $wallet!==null) {
            // Never persist a payment URL, accept an arbitrary redirect or disclose the buyer proof.
            if (!$this->source instanceof SchoolHostedCreditGateway) self::unavailable();
            $base=$this->source->hostedCheckoutBase();
            $session=$reply['checkout_session']??null;
            $test=$wallet['rehearsal'];
            if (!is_string($session) || !preg_match('/\A[a-zA-Z0-9_-]{32,160}\z/',$session)) self::unavailable();
            if ($test) {
                if (PHP_SAPI!=='cli-server'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1'
                    || !preg_match('~\Ahttp://127\.0\.0\.1:\d{2,5}/rehearsal/\z~',$base)) self::unavailable();
                $result['rehearsal']=true;
            } elseif (!preg_match('~\Ahttps://[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:/[a-zA-Z0-9_-]+)+/\z~',$base)) self::unavailable();
            $result['checkout_url']=$base.$session;
        }
        return $result+($state!==$row['state']?$this->change($row,$state,$receipt):['replayed'=>true]);
    }

    private function change(array $row,string $state,?string $receipt=null): array
    {
        $o=$this->o;
        $key=$row['request_key'];
        $changed=$o->write('UPDATE school_credit_requests SET state=?,receipt_ref=?,updated_at=?
            WHERE school_id=? AND buyer=? AND request_key=? AND state=? AND authority_ref=?',
            [$state,$receipt,gmdate('Y-m-d H:i:s'),$o->school,$row['buyer'],$key,$row['state'],$row['authority_ref']]);
        if ($changed!==1) throw new DomainException('The order changed. Refresh and review its status.',409);
        $o->event('credit.'.$state,$key);
        return ['state'=>$state,'replayed'=>false];
    }
}
