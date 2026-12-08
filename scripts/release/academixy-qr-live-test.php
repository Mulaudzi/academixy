<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
ini_set('display_errors','0');
ini_set('log_errors','0');
$private = '/home/sxndfomx/academixy-private-config';
$api = '/home/sxndfomx/public_html/api';
$stage = 'private_scope';

function qrRequest(string $path, string $token, array $headers, ?array $body = null): array {
    if (!preg_match('#\A/api/v1/schools/school_[A-Za-z0-9]{13}/(?:grants|qr(?:/academixy-live-[a-f0-9]{24})?)\z#',$path)) {
        throw new RuntimeException();
    }
    $headers[]='Authorization: Bearer '.$token;
    $headers[]='Accept: application/json';
    $handle=curl_init('https://qr.ieosuia.com'.$path);
    curl_setopt_array($handle,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,
        CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>20]);
    if ($body!==null) {
        $headers[]='Content-Type: application/json';
        curl_setopt_array($handle,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>json_encode($body,JSON_THROW_ON_ERROR)]);
    }
    curl_setopt($handle,CURLOPT_HTTPHEADER,$headers);
    $response=curl_exec($handle);
    $status=(int)curl_getinfo($handle,CURLINFO_RESPONSE_CODE);
    curl_close($handle);
    if (!is_string($response) || strlen($response)>262144) throw new RuntimeException();
    return [$status,json_decode($response,true,20,JSON_THROW_ON_ERROR)];
}

