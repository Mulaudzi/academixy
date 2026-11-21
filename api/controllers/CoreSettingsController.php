<?php
require_once __DIR__.'/../middleware/RBACMiddleware.php';
require_once __DIR__.'/../services/ApiResponse.php';
require_once __DIR__.'/../services/RegistrationValidator.php';
require_once __DIR__.'/../services/SchoolSettingsValidator.php';
class CoreSettingsController {
    public function school($id,$data=null) {
        $user=RBACMiddleware::requirePermission($data===null?'settings.view':'settings.update');
        if((int)$id!==(int)$user['school_id'])return ApiResponse::error('School access denied',403);
        $db=getDB();
        if($data!==null){
            if(array_key_exists('school_type',$data)&&!in_array($data['school_type'],RegistrationValidator::SCHOOL_TYPES,true))return ApiResponse::error('Invalid school type',422);
            $validation=SchoolSettingsValidator::validate($data);if($validation){$field=array_key_first($validation);return ApiResponse::error($validation[$field],422,['field'=>$field]);}
            if(($data['registration_number']??'')!==''){$q=$db->prepare('SELECT id FROM schools WHERE registration_number=? AND id<>?');$q->execute([$data['registration_number'],$id]);if($q->fetchColumn())return ApiResponse::error('School registration number is already registered',409,['field'=>'registration_number']);}
            $fields=[];$values=[];foreach(['name','email','phone','address','city','province','postal_code','logo','school_type','registration_number','principal_name','student_count','year_founded','website']as$key)if(array_key_exists($key,$data)){$fields[]="`{$key}`=?";$values[]=$data[$key]===''?null:$data[$key];}
            $brand=[];foreach(['brand_primary'=>'primary','brand_secondary'=>'secondary','brand_accent'=>'accent']as$key=>$name)if(array_key_exists($key,$data)){if(!preg_match('/^#[0-9a-f]{6}$/i',(string)$data[$key]))return ApiResponse::error('Invalid '.$key,422);$brand[$name]=strtolower($data[$key]);}
            $capabilities=[];foreach(['parents','health','discipline','transport','alumni']as$name){$key='capability_'.$name;if(array_key_exists($key,$data)){if(!in_array($data[$key],[true,false,0,1,'0','1'],true))return ApiResponse::error('Invalid '.$key,422);$capabilities[$name]=(bool)(int)$data[$key];}}
            $db->beginTransaction();
            try {
                if($brand||$capabilities){$q=$db->prepare('SELECT settings FROM schools WHERE id=? FOR UPDATE');$q->execute([$id]);$settings=json_decode($q->fetchColumn()?:'{}',true);if($brand)$settings['branding']=array_merge($settings['branding']??[],$brand);if($capabilities)$settings['capabilities']=array_merge($settings['capabilities']??[],$capabilities);$fields[]='settings=?';$values[]=json_encode($settings,JSON_THROW_ON_ERROR);}
                if($fields){$values[]=$id;$db->prepare('UPDATE schools SET '.implode(',',$fields).' WHERE id=?')->execute($values);}
                $db->commit();
            } catch(Throwable $e) {
                if($db->inTransaction())$db->rollBack();
                throw $e;
            }}
        $q=$db->prepare('SELECT * FROM schools WHERE id=?');$q->execute([$id]);$school=$q->fetch();$settings=json_decode($school['settings']?:'{}',true);foreach(($settings['branding']??[])as$key=>$value)$school['brand_'.$key]=$value;foreach(($settings['capabilities']??[])as$key=>$value)$school['capability_'.$key]=(bool)$value;return ApiResponse::success($school);
    }
    public function security($id,$data=null) {
        $user=RBACMiddleware::requirePermission($data===null?'settings.view':'settings.update');
        if((int)$id!==(int)$user['school_id'])return ApiResponse::error('School access denied',403);
        $db=getDB();$q=$db->prepare("SELECT setting_value FROM system_settings WHERE school_id=? AND setting_key='security' ORDER BY id DESC LIMIT 1");$q->execute([$id]);$saved=$q->fetchColumn();
        $settings=$saved?json_decode($saved,true):['session_timeout'=>1440,'password_min_length'=>10];
        if($data!==null){
            // Store only policies that are actually enforced. MFA and IP allowlisting are not implemented.
            foreach($data as$key=>$value)if(!in_array($key,['session_timeout','password_min_length','school_id'],true))return ApiResponse::error('Unsupported security policy: '.$key,422);
            foreach(['session_timeout'=>[5,1440],'password_min_length'=>[10,128]]as$key=>[$min,$max])if(isset($data[$key])){if(!is_numeric($data[$key])||$data[$key]<$min||$data[$key]>$max)return ApiResponse::error('Invalid '.$key,422);$settings[$key]=(int)$data[$key];}
            $db->beginTransaction();try{$db->prepare("DELETE FROM system_settings WHERE school_id=? AND setting_key='security'")->execute([$id]);$db->prepare("INSERT INTO system_settings(school_id,setting_key,setting_value,setting_type) VALUES(?,'security',?,'json')")->execute([$id,json_encode($settings)]);$db->commit();}finally{if($db->inTransaction())$db->rollBack();}
        }
        return ApiResponse::success($settings);
    }
}
