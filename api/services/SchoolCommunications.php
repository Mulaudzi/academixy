<?php
declare(strict_types=1);
require_once __DIR__.'/SchoolMeetings.php';
require_once __DIR__.'/SchoolCreditGateway.php';
require_once __DIR__.'/SchoolSender.php';

/** Internal notices and review-only external drafts. No external outbox, automatic send or wallet mutation. */
final class SchoolCommunications
{
    private array $audiences=[];
    private array $authors=[];
    public function __construct(private SchoolOperations $o) {}

    private function author(int $user): SchoolOperations
    {
        $o=$this->o;
        if ($user===$o->user) return $o;
        if (isset($this->authors[$user])) return $this->authors[$user];
        $m=$o->member($user);
        $actor=['school_id'=>$o->school,'user_id'=>$user,'role'=>$m['role'],'school_access_level'=>$m['access_level']];
        return $this->authors[$user]=new SchoolOperations($o->db,$actor);
    }

    private function contacts(SchoolOperations $actor): array
    {
        return $this->audiences[$actor->user] ??= (new SchoolMeetings($actor))->contacts();
    }

    private function available(SchoolOperations $actor,string $channel): bool
    {
        return $actor->ownSession && ($actor->actor['school_access_level'] ?? 'view')!=='view'
            && $actor->member($actor->user)['access_level']!=='view'
            && $actor->allows($channel==='internal'?'messages.internal':'messages.external');
    }