try {
    [$script,$mode,$school] = array_pad($argv,3,'');
    $requestedGrant = $argv[3] ?? '';
    if (realpath(__DIR__)!==$private || (fileperms($private)&0077)!==0 || realpath($api)!==$api
        || !in_array($mode,['issue','verify-revoked','find-owner-school'],true)
        || ($mode!=='find-owner-school' && !preg_match('/\Aschool_[A-Za-z0-9]{13}\z/',$school))
        || ($mode==='find-owner-school' && (strlen($school)>254 || !filter_var($school,FILTER_VALIDATE_EMAIL)))
        || ($mode==='verify-revoked' && !preg_match('/\A[a-f0-9]{32}\z/',$requestedGrant))
        || realpath($private.'/api.env')!==$private.'/api.env' || (fileperms($private.'/api.env')&0077)!==0) throw new RuntimeException();
    $pointer=$api.'/config/environment.path';
    if (is_link($pointer) || (is_file($pointer) && trim((string)file_get_contents($pointer))!==$private.'/api.env')) {
        throw new RuntimeException();
    }
    foreach (array_keys(getenv()) as $key) {
        if (preg_match('/\A(?:APP_|ACADEMIXY_|DB_|AUTH_|SCHOOL_AUTHORITY_QR_)/',$key)) putenv($key);
    }
    putenv('APP_ENV=production');
    require $api.'/config/db.php';
    $token=(string)getenv('ACADEMIXY_QR_PILOT_SERVICE_TOKEN');
    $client=(string)getenv('SCHOOL_AUTHORITY_QR_SERVICE_CLIENT_ID');
    if (getenv('APP_ENV')!=='production' || getenv('AUTH_ISSUER')!=='https://auth.ieosuia.com'
        || !in_array(getenv('DB_HOST'),['localhost','127.0.0.1'],true)
        || getenv('SCHOOL_AUTHORITY_QR_ENABLED')!=='true' || $client!=='academixy-qr-pilot-v1'
        || !preg_match('/\A[a-f0-9]{64}\z/',$token)) throw new RuntimeException();
    $db=getDB();
    if ($mode==='find-owner-school') {
        $stage='lookup_exact_active_owner';
        $q=$db->prepare("WITH matched AS (
                SELECT id,school_id,identity_issuer,identity_subject FROM users WHERE BINARY LOWER(email)=? AND status='active'
            ), memberships AS (
                SELECT u.id AS actor_id,u.school_id,r.role_name FROM matched u
                JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE r.role_name IN ('owner','admin')
                UNION ALL
                SELECT u.id,a.school_id,a.role_in_school FROM matched u JOIN user_school_access a ON a.user_id=u.id
                WHERE (u.school_id IS NULL OR a.school_id<>u.school_id) AND a.role_in_school IN ('owner','admin')
                    AND a.access_level<>'view' AND (a.access_expires_at IS NULL OR a.access_expires_at>NOW())
            )
            SELECT s.school_code,BINARY u.identity_issuer='https://auth.ieosuia.com' AND
                COALESCE(u.identity_subject,'')<>'' AS central_linked,MAX(m.role_name='owner') AS is_owner
            FROM memberships m JOIN matched u ON u.id=m.actor_id JOIN schools s ON s.id=m.school_id
            WHERE s.status='active'
            GROUP BY u.id,s.school_code,u.identity_issuer,u.identity_subject
            ORDER BY is_owner DESC,s.school_code LIMIT 2");
        $q->execute([strtolower($school)]);
        $rows=$q->fetchAll(PDO::FETCH_ASSOC);
        if (count($rows)===2 && (bool)$rows[0]['is_owner'] && !(bool)$rows[1]['is_owner']) array_pop($rows);
        if (count($rows)!==1 || !preg_match('/\A[A-Za-z0-9]{13}\z/', $rows[0]['school_code'])) {
            echo json_encode(['status'=>'OWNER_SCHOOL_UNRESOLVED','matches'=>count($rows)]).PHP_EOL;
            exit(1);
        }
        echo json_encode(['status'=>'OWNER_SCHOOL_FOUND','school_code'=>$rows[0]['school_code'],
            'role'=>(bool)$rows[0]['is_owner'] ? 'owner' : 'admin',
            'central_linked'=>(bool)$rows[0]['central_linked']], JSON_THROW_ON_ERROR).PHP_EOL;
        exit;
    }
    $stage='lookup_exact_school_grant';
    $q=$db->prepare('SELECT id FROM schools WHERE BINARY school_code=? AND status=\'active\'');
    $q->execute([substr($school,7)]);
    $schoolId=$q->fetchColumn();
    if (!$schoolId) throw new RuntimeException();
    $q=$db->prepare("SELECT DISTINCT grant_id, version FROM school_authority_grants WHERE school_id=? AND school_code=? AND service_client_id=?
        AND workload_id='ieosuia-qr' AND ".($mode==='issue'?'revoked_at IS NULL AND expires_at>UTC_TIMESTAMP()':'revoked_at IS NOT NULL AND grant_id=?')."
        ORDER BY version DESC LIMIT 1");
    $q->execute($mode==='issue'?[$schoolId,$school,$client]:[$schoolId,$school,$client,$requestedGrant]);
    $grant=$q->fetch(PDO::FETCH_ASSOC);
    if (!$grant) throw new RuntimeException();
    $q=$db->prepare("SELECT result_json FROM school_authority_commands WHERE school_id=?
        AND JSON_UNQUOTE(JSON_EXTRACT(result_json,'$.grant_id'))=?
        AND JSON_UNQUOTE(JSON_EXTRACT(result_json,'$.grant_version'))=?
        AND JSON_UNQUOTE(JSON_EXTRACT(result_json,'$.command'))=? ORDER BY created_at DESC LIMIT 1");
    $q->execute([$schoolId,$grant['grant_id'],(string)$grant['version'],$mode==='issue'?((int)$grant['version']===1?'issue':'rotate'):'revoke']);
    $receipt=json_decode((string)$q->fetchColumn(),true,24,JSON_THROW_ON_ERROR);
    $mirror=$receipt['qr_registry']??[];
    $path='/api/v1/schools/'.$school;
    if (($receipt['school_code']??null)!==$school || ($receipt['service_client_id']??null)!==$client
        || ($mirror['path']??null)!==$path.'/grants' || ($mirror['body']['grant_id']??null)!==$grant['grant_id']
        || ($mirror['body']['grant_version']??null)!==(int)$grant['version']
        || !preg_match('/\A[a-f0-9]{64}\z/',$mirror['idempotency_key']??'')) throw new RuntimeException();
    $id='academixy-live-'.substr(hash('sha256',$school.'|'.$grant['grant_id'].'|'.$grant['version']),0,24);
    $headers=['X-IEOSUIA-School-Grant: '.$grant['grant_id'],'X-IEOSUIA-School-Grant-Version: '.$grant['version']];
    if ($mode==='issue') {
        $stage='mirror_school_consent';
        [$registry,$ack]=qrRequest($mirror['path'],$token,['Idempotency-Key: '.$mirror['idempotency_key']],$mirror['body']);
        if (!in_array($registry,[200,201],true) || ($ack['grant']['status']??null)!=='active') throw new RuntimeException();
        $stage='issue_test_qr';
        $payload=['external_id'=>$id,'content'=>'Academixy QR live verification','format'=>'svg','size'=>256];
        [$create,$created]=qrRequest($path.'/qr',$token,[...$headers,'Idempotency-Key: '.$id],$payload);
        if (!in_array($create,[200,201],true) || ($created['resource']['external_id']??null)!==$id || empty($created['image'])) throw new RuntimeException();
        $stage='read_test_qr';
        [$read,$loaded]=qrRequest($path.'/qr/'.$id,$token,$headers);
        if ($read!==200 || ($loaded['resource']['external_id']??null)!==$id
            || ($loaded['resource']['content']??null)!==$payload['content']) throw new RuntimeException();
        echo json_encode(['status'=>'ISSUE_AND_READ_VERIFIED','school_code'=>$school,'grant_id'=>$grant['grant_id'],
            'resource'=>$id,'mirror_http'=>$registry,'issue_http'=>$create,'read_http'=>$read],JSON_THROW_ON_ERROR).PHP_EOL;
    } else {
        $stage='verify_provider_revocation';
        [$denied,$response]=qrRequest($path.'/qr/'.$id,$token,$headers);
        if ($denied!==403 || !in_array($response['error']['code']??null,
            ['school_grant_forbidden','school_grant_revoked'],true)) throw new RuntimeException();
        $stage='mirror_revocation';
        [$registry,$ack]=qrRequest($mirror['path'],$token,['Idempotency-Key: '.$mirror['idempotency_key']],$mirror['body']);
        if (!in_array($registry,[200,201],true) || ($ack['grant']['status']??null)!=='revoked') throw new RuntimeException();
        $stage='verify_read_and_issue_blocked_after_revocation';
        [$read,$readResponse]=qrRequest($path.'/qr/'.$id,$token,$headers);
        [$create,$createResponse]=qrRequest($path.'/qr',$token,[...$headers,'Idempotency-Key: '.$id],
            ['external_id'=>$id,'content'=>'Academixy QR live verification','format'=>'svg','size'=>256]);
        if ($read!==403 || $create!==403 || ($readResponse['error']['code']??null)!=='school_grant_revoked'
            || ($createResponse['error']['code']??null)!=='school_grant_revoked') throw new RuntimeException();
        echo json_encode(['status'=>'REVOCATION_VERIFIED','school_code'=>$school,'grant_id'=>$grant['grant_id'],
            'before_mirror_http'=>$denied,'mirror_http'=>$registry,'read_http'=>$read,'issue_http'=>$create],JSON_THROW_ON_ERROR).PHP_EOL;
    }
} catch (Throwable) {
    echo json_encode(['status'=>'QR_TEST_STOPPED','stage'=>$stage],JSON_THROW_ON_ERROR).PHP_EOL;
    exit(1);
}
