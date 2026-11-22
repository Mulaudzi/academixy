<?php
require_once __DIR__.'/ProviderDisableGuard.php';
require_once __DIR__.'/CommunicationProvider.php';

/** Explicit CLI worker. A reserved recipient is never automatically replayed. */
final class CampaignDeliveryWorker {
    private CommunicationTransport $provider;
    public function __construct(private PDO $db,?CommunicationTransport $provider=null){$this->provider=$provider??new CommunicationProvider();}

    public function run(int $limit=100): array {
        if(PHP_SAPI!=='cli')throw new RuntimeException('Campaign delivery worker is CLI only');
        if(!ProviderDisableGuard::deliveryEnabled())throw new RuntimeException('Messaging delivery is disabled');
        if($limit<1||$limit>500)throw new InvalidArgumentException('Worker limit must be between 1 and 500');
        $lock='academixy-campaign-delivery';$q=$this->db->prepare('SELECT GET_LOCK(?,0)');$q->execute([$lock]);if((int)$q->fetchColumn()!==1)throw new RuntimeException('Campaign delivery worker is already running');
        $processed=0;$campaigns=[];$blocked=null;
        try{
            while($processed<$limit){$claim=$this->claim($limit-$processed);if(!$claim)break;if(isset($claim['blocked'])){$blocked=$claim['blocked'];break;}$campaign=$claim['campaign'];foreach($claim['recipients']as$recipient){if(!$this->reserve($recipient))continue;$results=$this->deliver($campaign,$recipient);$this->record($campaign,$recipient,$results);$processed++;}$summary=$this->finalize((int)$campaign['id']);$campaigns[]=$summary;if(!$claim['recipients']&&($summary['status']??'')==='sending')break;}
            return ['processed_recipients'=>$processed,'campaigns'=>$campaigns,'blocked'=>$blocked];
        }finally{$q=$this->db->prepare('SELECT RELEASE_LOCK(?)');$q->execute([$lock]);}
    }

    private function claim(int $limit): ?array {
        $this->db->beginTransaction();
        try{
            $lock=$this->db->getAttribute(PDO::ATTR_DRIVER_NAME)==='sqlite'?'':' FOR UPDATE';$q=$this->db->query("SELECT * FROM campaigns WHERE status='sending' OR (status='scheduled' AND scheduled_at<=NOW()) ORDER BY COALESCE(scheduled_at,created_at),id LIMIT 1{$lock}");$campaign=$q->fetch(PDO::FETCH_ASSOC);
            if(!$campaign){$this->db->commit();return null;}
            foreach($this->channels((string)$campaign['campaign_type'])as$channel)if(!ProviderDisableGuard::channelReady($channel)){$this->db->commit();return ['blocked'=>['campaign_id'=>(int)$campaign['id'],'channel'=>$channel,'reason'=>'provider_not_ready']];}
            if($campaign['status']==='scheduled'){$this->db->prepare("UPDATE campaigns SET status='sending',updated_at=NOW() WHERE id=? AND status='scheduled'")->execute([$campaign['id']]);$campaign['status']='sending';}
            $sql="SELECT cr.*,c.first_name,c.last_name,c.contact_type,c.is_opted_out,c.school_id AS contact_school_id FROM campaign_recipients cr LEFT JOIN contacts c ON c.id=cr.contact_id AND c.school_id=? WHERE cr.campaign_id=? AND cr.status='pending' ORDER BY cr.id LIMIT ".(int)$limit;
            $q=$this->db->prepare($sql);$q->execute([$campaign['school_id'],$campaign['id']]);$recipients=$q->fetchAll(PDO::FETCH_ASSOC);$this->db->commit();return ['campaign'=>$campaign,'recipients'=>$recipients];
        }catch(Throwable $error){if($this->db->inTransaction())$this->db->rollBack();throw $error;}
    }

    private function reserve(array $recipient): bool {
        $marker='OUTCOME_UNKNOWN_PROVIDER_ATTEMPT';$q=$this->db->prepare("UPDATE campaign_recipients SET status='failed',attempts=attempts+1,last_attempt=NOW(),error_message=?,updated_at=NOW() WHERE id=? AND campaign_id=? AND status='pending'");$q->execute([$marker,$recipient['id'],$recipient['campaign_id']]);return $q->rowCount()===1;
    }

