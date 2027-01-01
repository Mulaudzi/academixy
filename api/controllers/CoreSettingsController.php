<?php
require_once __DIR__.'/../middleware/RBACMiddleware.php';
require_once __DIR__.'/../services/ApiResponse.php';
require_once __DIR__.'/../services/RegistrationValidator.php';
require_once __DIR__.'/../services/SchoolSettingsValidator.php';
require_once __DIR__.'/../services/SchoolLogoPolicy.php';
require_once __DIR__.'/../services/UploadPathService.php';
require_once __DIR__.'/../services/ProviderDisableGuard.php';
class CoreSettingsController {
    private const CUSTOM_FIELD_ENTITIES=['student','parent','teacher','staff','class'];
    private const CUSTOM_FIELD_TYPES=['text','number','date','select','multiselect','checkbox','textarea'];
    public function school($id,$data=null) {
        $user=RBACMiddleware::requirePermission($data===null?'settings.view':'settings.update');
        if((int)$id!==(int)$user['school_id'])return ApiResponse::error('School access denied',403);
        $db=getDB();
        if($data!==null){
            if(array_key_exists('logo',$data))return ApiResponse::error('Use the dedicated school logo upload',422,['field'=>'logo']);
            if(array_key_exists('school_type',$data)&&!in_array($data['school_type'],RegistrationValidator::SCHOOL_TYPES,true))return ApiResponse::error('Invalid school type',422);
            $validation=SchoolSettingsValidator::validate($data);if($validation){$field=array_key_first($validation);return ApiResponse::error($validation[$field],422,['field'=>$field]);}
            if(($data['registration_number']??'')!==''){$q=$db->prepare('SELECT id FROM schools WHERE registration_number=? AND id<>?');$q->execute([$data['registration_number'],$id]);if($q->fetchColumn())return ApiResponse::error('School registration number is already registered',409,['field'=>'registration_number']);}
            $fields=[];$values=[];foreach(['name','email','phone','address','city','province','postal_code','school_type','registration_number','principal_name','student_count','year_founded','website']as$key)if(array_key_exists($key,$data)){$fields[]="`{$key}`=?";$values[]=$data[$key]===''?null:$data[$key];}
            $brand=[];foreach(['brand_primary'=>'primary','brand_secondary'=>'secondary','brand_accent'=>'accent']as$key=>$name)if(array_key_exists($key,$data)){if(!preg_match('/^#[0-9a-f]{6}$/i',(string)$data[$key]))return ApiResponse::error('Invalid '.$key,422);$brand[$name]=strtolower($data[$key]);}
            if (array_key_exists('brand_mode',$data)) {
                if (!in_array($data['brand_mode'], ['academixy','school','logo'],true)) return ApiResponse::error('Choose a valid workspace colour setting',422);
                $brand['mode']=$data['brand_mode'];
            }
            if ($brand && !self::canBrand($user)) return ApiResponse::error('School branding requires administrator access',403);
            $checkins=[];
            foreach (['low_mark'=>[0,100],'absences'=>[1,30]] as $key=>[$min,$max]) {
                if (!array_key_exists('checkin_'.$key,$data)) continue;
                if (!self::canBrand($user)) return ApiResponse::error('Administrator access required',403);
                $value=filter_var($data['checkin_'.$key],FILTER_VALIDATE_INT);
                if ($value===false || $value<$min || $value>$max) return ApiResponse::error('Invalid check-in threshold',422);
                $checkins[$key]=$value;
            }
            $capabilities=[];foreach(['parents','health','discipline','transport','alumni']as$name){$key='capability_'.$name;if(array_key_exists($key,$data)){if(!in_array($data[$key],[true,false,0,1,'0','1'],true))return ApiResponse::error('Invalid '.$key,422);$capabilities[$name]=(bool)(int)$data[$key];}}
            $db->beginTransaction();
            try {
                if($brand||$capabilities||$checkins){
                    $q=$db->prepare('SELECT settings FROM schools WHERE id=? FOR UPDATE');
                    $q->execute([$id]);
                    $settings=json_decode($q->fetchColumn()?:'{}',true);
                    if ($brand) {
                        $before=$settings['branding']??[];
                        $settings['branding']=array_merge($before,$brand);
                        if ($before !== $settings['branding']) self::auditBrand($db,$user,'school_colours_updated');
                    }
                    if ($checkins) {
                        $current=array_replace(['low_mark'=>40,'absences'=>3],$settings['checkins']??[]);
                        $next=array_replace($current,$checkins);
                        if ($current!==$next) $settings['checkins']=$next;
                    }
                    if($capabilities)$settings['capabilities']=array_merge($settings['capabilities']??[],$capabilities);
                    $fields[]='settings=?';
                    $values[]=json_encode($settings,JSON_THROW_ON_ERROR);
                }
                if($fields){$values[]=$id;$db->prepare('UPDATE schools SET '.implode(',',$fields).' WHERE id=?')->execute($values);}
                $db->commit();
            } catch(Throwable $e) {
                if($db->inTransaction())$db->rollBack();
                throw $e;
            }}
        $q=$db->prepare('SELECT * FROM schools WHERE id=?');$q->execute([$id]);$school=$q->fetch();$settings=json_decode($school['settings']?:'{}',true);$school['checkin_low_mark']=$settings['checkins']['low_mark']??40;
        $school['checkin_absences']=$settings['checkins']['absences']??3;
        foreach(($settings['branding']??[])as$key=>$value)$school['brand_'.$key]=$value;foreach(($settings['capabilities']??[])as$key=>$value)$school['capability_'.$key]=(bool)$value;return ApiResponse::success($school);
    }
    public function readiness($id): array {
        $actor=RBACMiddleware::requirePermission('settings.view');if((int)$id!==(int)$actor['school_id'])return ApiResponse::error('School access denied',403);
        $tables=['users','students','teachers','parents','staff','classes','subjects','admissions','opportunities','message_templates','contacts','chat_threads'];
        $parts=[];$values=[];foreach($tables as$table){$parts[]="SELECT '{$table}' AS resource,COUNT(*) AS count FROM `{$table}` WHERE school_id=?";$values[]=(int)$actor['school_id'];}
        $query=getDB()->prepare(implode(' UNION ALL ',$parts));$query->execute($values);$counts=array_fill_keys($tables,0);foreach($query->fetchAll(PDO::FETCH_ASSOC)as$row)$counts[$row['resource']]=(int)$row['count'];
        return ApiResponse::success(['counts'=>$counts,'delivery'=>ProviderDisableGuard::deliveryReadiness()]);
    }
    public function uploadLogo($id,$data) {
        $actor=RBACMiddleware::requirePermission('settings.update');
        if((int)$id!==(int)$actor['school_id'])return ApiResponse::error('School access denied',403);
        if (!self::canBrand($actor)) return ApiResponse::error('School branding requires administrator access',403);
        try{$logo=SchoolLogoPolicy::inspect($_FILES['file']??[]);}catch(LengthException $error){return ApiResponse::error($error->getMessage(),413);}catch(InvalidArgumentException|DomainException $error){return ApiResponse::error($error->getMessage(),422);}
        $source=@imagecreatefromstring(file_get_contents($logo['path']));
        if(!$source)return ApiResponse::error('School logo cannot be decoded',422);
        $scale=min(1,SchoolLogoPolicy::OUTPUT_DIMENSION/$logo['width'],SchoolLogoPolicy::OUTPUT_DIMENSION/$logo['height']);$width=max(1,(int)round($logo['width']*$scale));$height=max(1,(int)round($logo['height']*$scale));
        $image=imagecreatetruecolor($width,$height);imagealphablending($image,false);imagesavealpha($image,true);$transparent=imagecolorallocatealpha($image,0,0,0,127);imagefilledrectangle($image,0,0,$width,$height,$transparent);imagecopyresampled($image,$source,0,0,0,0,$width,$height,$logo['width'],$logo['height']);imagedestroy($source);
        $db=getDB();$paths=new UploadPathService($db);$newPath=null;$oldPath=null;$commitAttempted=false;
        try{
            if($db->inTransaction())throw new RuntimeException('School logo upload requires its own transaction');
            $db->beginTransaction();$q=$db->prepare('SELECT logo FROM schools WHERE id=? FOR UPDATE');$q->execute([$id]);$oldUrl=$q->fetchColumn();if($oldUrl===false){$db->rollBack();return ApiResponse::error('School not found',404);}
            $old=$this->managedLogo($db,(int)$id,(string)$oldUrl,true);
            $directory=$paths->getUploadPath($id,'school',$id,'branding');$paths->ensureDirectoryExists($directory);$filename='school_logo_'.bin2hex(random_bytes(16)).'.png';$newPath=$directory.DIRECTORY_SEPARATOR.$filename;
            if(!imagepng($image,$newPath,6))throw new RuntimeException('School logo encoding failed');chmod($newPath,0600);$size=filesize($newPath);$relative=$paths->getRelativePath($directory,$filename);
            $quota=$paths->getUploadQuota($actor['user_id']);if($quota['total_uploaded_mb']*1048576-(int)($old['file_size']??0)+$size>500*1048576){$db->rollBack();unlink($newPath);$newPath=null;return ApiResponse::error('Upload quota exceeded',413);}
            $paths->saveFileMetadata($id,$actor['user_id'],'school',$id,'branding','school-logo.png',$relative,$size,'image/png','public');$fileId=(int)$db->lastInsertId();$url='/api/branding/schools/'.(int)$id.'/logo/'.$fileId;
            $db->prepare('UPDATE schools SET logo=?,updated_at=NOW() WHERE id=?')->execute([$url,$id]);
            if($old){$db->prepare('UPDATE uploaded_files SET deleted_at=NOW() WHERE id=? AND school_id=?')->execute([$old['id'],$id]);$oldPath=$paths->resolveStoredFile($old['file_path']);}
            self::auditBrand($db,$actor,'school_logo_uploaded');
            $paths->logFileAccess($fileId,$actor['user_id'],$id,'school_logo_uploaded',$_SERVER['REMOTE_ADDR']??null,$_SERVER['HTTP_USER_AGENT']??null);
            $commitAttempted=true;if(!$db->commit())throw new RuntimeException('School logo commit was not confirmed');$newPath=null;if($oldPath&&!@unlink($oldPath))error_log('Obsolete managed school logo could not be removed');
            return ApiResponse::success(['url'=>$url,'width'=>$width,'height'=>$height,'size'=>$size],'School logo saved',201);
        }catch(Throwable $error){$rolledBack=false;try{if($db->inTransaction())$rolledBack=$db->rollBack();}catch(Throwable $rollbackError){error_log('School logo rollback could not be confirmed');}$uncertain=$commitAttempted||($newPath!==null&&!$rolledBack);if($newPath&&!$commitAttempted&&$rolledBack&&is_file($newPath)&&!@unlink($newPath))$uncertain=true;if($uncertain){error_log('School logo outcome could not be confirmed; bytes retained');return ApiResponse::error('We could not confirm whether the school logo was saved. Reload branding before trying again.',503,['outcome'=>'OUTCOME_UNKNOWN']);}error_log('School logo could not be saved');return ApiResponse::error('School logo could not be saved',500);
        }finally{imagedestroy($image);}
    }
    public function deleteLogo($id) {
        $actor=RBACMiddleware::requirePermission('settings.update');
        if((int)$id!==(int)$actor['school_id'])return ApiResponse::error('School access denied',403);
        if (!self::canBrand($actor)) return ApiResponse::error('School branding requires administrator access',403);
        $db=getDB();$paths=new UploadPathService($db);$oldPath=null;$commitAttempted=false;
        try{if($db->inTransaction())throw new RuntimeException('School logo removal requires its own transaction');$db->beginTransaction();$q=$db->prepare('SELECT logo FROM schools WHERE id=? FOR UPDATE');$q->execute([$id]);$oldUrl=$q->fetchColumn();if($oldUrl===false){$db->rollBack();return ApiResponse::error('School not found',404);}$old=$this->managedLogo($db,(int)$id,(string)$oldUrl,true);$db->prepare('UPDATE schools SET logo=NULL,updated_at=NOW() WHERE id=?')->execute([$id]);if($old){$db->prepare('UPDATE uploaded_files SET deleted_at=NOW() WHERE id=? AND school_id=?')->execute([$old['id'],$id]);$oldPath=$paths->resolveStoredFile($old['file_path']);}if($oldUrl)self::auditBrand($db,$actor,'school_logo_removed');$commitAttempted=true;if(!$db->commit())throw new RuntimeException('School logo removal commit was not confirmed');if($oldPath&&!@unlink($oldPath))error_log('Removed managed school logo bytes could not be deleted');return ApiResponse::success(['url'=>null],'School logo removed');}catch(Throwable $error){try{if($db->inTransaction())$db->rollBack();}catch(Throwable $rollbackError){error_log('School logo removal rollback could not be confirmed');}if($commitAttempted){error_log('School logo removal outcome could not be confirmed; bytes retained');return ApiResponse::error('We could not confirm whether the school logo was removed. Reload branding before trying again.',503,['outcome'=>'OUTCOME_UNKNOWN']);}error_log('School logo could not be removed');return ApiResponse::error('School logo could not be removed',500);}
    }
    private static function canBrand(array $actor): bool
    {
        return in_array($actor['role'] ?? '', ['admin','owner'], true);
    }