    private function routes(array $ids): array
    {
        $o=$this->o;
        $byId=[];
        foreach (array_chunk($ids,250) as $group) {
            $bind=implode(',',array_fill(0,count($group),'?'));
            $rows=$o->rows("SELECT u.id,u.email,u.phone,u.email_verified_at,c.email_digest,c.sms_digest
                FROM users u LEFT JOIN school_contact_choices c ON c.user_id=u.id AND c.school_id=?
                WHERE u.id IN ($bind) AND u.status='active'",[$o->school,...$group]);
            foreach ($rows as $row) {
                $mail=mb_strtolower(trim((string)$row['email']));
                $phone=preg_replace('/[\s().-]/','',(string)$row['phone']);
                if (preg_match('/^0[1-9]\d{8}$/D',$phone)) $phone='+27'.substr($phone,1);
                $tokens=['email'=>$row['email_verified_at'] && filter_var($mail,FILTER_VALIDATE_EMAIL)?$mail:null,
                    'sms'=>preg_match('/^\+[1-9]\d{7,14}$/D',$phone)?$phone:null];
                foreach ($tokens as $route=>$value) {
                    $digest=$value===null?null:hash('sha256',$o->school.'|'.$route.'|'.$value);
                    $byId[(int)$row['id']][$route]=['digest'=>$digest,'allowed'=>$digest!==null && $digest===$row[$route.'_digest']];
                }
            }
        }
        return $byId;
    }

    private function preferences(): array
    {
        $o=$this->o;
        $self=$this->routes([$o->user])[$o->user];
        return array_map(fn($t)=>['permitted'=>$t['allowed'],'available'=>$t['digest']!==null],$self);
    }

    private function choose(array $data): array
    {
        $o=$this->o;
        if (!$o->ownSession || $o->role==='student') SchoolOperations::deny();
        $self=$this->routes([$o->user])[$o->user];
        foreach (['sms','email'] as $route) if (!is_bool($data[$route] ?? null) || ($data[$route]&&!$self[$route]['digest'])) {
            throw new DomainException('Check your contact details before changing your preferences.',422);
        }
        $o->write('DELETE FROM school_contact_choices WHERE school_id=? AND user_id=?',[$o->school,$o->user]);
        $o->write('INSERT INTO school_contact_choices (school_id,user_id,sms_digest,email_digest,updated_at) VALUES (?,?,?,?,?)',
            [$o->school,$o->user,$data['sms']?$self['sms']['digest']:null,$data['email']?$self['email']['digest']:null,gmdate('Y-m-d H:i:s')]);
        $o->event('communication.preferences',(string)$o->user);
        return $this->preferences();
    }

    private function review(SchoolOperations $author,string $channel,string $kind,array $ids): array
    {
        if (!$this->available($author,$channel)) SchoolOperations::deny('The author can no longer prepare this message.');
        $contacts=$this->contacts($author);
        if ($kind==='all') {
            $author->need('messages.bulk');
            $ids=array_keys($contacts);
        }
        if (!$ids || count($ids)>5000 || !array_is_list($ids)) throw new DomainException('Select between 1 and 5,000 recipients.',422);
        foreach ($ids as $id) if (!is_int($id) || !isset($contacts[$id])) SchoolOperations::deny('Choose people from your current school and assigned classes.');
        $ids=array_values(array_unique($ids));
        if (count($ids)>100) $author->need('messages.bulk');
        sort($ids,SORT_NUMERIC);
        $routes=$channel==='internal'?[]:$this->routes($ids);
        $seen=[]; $items=[]; $evidence=[];
        $counts=['selected'=>count($ids),'included'=>0,'duplicates'=>0,'no_contact'=>0,'no_consent'=>0];
        foreach ($ids as $id) {
            $route=$routes[$id][$channel] ?? null;
            $digest=$route['digest'] ?? null;
            $decision=match(true) {
                $channel==='internal'=>'included',
                !$digest=>'no_contact',
                !$route['allowed']=>'no_consent',
                isset($seen[$digest])=>'duplicates',
                default=>'included',
            };
            $counts[$decision]++;
            $items[$id]=$decision==='included';
            if ($digest && $items[$id]) $seen[$digest]=true;
            $evidence[]=[$id,$decision,$digest,$contacts[$id]['role']];
        }
        $context=[$author->school,$author->user,$author->role,$kind,$channel,$evidence];
        return ['digest'=>hash('sha256',json_encode($context,JSON_THROW_ON_ERROR)),'items'=>$items,'totals'=>$counts];
    }

    private function estimate(string $channel,int $count,string $body,string $key):?array
    {
        $source=SchoolCreditSource::gateway();
        if ($channel==='internal' || !$count || !($source instanceof SchoolDeliveryEstimates)) return null;
        $o=$this->o;
        $code=$o->rows("SELECT school_code FROM schools WHERE id=? AND status='active'",[$o->school])[0]['school_code']??null;
        if (!is_string($code) || !preg_match('/\A[A-Za-z0-9]{13}\z/',$code)) return null;
        // For non-trivial text a school provider can decline instead of guessing the encoding or price.
        $measurement=['source_id'=>(string)$o->school,'school'=>'school_'.$code,'channel'=>$channel,'included'=>$count,
            'key'=>$key,'characters'=>mb_strlen($body),'simple_text'=>preg_match('/\A[A-Za-z0-9 .,!?-]+\z/D',$body)===1];
        try {
            $reply=$source->estimate($measurement);
        } catch (Throwable) {
            return null;
        }
        if (!$reply) return null;
        foreach ($measurement as $field=>$value) if (($reply[$field]??null)!==$value) return null;
        if (!is_int($reply['tenths']??null) || $reply['tenths']<0 || $reply['tenths']>2147483647
            || !is_int($reply['expires']??null) || $reply['expires']<=time()
            || !is_bool($reply['rehearsal']??null)
            || !is_string($reply['version']??null) || !preg_match('/\A[A-Za-z0-9._-]{1,80}\z/',$reply['version'])) return null;
        return array_intersect_key($reply,array_flip(['tenths','version','expires','rehearsal']));
    }

    private function preview(array $data): array
    {
        $o=$this->o;
        $channel=$data['channel'] ?? '';
        $kind=$data['target_kind'] ?? 'selected';
        $key=$data['dispatch_key'] ?? '';
        $ids=$data['recipients'] ?? [];
        if (!in_array($channel,['sms','email','internal'],true) || !in_array($kind,['selected','all'],true)
            || !is_array($ids) || !is_string($key) || !preg_match('/\A[a-f0-9]{32}\z/',$key)) {
            throw new DomainException('Choose a message type and recipients.',422);
        }
        $title=SchoolOperations::text($data,'title',150);
        $body=SchoolOperations::text($data,'body',$channel==='sms'?1400:5000);
        $review=$this->review($o,$channel,$kind,$ids);
        $fingerprint=hash('sha256',json_encode([$channel,$title,$body,$kind,$ids],JSON_THROW_ON_ERROR));
        $row=$o->rows('SELECT school_id,author,request_digest FROM school_dispatches WHERE dispatch_key=?',[$key])[0] ?? null;
        if ($row) {
            if ((int)$row['school_id']!==$o->school || (int)$row['author']!==$o->user || $row['request_digest']!==$fingerprint)
                throw new DomainException('Use a new draft for these changes.',409);
            return ['dispatch_key'=>$key,'replayed'=>true];
        }
        $estimate=$this->estimate($channel,$review['totals']['included'],$body,$key);
        if ($estimate) $review['totals']['estimate']=$estimate;
        $now=gmdate('Y-m-d H:i:s');
        $o->write("INSERT INTO school_dispatches(dispatch_key,school_id,author,channel,title,body,target_kind,state,review_digest,request_digest,
            totals,revision,created_at,updated_at) VALUES (?,?,?,?,?,?,?,'draft',?,?,?,1,?,?)",
            [$key,$o->school,$o->user,$channel,$title,$body,$kind,$review['digest'],$fingerprint,json_encode($review['totals'],JSON_THROW_ON_ERROR),$now,$now]);
        foreach (array_chunk($review['items'],200,true) as $group) {
            $args=[];
            foreach ($group as $id=>$eligible) array_push($args,$o->school,$id,$key,(int)$eligible);
            $o->write('INSERT INTO school_dispatch_targets(school_id,user_id,dispatch_key,eligible) VALUES '.
                implode(',',array_fill(0,count($group),'(?,?,?,?)')),$args);
        }
        $o->event('communication.draft',$key,['channel'=>$channel]);
        return ['dispatch_key'=>$key,'replayed'=>false];
    }