    private function deliver(array $campaign,array $recipient): array {
        if((int)($recipient['is_opted_out']??1)===1||(int)($recipient['contact_school_id']??0)!==(int)$campaign['school_id'])return [['channel'=>'none','accepted'=>false,'provider'=>'none','reference'=>null,'error'=>'Recipient is unavailable or opted out']];
        $name=trim((string)($recipient['first_name']??'').' '.(string)($recipient['last_name']??''));$subject=$this->render((string)($campaign['subject']??''),$recipient,$name);$message=$this->render((string)$campaign['message'],$recipient,$name);$results=[];
        foreach($this->channels((string)$campaign['campaign_type'])as$channel){if($channel==='sms'&&(string)($recipient['phone_number']??'')!=='')$results[]=['channel'=>'sms',...$this->provider->sendSms((string)$recipient['phone_number'],$message)];if($channel==='email'&&(string)($recipient['email_address']??'')!=='')$results[]=['channel'=>'email',...$this->provider->sendEmail((string)$recipient['email_address'],$name,$subject,nl2br(htmlspecialchars($message,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8')))];}
        return $results?:[['channel'=>'none','accepted'=>false,'provider'=>'none','reference'=>null,'error'=>'Recipient has no deliverable channel']];
    }

    private function record(array $campaign,array $recipient,array $results): void {
        $accepted=count($results)>0&&array_reduce($results,fn(bool $ok,array $result)=>$ok&&!empty($result['accepted']),true);$errors=array_values(array_filter(array_map(fn($result)=>$result['error']??null,$results)));$error=$accepted?null:substr(implode('; ',$errors)?:'Provider delivery failed',0,1000);$name=trim((string)($recipient['first_name']??'').' '.(string)($recipient['last_name']??''));$type=in_array($recipient['contact_type']??'',['student','parent','staff'],true)?$recipient['contact_type']:'other';
        $this->db->beginTransaction();try{foreach($results as$result){if($result['channel']==='sms'){$q=$this->db->prepare('INSERT INTO sms_logs(school_id,bulk_message_id,recipient_phone,recipient_name,recipient_type,recipient_id,message,provider,provider_message_id,status,error_message,sent_at) VALUES(?,NULL,?,?,?,?,?,?,?,?,?,NOW())');$q->execute([$campaign['school_id'],$recipient['phone_number'],$name,$type,$recipient['contact_id'],$this->render((string)$campaign['message'],$recipient,$name),$result['provider'],$result['reference'],$result['accepted']?'sent':'failed',$result['error']]);}elseif($result['channel']==='email'){$q=$this->db->prepare('INSERT INTO email_logs(school_id,bulk_message_id,recipient_email,recipient_name,recipient_type,recipient_id,subject,body,provider,provider_message_id,status,error_message,sent_at) VALUES(?,NULL,?,?,?,?,?,?,?,?,?,?,NOW())');$q->execute([$campaign['school_id'],$recipient['email_address'],$name,$type,$recipient['contact_id'],$this->render((string)($campaign['subject']??''),$recipient,$name),$this->render((string)$campaign['message'],$recipient,$name),$result['provider'],$result['reference'],$result['accepted']?'sent':'failed',$result['error']]);}}
            $q=$this->db->prepare("UPDATE campaign_recipients SET status=?,sent_at=IF(?='sent',NOW(),sent_at),error_message=?,updated_at=NOW() WHERE id=? AND campaign_id=? AND status='failed' AND error_message='OUTCOME_UNKNOWN_PROVIDER_ATTEMPT'");$status=$accepted?'sent':'failed';$q->execute([$status,$status,$error,$recipient['id'],$campaign['id']]);if($q->rowCount()!==1)throw new RuntimeException('Reserved campaign recipient changed before result persistence');$this->db->commit();
        }catch(Throwable $error){if($this->db->inTransaction())$this->db->rollBack();throw $error;}
    }

    private function finalize(int $campaignId): array {
        $q=$this->db->prepare("SELECT SUM(status='pending') pending,SUM(status='sent') sent,SUM(status='failed') failed,COUNT(*) total FROM campaign_recipients WHERE campaign_id=?");$q->execute([$campaignId]);$counts=$q->fetch(PDO::FETCH_ASSOC);$pending=(int)$counts['pending'];$sent=(int)$counts['sent'];$failed=(int)$counts['failed'];$status=$pending>0?'sending':($sent>0&&$failed===0?'sent':'failed');$q=$this->db->prepare("UPDATE campaigns SET status=?,recipient_count=?,sent_count=?,failed_count=?,sent_at=IF(?='sent',COALESCE(sent_at,NOW()),sent_at),completed_at=IF(? IN ('sent','failed'),NOW(),completed_at),updated_at=NOW() WHERE id=?");$q->execute([$status,(int)$counts['total'],$sent,$failed,$status,$status,$campaignId]);return ['campaign_id'=>$campaignId,'status'=>$status,'pending'=>$pending,'sent'=>$sent,'failed'=>$failed];
    }

    private function channels(string $type): array {return $type==='both'?['sms','email']:[$type];}
    private function render(string $value,array $recipient,string $name): string {$replace=['{student_name}'=>$name,'{parent_name}'=>$name,'{name}'=>$name,'{email}'=>(string)($recipient['email_address']??''),'{phone}'=>(string)($recipient['phone_number']??''),'{date}'=>date('Y-m-d'),'{time}'=>date('H:i')];return strtr($value,$replace);}
}
