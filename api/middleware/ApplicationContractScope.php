<?php
require_once __DIR__.'/RBACMiddleware.php';
require_once __DIR__.'/../config/db.php';
/** Validate raw caller authority before code conversion; CoreScope remains the record boundary. */
class ApplicationContractScope {
    public static function enforce(string $method, string $uri): void {
        $parts=explode('/',$uri); $resource=$parts[0];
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