    private static function auditBrand(PDO $db,array $actor,string $action): void
    {
        $db->prepare("INSERT INTO audit_logs(school_id,user_id,action_type,action,entity_type,entity_id)
            VALUES(?,?,'update',?,'school',?)")->execute([$actor['school_id'],$actor['user_id'],$action,$actor['school_id']]);
    }

    public function logo($id,$fileId) {
        if(!ctype_digit((string)$id)||!ctype_digit((string)$fileId)){http_response_code(404);exit;}$db=getDB();$url='/api/branding/schools/'.(int)$id.'/logo/'.(int)$fileId;$q=$db->prepare("SELECT f.* FROM uploaded_files f JOIN schools s ON s.id=f.entity_id AND s.logo=? WHERE f.id=? AND f.school_id=? AND f.entity_type='school' AND f.entity_id=? AND f.file_category='branding' AND f.access_level='public' AND f.mime_type='image/png' AND f.deleted_at IS NULL");$q->execute([$url,$fileId,$id,$id]);$file=$q->fetch(PDO::FETCH_ASSOC);if(!$file){http_response_code(404);exit;}$path=(new UploadPathService($db))->resolveStoredFile($file['file_path']);if(!$path){http_response_code(404);exit;}while(ob_get_level()>0)ob_end_clean();header('Content-Type: image/png');header('Content-Length: '.filesize($path));header('Content-Disposition: inline; filename="school-logo.png"');header('X-Content-Type-Options: nosniff');header("Content-Security-Policy: default-src 'none'; sandbox");header('Cross-Origin-Resource-Policy: same-site');header('Cache-Control: public, max-age=31536000, immutable');readfile($path);exit;
    }
    private function managedLogo(PDO $db,int $schoolId,string $url,bool $lock=false): array|false {
        if(!preg_match('#^/api/branding/schools/'.preg_quote((string)$schoolId,'#').'/logo/([0-9]+)$#D',$url,$match))return false;$sql="SELECT * FROM uploaded_files WHERE id=? AND school_id=? AND entity_type='school' AND entity_id=? AND file_category='branding' AND access_level='public' AND mime_type='image/png' AND deleted_at IS NULL".($lock?' FOR UPDATE':'');$q=$db->prepare($sql);$q->execute([$match[1],$schoolId,$schoolId]);return $q->fetch(PDO::FETCH_ASSOC);
    }
    public function security($id,$data=null) {
        $user=RBACMiddleware::requirePermission($data===null?'settings.view':'settings.update');
        if((int)$id!==(int)$user['school_id'])return ApiResponse::error('School access denied',403);
        $db=getDB();$q=$db->prepare("SELECT setting_value FROM system_settings WHERE school_id=? AND setting_key='security' ORDER BY id DESC LIMIT 1");$q->execute([$id]);$saved=$q->fetchColumn();
        $settings=$saved?json_decode($saved,true):['session_timeout'=>1440,'password_min_length'=>8];
        if($data!==null){
            // Store only policies that are actually enforced. MFA and IP allowlisting are not implemented.
            foreach($data as$key=>$value)if(!in_array($key,['session_timeout','password_min_length','school_id'],true))return ApiResponse::error('Unsupported security policy: '.$key,422);
            foreach(['session_timeout'=>[5,1440],'password_min_length'=>[8,128]]as$key=>[$min,$max])if(isset($data[$key])){if(!is_numeric($data[$key])||$data[$key]<$min||$data[$key]>$max)return ApiResponse::error('Invalid '.$key,422);$settings[$key]=(int)$data[$key];}
            $db->beginTransaction();try{$db->prepare("DELETE FROM system_settings WHERE school_id=? AND setting_key='security'")->execute([$id]);$db->prepare("INSERT INTO system_settings(school_id,setting_key,setting_value,setting_type) VALUES(?,'security',?,'json')")->execute([$id,json_encode($settings)]);$db->commit();}finally{if($db->inTransaction())$db->rollBack();}
        }
        return ApiResponse::success($settings);
    }
    public function customFields($schoolId): array {
        $actor=RBACMiddleware::requirePermission('settings.view');
        if((int)$schoolId!==(int)$actor['school_id'])return ApiResponse::error('School access denied',403);
        $q=getDB()->prepare('SELECT id,entity_type,field_name,field_label,field_type,options,is_required,display_order,is_active,created_at FROM custom_fields WHERE school_id=? AND is_active=1 ORDER BY entity_type,display_order,id');
        $q->execute([(int)$actor['school_id']]);$rows=$q->fetchAll(PDO::FETCH_ASSOC);
        foreach($rows as &$row){$row['options']=$row['options']===null?[]:(json_decode($row['options'],true)?:[]);$row['is_required']=(bool)$row['is_required'];$row['is_active']=(bool)$row['is_active'];$row['display_order']=(int)$row['display_order'];}
        return ApiResponse::success($rows);
    }
    public function createCustomField(array $data): array {
        $actor=RBACMiddleware::requirePermission('settings.update');$validation=$this->customFieldData($data,false);if(isset($validation['error']))return $validation['error'];$value=$validation['data'];$db=getDB();
        try{$db->beginTransaction();$q=$db->prepare('INSERT INTO custom_fields(school_id,entity_type,field_name,field_label,field_type,options,is_required,display_order,is_active) VALUES(?,?,?,?,?,?,?,?,1)');$q->execute([(int)$actor['school_id'],$value['entity_type'],$value['field_name'],$value['field_label'],$value['field_type'],$value['options'],(int)$value['is_required'],$value['display_order']]);$id=(int)$db->lastInsertId();$db->commit();return ApiResponse::success(['id'=>$id],'Custom field created',201);}catch(PDOException $error){if($db->inTransaction())$db->rollBack();if($error->getCode()==='23000')return ApiResponse::error('A field with this name already exists for the selected record type',409);throw $error;}
    }
    public function updateCustomField($id,array $data): array {
        $actor=RBACMiddleware::requirePermission('settings.update');if(!ctype_digit((string)$id))return ApiResponse::error('Custom field not found',404);$validation=$this->customFieldData($data,true);if(isset($validation['error']))return $validation['error'];$value=$validation['data'];if(!$value)return ApiResponse::error('No valid fields to update',422);$db=getDB();$fields=[];$bindings=[];foreach($value as$key=>$item){$fields[]="`{$key}`=?";$bindings[]=$item;}$bindings[]=(int)$id;$bindings[]=(int)$actor['school_id'];$q=$db->prepare('UPDATE custom_fields SET '.implode(',',$fields).' WHERE id=? AND school_id=? AND is_active=1');$q->execute($bindings);return $q->rowCount()?ApiResponse::success(['id'=>(int)$id],'Custom field updated'):ApiResponse::error('Custom field not found',404);
    }
    public function deleteCustomField($id): array {
        $actor=RBACMiddleware::requirePermission('settings.update');if(!ctype_digit((string)$id))return ApiResponse::error('Custom field not found',404);$q=getDB()->prepare('UPDATE custom_fields SET is_active=0 WHERE id=? AND school_id=? AND is_active=1');$q->execute([(int)$id,(int)$actor['school_id']]);return $q->rowCount()?ApiResponse::success(null,'Custom field archived'):ApiResponse::error('Custom field not found',404);
    }
    private function customFieldData(array $data,bool $partial): array {
        $allowed=['entity_type','field_name','field_label','field_type','options','is_required','display_order'];foreach($data as$key=>$value)if(!in_array($key,$allowed,true)&&$key!=='school_id')return ['error'=>ApiResponse::error('Unsupported custom field property: '.$key,422)];$result=[];
        foreach(['entity_type','field_name','field_label','field_type']as$key)if(!$partial&&!array_key_exists($key,$data))return ['error'=>ApiResponse::error($key.' is required',422,['field'=>$key])];
        if(array_key_exists('entity_type',$data)){if(!is_string($data['entity_type'])||!in_array($data['entity_type'],self::CUSTOM_FIELD_ENTITIES,true))return ['error'=>ApiResponse::error('Invalid entity type',422,['field'=>'entity_type'])];$result['entity_type']=$data['entity_type'];}
        if(array_key_exists('field_name',$data)){if(!is_string($data['field_name'])||!preg_match('/^[a-z][a-z0-9_]{0,99}$/',$data['field_name']))return ['error'=>ApiResponse::error('Field name must use lowercase letters, numbers and underscores',422,['field'=>'field_name'])];$result['field_name']=$data['field_name'];}
        if(array_key_exists('field_label',$data)){if(!is_string($data['field_label'])||trim($data['field_label'])===''||mb_strlen(trim($data['field_label']))>255)return ['error'=>ApiResponse::error('Field label must be between 1 and 255 characters',422,['field'=>'field_label'])];$result['field_label']=trim($data['field_label']);}
        if(array_key_exists('field_type',$data)){if(!is_string($data['field_type'])||!in_array($data['field_type'],self::CUSTOM_FIELD_TYPES,true))return ['error'=>ApiResponse::error('Invalid field type',422,['field'=>'field_type'])];$result['field_type']=$data['field_type'];}
        if(array_key_exists('options',$data)){if(!is_array($data['options'])||count($data['options'])>100)return ['error'=>ApiResponse::error('Options must be a list with at most 100 values',422,['field'=>'options'])];$options=[];foreach($data['options']as$option){if(!is_string($option)||trim($option)===''||mb_strlen(trim($option))>100)return ['error'=>ApiResponse::error('Each option must be between 1 and 100 characters',422,['field'=>'options'])];$options[]=trim($option);}if(count(array_unique($options))!==count($options))return ['error'=>ApiResponse::error('Options must be unique',422,['field'=>'options'])];$result['options']=$options?json_encode($options,JSON_THROW_ON_ERROR):null;}
        if(array_key_exists('is_required',$data)){if(!in_array($data['is_required'],[true,false,0,1,'0','1'],true))return ['error'=>ApiResponse::error('Invalid required value',422,['field'=>'is_required'])];$result['is_required']=(bool)(int)$data['is_required'];}
        if(array_key_exists('display_order',$data)){if(filter_var($data['display_order'],FILTER_VALIDATE_INT)===false||(int)$data['display_order']<0||(int)$data['display_order']>10000)return ['error'=>ApiResponse::error('Display order must be between 0 and 10000',422,['field'=>'display_order'])];$result['display_order']=(int)$data['display_order'];}
        if(!$partial){$result['options']=$result['options']??null;$result['is_required']=$result['is_required']??false;$result['display_order']=$result['display_order']??0;}
        return ['data'=>$result];
    }
}