    /** Internal preflight only. No address, body, payment or provider access.
     * No production route dispatches an outbound message. Check every retry from scratch. */
    public function deliveryPlan(array $data): array
    {
        $o=$this->o;
        $o->requireWrite();
        $o->need('messages.send');
        if (!$o->ownSession || !$o->db->inTransaction()) SchoolOperations::deny();
        $key=SchoolOperations::text($data,'dispatch_key',32);
        $row=$o->rows("SELECT * FROM school_dispatches WHERE school_id=? AND dispatch_key=?
            AND state='approved' AND channel IN ('sms','email')",[$o->school,$key])[0] ?? null;
        if (!$row || (int)$row['author']!==$o->user || !$row['reviewed_by'] || (int)$row['reviewed_by']===$o->user) SchoolOperations::deny();
        $reviewer=$this->author((int)$row['reviewed_by']);
        $reviewer->requireWrite();
        $reviewer->need('messages.approve');
        if ((int)$row['revision']!==($data['revision']??null)) throw new DomainException('Review the latest message first.',409);
        $ids=array_map('intval',array_column($o->rows('SELECT user_id FROM school_dispatch_targets WHERE school_id=? AND dispatch_key=?',[$o->school,$key]),'user_id'));
        $review=$this->review($o,$row['channel'],$row['target_kind'],$ids);
        if (!$review['totals']['included'] || !hash_equals($row['review_digest'],$review['digest'])) {
            throw new DomainException('Recipients or preferences changed. Review a new draft.',409);
        }
        $approved=json_decode($row['totals'],true,8,JSON_THROW_ON_ERROR)['estimate']??null;
        $current=$this->estimate($row['channel'],$review['totals']['included'],$row['body'],$key);
        if (!$approved || $approved['expires']<=time() || !$current
            || $current['tenths']!==$approved['tenths'] || $current['version']!==$approved['version']
            || $current['rehearsal']!==$approved['rehearsal']) {
            throw new DomainException('Pricing changed or is unavailable. Review a new draft.',409);
        }
        return ['channel'=>$row['channel'],'items'=>array_map(
            fn($id)=>hash('sha256',implode('|',[$o->school,$key,$row['request_digest'],$row['review_digest'],$id])),
            array_keys(array_filter($review['items'])))];
    }

    public function handle(array $data): array
    {
        $o=$this->o;
        if (!$o->ownSession) SchoolOperations::deny();
        $action=$data['action'] ?? '';
        if ($action==='preferences') return $this->choose($data);
        if ($action==='preview') return $this->preview($data);
        $key=SchoolOperations::text($data,'dispatch_key',32);
        $row=$o->rows('SELECT * FROM school_dispatches WHERE school_id=? AND dispatch_key=?',[$o->school,$key])[0] ?? null;
        if (!$row) throw new DomainException('Message unavailable.',404);
        $mine=(int)$row['author']===$o->user;
        $stage=$row['state'];
        $internal=$row['channel']==='internal';
        if ($action==='read') {
            if ($mine || !$internal || $stage!=='published' || !$this->mayRead($row)) SchoolOperations::deny();
            $o->write('UPDATE school_dispatch_targets SET seen_at=COALESCE(seen_at,?) WHERE school_id=? AND user_id=? AND dispatch_key=? AND eligible=1',
                [gmdate('Y-m-d H:i:s'),$o->school,$o->user,$key]);
            return ['read'=>true];
        }
        $next=match(true) {
            $mine && $action==='cancel' && in_array($stage,['draft','review','approved'],true)=>'cancelled',
            $mine && $action==='publish' && $stage==='draft' && $internal=>'published',
            $mine && $action==='submit' && $stage==='draft' && !$internal=>'review',
            !$mine && $action==='approve' && $o->allows('messages.approve') && $stage==='review' && !$internal=>'approved',
            !$mine && $action==='reject' && $o->allows('messages.approve') && $stage==='review' && !$internal=>'rejected',
            default=>null,
        };
        if (!$next) SchoolOperations::deny();
        if ((int)$row['revision']!==($data['revision'] ?? null)) throw new DomainException('Refresh and review the latest draft.',409);
        if ($next!=='cancelled' && $next!=='rejected') {
            $ids=array_map('intval',array_column($o->rows('SELECT user_id FROM school_dispatch_targets WHERE school_id=? AND dispatch_key=?',[$o->school,$key]),'user_id'));
            $check=$this->review($this->author((int)$row['author']),$row['channel'],$row['target_kind'],$ids);
            if (!hash_equals($row['review_digest'],$check['digest'])) throw new DomainException('Recipients or preferences changed. Create and review an updated draft.',409);
            if (!$check['totals']['included']) throw new DomainException('No eligible recipients. Check contact preferences.',422);
        }
        $note=SchoolOperations::text($data,'note',500,$next==='rejected');
        $updated=$o->write('UPDATE school_dispatches SET state=?,reviewed_by=?,review_note=?,revision=revision+1,updated_at=?
            WHERE school_id=? AND dispatch_key=? AND revision=?',[$next,$mine?null:$o->user,$note,gmdate('Y-m-d H:i:s'),$o->school,$key,$row['revision']]);
        if ($updated!==1) throw new DomainException('Message changed. Refresh and retry.',409);
        if ($next==='published') {
            $o->write("INSERT INTO notifications (school_id,user_id,type,title,message)
                SELECT school_id,user_id,'school','New school message','Open Messages and choose School communication.'
                FROM school_dispatch_targets WHERE school_id=? AND dispatch_key=? AND eligible=1",[$o->school,$key]);
        }
        if (!$mine) $o->notify((int)$row['author'],'Draft reviewed','Open School communication for the review outcome.');
        $o->event('communication.'.$next,$key,['channel'=>$row['channel']]);
        return ['state'=>$next,'external_sent'=>false];
    }

    private function mayRead(array $row): bool
    {
        $o=$this->o;
        try {
            $author=$this->author((int)$row['author']);
            return $this->available($author,'internal') && isset($this->contacts($author)[$o->user]) &&
                (bool)$o->rows('SELECT 1 FROM school_dispatch_targets WHERE school_id=? AND user_id=? AND dispatch_key=? AND eligible=1',
                    [$o->school,$o->user,$row['dispatch_key']]);
        } catch (DomainException) { return false; }
    }

    public function centre(): array
    {
        $o=$this->o;
        if (!$o->ownSession) SchoolOperations::deny();
        $edit=($o->actor['school_access_level'] ?? 'view')!=='view' && $o->member($o->user)['access_level']!=='view';
        $internal=$this->available($o,'internal');
        $external=$this->available($o,'email');
        $bulk=$o->allows('messages.bulk');
        $approve=$edit && $o->allows('messages.approve');
        $items=[];
        $rows=$o->rows("SELECT d.dispatch_key,d.author,d.channel,d.title,d.body,d.target_kind,d.state,d.totals,d.review_note,
            d.revision,d.created_at,d.updated_at,u.first_name,u.last_name,t.seen_at,
            (SELECT COUNT(*) FROM school_dispatch_targets z WHERE z.school_id=d.school_id AND z.dispatch_key=d.dispatch_key AND z.seen_at IS NOT NULL) AS opened
            FROM school_dispatches d JOIN users u ON d.author=u.id LEFT JOIN school_dispatch_targets t
            ON d.dispatch_key=t.dispatch_key AND t.school_id=d.school_id AND t.user_id=?
            WHERE d.school_id=? AND (d.author=? OR (?=1 AND d.state='review' AND d.channel<>'internal')
              OR (d.channel='internal' AND d.state='published' AND t.eligible=1))
            ORDER BY d.updated_at DESC,d.dispatch_key DESC LIMIT 200",[$o->user,$o->school,$o->user,(int)$approve]);
        $targets=[];
        $pending=array_column(array_filter($rows,fn($r)=>in_array($r['state'],['draft','review'],true)),'dispatch_key');
        if ($pending) {
            $marks=implode(',',array_fill(0,count($pending),'?'));
            foreach ($o->rows("SELECT user_id,dispatch_key,eligible FROM school_dispatch_targets WHERE school_id=? AND dispatch_key IN ($marks)",
                [$o->school,...$pending]) as $entry) $targets[$entry['dispatch_key']][(int)$entry['user_id']]=(bool)$entry['eligible'];
        }
        foreach ($rows as $row) {
            $row['mine']=(int)$row['author']===$o->user;
            $row['incoming']=!$row['mine'] && $row['channel']==='internal';
            if ($row['incoming'] && !$this->mayRead($row)) continue;
            if ($row['incoming']) unset($row['totals'],$row['opened'],$row['review_note'],$row['target_kind']);
            else {
                $row['totals']=json_decode($row['totals'],true,8,JSON_THROW_ON_ERROR);
                $row['estimate']=$row['totals']['estimate']??null;
                unset($row['totals']['estimate']);
            }
            if (isset($targets[$row['dispatch_key']])) {
                $people=$this->contacts($o);
                $row['audience']=[];
                foreach ($targets[$row['dispatch_key']] as $id=>$eligible) {
                    if (isset($people[$id])) $row['audience'][]=$people[$id]+['included'=>$eligible];
                }
            }
            unset($row['author']);
            $items[]=$row;
        }
        return ['items'=>$items,'contacts'=>$internal||$external?array_values($this->contacts($o)):[],
            'email_sender'=>$external?SchoolSender::choice($o):null,
            'sender'=>$o->rows('SELECT name FROM schools WHERE id=?',[$o->school])[0]['name'],
            'choices'=>$o->role==='student'?null:$this->preferences(),'internal'=>$internal,'external'=>$external,'bulk'=>$bulk,
            'approve'=>$approve,'writable'=>$edit,'send_sms'=>false,'send_email'=>false];
    }
}
