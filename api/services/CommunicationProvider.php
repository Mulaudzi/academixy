<?php
require_once __DIR__.'/ProviderDisableGuard.php';
require_once __DIR__.'/../config/email.php';

/** Provider transport only. Callers own recipients, persistence and retry policy. */
interface CommunicationTransport {
    public function sendSms(string $phone,string $message): array;
    public function sendEmail(string $email,string $name,string $subject,string $html): array;
}

final class CommunicationProvider implements CommunicationTransport {
    public function sendSms(string $phone,string $message): array {
        if(!ProviderDisableGuard::channelReady('sms'))return $this->failure('twilio','SMS provider is not configured');
        $sid=trim((string)getenv('TWILIO_ACCOUNT_SID'));$token=(string)getenv('TWILIO_AUTH_TOKEN');$from=trim((string)getenv('TWILIO_PHONE_NUMBER'));
        if($phone==='')return $this->failure('twilio','Recipient phone is unavailable');
        $handle=curl_init('https://api.twilio.com/2010-04-01/Accounts/'.rawurlencode($sid).'/Messages.json');
        if($handle===false)return $this->failure('twilio','SMS provider transport could not start');
        curl_setopt_array($handle,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>http_build_query(['To'=>$phone,'From'=>$from,'Body'=>$message]),CURLOPT_USERPWD=>$sid.':'.$token,CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>10,CURLOPT_TIMEOUT=>30]);
        $response=curl_exec($handle);$status=(int)curl_getinfo($handle,CURLINFO_HTTP_CODE);$transportFailed=$response===false;curl_close($handle);
        if($transportFailed||$status<200||$status>=300)return $this->failure('twilio',$transportFailed?'SMS provider transport failed':"SMS provider rejected delivery with HTTP {$status}");
        $payload=json_decode((string)$response,true);$reference=is_array($payload)&&is_string($payload['sid']??null)?substr($payload['sid'],0,100):null;
        return ['accepted'=>true,'provider'=>'twilio','reference'=>$reference,'error'=>null];
    }

    public function sendEmail(string $email,string $name,string $subject,string $html): array {
        if(!ProviderDisableGuard::channelReady('email'))return $this->failure('email','Email provider is not configured');
        if($email===''||!filter_var($email,FILTER_VALIDATE_EMAIL))return $this->failure('email','Recipient email is unavailable');
        $sendgrid=trim((string)getenv('SENDGRID_API_KEY'));
        if($sendgrid!==''){
            $handle=curl_init('https://api.sendgrid.com/v3/mail/send');if($handle===false)return $this->failure('sendgrid','Email provider transport could not start');
            $payload=['personalizations'=>[['to'=>[['email'=>$email,'name'=>$name]]]],'from'=>['email'=>(string)getenv('SMTP_FROM_EMAIL'),'name'=>(string)(getenv('SMTP_FROM_NAME')?:'Academixy')],'subject'=>$subject,'content'=>[['type'=>'text/html','value'=>$html]]];
            curl_setopt_array($handle,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>json_encode($payload,JSON_THROW_ON_ERROR),CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$sendgrid,'Content-Type: application/json'],CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>10,CURLOPT_TIMEOUT=>30]);
            $response=curl_exec($handle);$status=(int)curl_getinfo($handle,CURLINFO_HTTP_CODE);$transportFailed=$response===false;curl_close($handle);
            if($transportFailed||$status<200||$status>=300)return $this->failure('sendgrid',$transportFailed?'Email provider transport failed':"Email provider rejected delivery with HTTP {$status}");
            return ['accepted'=>true,'provider'=>'sendgrid','reference'=>null,'error'=>null];
        }
        try{$result=getEmailService()->send($email,$subject,$html);$accepted=!empty($result['success'])&&!empty($result['delivered']);return $accepted?['accepted'=>true,'provider'=>'smtp','reference'=>null,'error'=>null]:$this->failure('smtp','SMTP provider did not confirm delivery');}
        catch(Throwable){return $this->failure('smtp','SMTP provider delivery failed');}
    }

    private function failure(string $provider,string $error): array {return ['accepted'=>false,'provider'=>$provider,'reference'=>null,'error'=>$error];}
}
