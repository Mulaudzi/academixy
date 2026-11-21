<?php
if (PHP_SAPI!=='cli' || getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1' || getenv('ACADEMIXY_ROOT')!=='/opt/academixy') exit(1);
require '/opt/academixy/api/config/db.php';
require '/opt/academixy/api/services/UploadPathService.php';
$db=getDB();
if ($db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint') exit(1);
$accounts=json_decode(file_get_contents('/runtime/test-accounts.json'),true);
$fixture=json_decode(file_get_contents('/runtime/security-fixtures.json'),true);
$admin=array_values(array_filter($accounts,fn($a)=>$a['role']==='admin'))[0];
$bucket='/runtime/rate-limit/'.md5('auth/login:127.0.0.1:'.hash('sha256',strtolower($admin['email']))).'.json';
while (is_file($bucket)) {
    $rate=json_decode(file_get_contents($bucket),true);
    if (($rate['reset_at']??0)<=time() || ($rate['count']??0)<15) break;
    echo "Waiting for the unchanged synthetic login limiter.\n";sleep(30);
}
$results=[];$base='http://127.0.0.1:8095/api';
function req($method,$path,$token=null,$data=null) {
    global $base;
    $ch=curl_init($base.$path);$headers=[];
    if ($token) $headers[]='Authorization: Bearer '.$token;
    curl_setopt_array($ch,[CURLOPT_CUSTOMREQUEST=>$method,CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>15]);
    if ($data!==null) {
        if (is_array($data) && isset($data['file']) && $data['file'] instanceof CURLFile) curl_setopt($ch,CURLOPT_POSTFIELDS,$data);
        else { $headers[]='Content-Type: application/json';curl_setopt($ch,CURLOPT_POSTFIELDS,json_encode($data)); }
    }
    curl_setopt($ch,CURLOPT_HTTPHEADER,$headers);$body=curl_exec($ch);$status=curl_getinfo($ch,CURLINFO_HTTP_CODE);curl_close($ch);
    return ['status'=>$status,'body'=>$body,'json'=>json_decode($body,true)];
}
function expect($actual,$expected) { if ($actual!==$expected) throw new RuntimeException('Expected '.json_encode($expected).', got '.json_encode($actual)); }
function test($name,$fn) { global $results;try {$fn();$results[]=['name'=>$name,'status'=>'PASS'];echo "PASS $name\n";}catch(Throwable $e){$results[]=['name'=>$name,'status'=>'FAIL','message'=>$e->getMessage()];echo "FAIL $name: ".$e->getMessage()."\n";} }
$login=req('POST','/auth/login',null,$admin);expect($login['status'],200);$token=$login['json']['data']['token'];
$other=req('POST','/auth/login',null,$fixture['otherAdmin']);expect($other['status'],200);$foreign=$other['json']['data']['token'];
$config='/opt/academixy/api/.env.local';$original=file_get_contents($config);$tmp=tempnam('/tmp','checkpoint-storage-');$content="Synthetic exact bytes\n".bin2hex(random_bytes(32));file_put_contents($tmp,$content);
try {
    foreach (['configured','default'] as $mode) {
        $configuration=$mode==='default'?preg_replace('/^PRIVATE_UPLOAD_PATH=.*\R?/m','',$original):$original;
        file_put_contents($config,$configuration);
        $uploaded=req('POST','/uploads/file',$token,['entity_type'=>'student','entity_id'=>$fixture['student'],'access_level'=>'private','file'=>new CURLFile($tmp,'text/plain','synthetic.txt')]);
        test($mode.' upload accepted',fn()=>expect($uploaded['status'],201));
        if ($uploaded['status']!==201) continue;
        $url=$uploaded['json']['data']['url'];$id=(int)basename($url);$q=$db->prepare('SELECT file_path FROM uploaded_files WHERE id=?');$q->execute([$id]);$path=$q->fetchColumn();$route=substr($url,4);
        test($mode.' uses the selected canonical root',fn()=>expect(str_starts_with($path,$mode==='default'?'/opt/academixy/storage/private-uploads/':'/private/uploads/'),true));
        $root=$mode==='default'?'/opt/academixy/storage/private-uploads':'/private/uploads';
        putenv('PRIVATE_UPLOAD_PATH='.$root);$service=new UploadPathService($db);
        $outside='/tmp/checkpoint-outside-'.bin2hex(random_bytes(6));mkdir($outside,0700);
        $parentLink=$root.'/checkpoint-parent-'.bin2hex(random_bytes(6));symlink($outside,$parentLink);
        try {
            test($mode.' upload directory symlink escape refused before mkdir',function()use($service,$parentLink,$outside){
                $denied=false;try{$service->ensureDirectoryExists($parentLink.'/uncreated');}catch(DomainException $e){$denied=true;}
                expect($denied,true);expect(file_exists($outside.'/uncreated'),false);
            });
        } finally {unlink($parentLink);rmdir($outside);}
        test($mode.' exact-byte authorized download',function()use($route,$token,$content){$r=req('GET',$route,$token);expect($r['status'],200);expect($r['body'],$content);});
        test($mode.' anonymous denial',fn()=>expect(req('GET',$route)['status'],401));
        test($mode.' foreign-school hidden file',fn()=>expect(req('GET',$route,$foreign)['status'],404));
        foreach (['absolute escape'=>'/etc/passwd','traversal'=>dirname($path).'/../'.basename($path),'missing'=>dirname($path).'/missing-checkpoint-file'] as $case=>$tampered) {
            try {
                $db->prepare('UPDATE uploaded_files SET file_path=? WHERE id=?')->execute([$tampered,$id]);
                test($mode.' '.$case.' download protection',fn()=>expect(req('GET',$route,$token)['status'],$case==='missing'?404:403));
            } finally { $db->prepare('UPDATE uploaded_files SET file_path=? WHERE id=?')->execute([$path,$id]); }
        }
        $link=dirname($path).'/checkpoint-link';symlink('/etc/passwd',$link);
        try {
            $db->prepare('UPDATE uploaded_files SET file_path=? WHERE id=?')->execute([$link,$id]);
            test($mode.' symlink download escape denied',fn()=>expect(req('GET',$route,$token)['status'],403));
            test($mode.' symlink deletion escape denied',fn()=>expect(req('DELETE','/uploads/'.$id,$token)['status'],403));
        } finally { $db->prepare('UPDATE uploaded_files SET file_path=? WHERE id=?')->execute([$path,$id]);unlink($link); }
        test($mode.' authorized soft-delete',fn()=>expect(req('DELETE','/uploads/'.$id,$token)['status'],200));
        test($mode.' deleted document unavailable',fn()=>expect(req('GET',$route,$token)['status'],404));
        if ($mode==='default') unlink($path);
    }
    foreach (['unavailable'=>'/tmp/checkpoint-not-existing-storage','frontend public'=>'/var/www/html','API public alias'=>'/opt/academixy/api'] as $case=>$root) {
        file_put_contents($config,preg_replace('/^PRIVATE_UPLOAD_PATH=.*$/m','PRIVATE_UPLOAD_PATH='.$root,$original));
        test($case.' storage fails closed without path leak',function()use($token,$root){$r=req('GET','/uploads/user',$token);expect($r['status'],503);if(str_contains($r['body'],$root))throw new RuntimeException('Private path leaked');});
    }
} finally {file_put_contents($config,$original);unlink($tmp);}
file_put_contents('/runtime/checkpoint-2a-storage.json',json_encode(['scope'=>'Real Apache HTTP + MariaDB, configured/default roots and adversarial file metadata; only generated container env changed and restored','results'=>$results],JSON_PRETTY_PRINT));
exit(count(array_filter($results,fn($r)=>$r['status']==='FAIL'))?1:0);
