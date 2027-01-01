<?php
require_once __DIR__.'/RBACMiddleware.php';
require_once __DIR__.'/../config/db.php';
/** Validate raw caller authority before code conversion; CoreScope remains the record boundary. */
class ApplicationContractScope {
    public static function enforce(string $method, string $uri): void {
        $parts=explode('/',$uri); $resource=$parts[0];
        // Some school controllers dispatch before CoreScope. A stale tab must
        // never silently apply a request intended for another school here.
        if (in_array($resource, [
            'operations','school-invitations','integrations','staffs','imports','opportunities','assist','chat',
            'templates','communication','logs','pdf','messages','tutorials','branding','notifications',
            'governance','school-governance','role-management','home','admission-conversations',
            'learning','help','learner-care','learner-sharing','school-announcements',
            'guardian-requests','school-notices','academics'
        ],true) && !in_array($uri,['help/assistant/public','learning/jaas-events'],true)) {
            $body=json_decode($GLOBALS['REQUEST_BODY']??'',true);
            foreach ([$_GET,$_POST,is_array($body)?$body:[],['school_id'=>$_SERVER['HTTP_X_SCHOOL_ID']??null]] as $source) {
                if (!isset($source['school_id'])) continue;
                $requested=$source['school_id'];
                $actor=AuthMiddleware::authenticate();
                if ((!is_int($requested) && !is_string($requested)) || !ctype_digit((string)$requested)
                    || (int)$requested<1 || (int)$requested!==(int)$actor['school_id']) self::deny('School access denied');
            }
        }
        // Reject inaccessible nested targets before input validation or file processing.
        if (in_array($method,['POST','PUT','DELETE','PATCH'],true)) {
            $target = null;
            if (preg_match('~^(templates|settings/custom-fields|invoices|opportunities)/([0-9]+)(?:/issue|/void)?$~D',$uri,$m)) {
                $table=['templates'=>'message_templates','settings/custom-fields'=>'custom_fields',
                        'invoices'=>'invoices','opportunities'=>'opportunities'][$m[1]];
                $target=[$table,'id',$m[2]];
            } elseif (preg_match('~^invoices/([A-Za-z0-9]{13})(?:/issue|/void)?$~D',$uri,$m)) {
                $target=['invoices','invoice_code',$m[1]];
            } elseif (preg_match('~^role-management/roles/([A-Za-z0-9]{13})$~D',$uri,$m)) {
                $target=['school_custom_roles','role_code',$m[1]];
            } elseif (preg_match('~^role-management/users/([A-Za-z0-9]{13})/roles(?:/[A-Za-z0-9]{13})?$~D',$uri,$m)) {
                $target=['users','user_code',$m[1]];
            }
            if ($target) {
                $actor=AuthMiddleware::authenticate();
                [$table,$column,$id]=$target;
                $query=getDB()->prepare("SELECT 1 FROM `$table` WHERE `$column`=? AND school_id=?");
                $query->execute([$id,$actor['school_id']]);
                if (!$query->fetchColumn()) self::deny('Access denied');
            }
        }
        if(!in_array($resource,['users','rooms'],true))return;
        $user=AuthMiddleware::authenticate();
        $self=$resource==='users'&&in_array($parts[2]??'',['profile','avatar'],true)&&(string)($parts[1]??'')===(string)$user['user_id'];
        $operation=['GET'=>'view','POST'=>'create','PUT'=>'update','PATCH'=>'update','DELETE'=>'delete'][$method]??'view';
        if($resource==='users'&&($operation==='update'||($method!=='GET'&&in_array($parts[2]??'',['roles','schools'],true))))$operation='edit';
        if(!$self)RBACMiddleware::requirePermission($resource.'.'.$operation);
        $q=getDB()->prepare('SELECT school_code FROM schools WHERE id=?');$q->execute([$user['school_id']]);$code=$q->fetchColumn();
        $check=function($values)use(&$check,$user,$code){
            foreach((array)$values as$key=>$value){
                if($key==='school_id'&&(!is_scalar($value)||!ctype_digit((string)$value)||(int)$value!==(int)$user['school_id']))self::deny('School access denied');
                if($key==='school_code'&&$value!==$code)self::deny('School access denied');
                if(is_array($value))$check($value);
            }
        };
        $body=(array)(json_decode($GLOBALS['REQUEST_BODY']??'',true)?:[]);
        foreach([$_GET,$_POST,$body]as$values)$check($values);
        foreach(getallheaders()as$key=>$value)if(strtolower($key)==='x-school-id')$check(['school_id'=>$value]);
        if($resource==='users'&&in_array($method,['PUT','PATCH'],true)){
            foreach(['first_name','last_name','phone','status','avatar','password','expected_revision']as$key)if(isset($body[$key])&&!is_string($body[$key])){http_response_code(422);header('Content-Type: application/json');echo json_encode(['success'=>false,'message'=>'Invalid user field type']);exit;}
            foreach(['id','user_id','user_code','role','roles','role_id','permissions','is_admin','access_level','school_group_id','password_hash','token_version','session_version','reset_token','two_factor_secret']as$key)
                if(array_key_exists($key,$body)||array_key_exists($key,$_POST))self::deny('Sensitive user fields require a dedicated authorized operation');
        }
    }
    private static function deny(string $message):never{http_response_code(403);header('Content-Type: application/json');echo json_encode(['success'=>false,'message'=>$message,'data'=>null]);exit;}
}
