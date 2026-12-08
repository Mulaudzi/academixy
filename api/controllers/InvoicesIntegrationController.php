<?php
declare(strict_types=1);

require_once __DIR__.'/../config/db.php';
require_once __DIR__.'/../config/config.php';
require_once __DIR__.'/../middleware/AuthMiddleware.php';
require_once __DIR__.'/../services/ApiResponse.php';
require_once __DIR__.'/../services/IntegrationCipher.php';
require_once __DIR__.'/../services/InvoicesIntegrationClient.php';

final class InvoicesIntegrationController
{
    private const SCOPES = ['invoices.profile.read','invoices.documents.read'];

    public function start(array $params): array
    {
        if (!$this->enabled()) return ApiResponse::error('Invoices integration is not enabled', 503);
        $actor = $this->actor();
        $idempotencyKey = $this->idempotencyKey();
        $returnPath = $this->returnPath((string)($params['return_path'] ?? '/settings'));
        $externalOrganization = 'school_'.$actor['school_code'];
        $pilotFields = $this->pilotFields($actor);
        if ($pilotFields === null) return ApiResponse::error('A current IEOSUIA customer identity is required', 403);
        $callback = $this->callbackUri();
        $fingerprint = $this->startFingerprint($actor, $returnPath, $callback, $pilotFields);
        $db = getDB();
        $db->beginTransaction();
        try {
            $select = $db->prepare('SELECT *,UNIX_TIMESTAMP(expires_at) expires_epoch FROM invoice_integration_pending WHERE school_id=? AND user_id=? AND idempotency_key=? FOR UPDATE');
            $select->execute([$actor['school_id'],$actor['user_id'],$idempotencyKey]);
            $pending = $select->fetch(PDO::FETCH_ASSOC);
            if ($pending && !hash_equals((string)$pending['request_fingerprint'], $fingerprint)) {
                $db->rollBack();
                return ApiResponse::error('Idempotency-Key was already used with different integration details', 409);
            }
            if ($pending && $pending['status'] === 'PENDING' && !empty($pending['provider_authorization_url']) && (int)$pending['expires_epoch'] > time()) {
                $db->commit();
                return ApiResponse::success($this->startResponse($pending), 'Invoices authorization already started');
            }
            if ($pending && (int)$pending['expires_epoch'] <= time()) {
                $db->prepare("UPDATE invoice_integration_pending SET status='FAILED',state_ciphertext=NULL,verifier_ciphertext=NULL,terminal_at=NOW(),updated_at=NOW() WHERE id=?")->execute([$pending['id']]);
                $db->commit();
                return ApiResponse::error('This integration request expired; start again with a new Idempotency-Key', 410);
            }
            if ($pending && $pending['status'] !== 'PENDING') {
                $db->rollBack();
                return ApiResponse::error('This integration request is no longer reusable', 409);
            }
            if (!$pending) {
                $state = $this->opaque(32);
                $verifier = $this->opaque(64);
                $cipher = new IntegrationCipher();
                $insert = $db->prepare("INSERT INTO invoice_integration_pending
                    (state_hash,state_ciphertext,school_id,user_id,idempotency_key,request_fingerprint,verifier_ciphertext,scopes_json,external_organization,identity_issuer,identity_account_type,identity_subject,return_path,status,expires_at)
                    VALUES(?,?,?,?,?,?,?,?,?,?,'customer',?,?, 'PENDING',DATE_ADD(NOW(),INTERVAL 10 MINUTE))");
                $insert->execute([hash('sha256',$state),$cipher->encrypt($state,'invoice-state:'.$idempotencyKey),$actor['school_id'],$actor['user_id'],$idempotencyKey,$fingerprint,$cipher->encrypt($verifier,'invoice-pkce:'.$state),json_encode(self::SCOPES),$externalOrganization,$actor['identity_issuer'],$actor['identity_subject'],$returnPath]);
                $pending = ['id'=>(int)$db->lastInsertId(),'state'=>$state,'verifier'=>$verifier,'external_organization'=>$externalOrganization];
                $this->audit($db,$actor['school_id'],$actor['user_id'],'invoices.integration.requested','invoice_integration_pending',(int)$pending['id'],[
                    'external_organization'=>$externalOrganization,
                    'scopes'=>self::SCOPES,
                ]);
            } else {
                // An uncertain initiation is retried only with the exact original payload and provider idempotency key.
                $state = $this->recoverState($pending);
                $verifier = (new IntegrationCipher())->decrypt((string)$pending['verifier_ciphertext'],'invoice-pkce:'.$state);
                $pending['state']=$state;$pending['verifier']=$verifier;
            }
            $db->commit();
        } catch (Throwable $error) {
            if ($db->inTransaction()) $db->rollBack();
            throw $error;
        }

        try {
            $provider = (new InvoicesIntegrationClient())->start([
                'redirect_uri'=>$callback,
                'state'=>$pending['state'],
                'code_challenge'=>$this->challenge($pending['verifier']),
                'scopes'=>self::SCOPES,
                'external_organization'=>$externalOrganization,
            ] + $pilotFields, $idempotencyKey);
            $this->assertStartResponse($provider);
            $update = $db->prepare('UPDATE invoice_integration_pending SET provider_request_id=?,provider_authorization_url=?,expires_at=LEAST(expires_at,DATE_ADD(NOW(),INTERVAL ? SECOND)),updated_at=NOW() WHERE id=? AND status=\'PENDING\'');
            $update->execute([$provider['request_id'],$provider['authorization_url'],max(1,min(600,(int)$provider['expires_in'])),$pending['id']]);
            return ApiResponse::success(['request_id'=>$provider['request_id'],'authorization_url'=>$provider['authorization_url'],'expires_in'=>(int)$provider['expires_in']], 'Invoices authorization started');
        } catch (InvoicesIntegrationException $error) {
            if ($error->httpStatus < 500 && $error->httpStatus !== 429) $this->failPending((int)$pending['id']);
            return ApiResponse::error($error->getMessage(), $error->httpStatus);
        }
    }

    public function callback(array $params): never
    {
        if (!$this->enabled()) $this->redirect('/settings', 'unavailable');
        $state = (string)($params['state'] ?? '');
        $code = (string)($params['code'] ?? '');
        if (!preg_match('/^[A-Za-z0-9_-]{16,128}$/',$state)) $this->redirect('/settings','invalid_callback');
        if (isset($params['error'])) {
            $q=getDB()->prepare("SELECT p.id,p.return_path,p.provider_request_id,s.school_code
                FROM invoice_integration_pending p JOIN schools s ON s.id=p.school_id
                WHERE p.state_hash=? AND p.status='PENDING' LIMIT 1");
            $q->execute([hash('sha256',$state)]);$rejected=$q->fetch(PDO::FETCH_ASSOC);
            if($rejected && $this->schoolAllowed((string)$rejected['school_code'])){$this->failPending((int)$rejected['id']);$this->redirect((string)$rejected['return_path'],'provider_rejected',(string)$rejected['provider_request_id']);}
            $this->redirect('/settings','provider_rejected');
        }
        if (!preg_match('/^inv_code_[A-Za-z0-9_-]{43}$/',$code)) $this->redirect('/settings','invalid_callback');
        $db = getDB();
        $db->beginTransaction();
        try {
            $q=$db->prepare("SELECT p.*,UNIX_TIMESTAMP(p.expires_at) pending_expires_epoch,u.status user_status,u.school_id current_school_id,u.user_code,u.identity_issuer current_issuer,u.identity_subject current_subject,s.school_code,s.status school_status
                FROM invoice_integration_pending p JOIN users u ON u.id=p.user_id JOIN schools s ON s.id=p.school_id
                WHERE p.state_hash=? FOR UPDATE");
            $q->execute([hash('sha256',$state)]);$pending=$q->fetch(PDO::FETCH_ASSOC);
            if(!$pending || $pending['status']!=='PENDING' || (int)$pending['pending_expires_epoch']<=time())throw new DomainException('expired');
            if(!$this->schoolAllowed((string)$pending['school_code']))throw new DomainException('authority_changed');
            $pilotFields = $this->pilotFields($pending);
            if ($pilotFields === null || ($pilotFields && !hash_equals((string)$pending['request_fingerprint'],
                $this->startFingerprint($pending, (string)$pending['return_path'], $this->callbackUri(), $pilotFields)))) {
                throw new DomainException('authority_changed');
            }
            if($pending['user_status']!=='active' || $pending['school_status']!=='active' || !hash_equals((string)$pending['identity_issuer'],(string)$pending['current_issuer']) || !hash_equals((string)$pending['identity_subject'],(string)$pending['current_subject']) || $pending['external_organization']!=='school_'.$pending['school_code'])throw new DomainException('authority_changed');
            $role=$db->prepare("SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=? AND r.role_name IN ('admin','master','owner') LIMIT 1");$role->execute([$pending['user_id']]);
            if(!$role->fetchColumn())throw new DomainException('authority_changed');
            if((int)$pending['current_school_id']!==(int)$pending['school_id']){$membership=$db->prepare("SELECT 1 FROM user_school_access WHERE user_id=? AND school_id=? AND role_in_school IN ('admin','master','owner') AND access_level<>'view' AND (access_expires_at IS NULL OR access_expires_at>NOW())");$membership->execute([$pending['user_id'],$pending['school_id']]);if(!$membership->fetchColumn())throw new DomainException('authority_changed');}
            $verifier=(new IntegrationCipher())->decrypt((string)$pending['verifier_ciphertext'],'invoice-pkce:'.$state);
            $db->prepare("UPDATE invoice_integration_pending SET status='PROCESSING',state_ciphertext=NULL,verifier_ciphertext=NULL,updated_at=NOW() WHERE id=?")->execute([$pending['id']]);
            $db->commit();
        }catch(Throwable $error){if($db->inTransaction())$db->rollBack();$this->redirect('/settings',$error instanceof DomainException?$error->getMessage():'invalid_callback');}

        $token='';
        try{
            $client=new InvoicesIntegrationClient();
            $tokens=$client->exchange(['grant_type'=>'authorization_code','code'=>$code,'code_verifier'=>$verifier,'redirect_uri'=>$this->callbackUri()]);
            $this->assertTokenResponse($tokens);$token=(string)$tokens['access_token'];
            $profile=$client->profile($token);$this->assertProfile($profile);
            $expectedIdentity=['iss'=>(string)$pending['identity_issuer'],'account_type'=>'customer','sub'=>(string)$pending['identity_subject']];
            foreach($expectedIdentity as$key=>$value)if(!isset($profile['identity'][$key])||!hash_equals($value,(string)$profile['identity'][$key]))throw new DomainException('identity_mismatch');
            if(!hash_equals((string)$pending['external_organization'],(string)$profile['external_organization']))throw new DomainException('identity_mismatch');
            $expires=min(time()+max(1,min(300,(int)$tokens['expires_in'])),(int)$profile['expires_epoch']);
            if($expires<=time())throw new DomainException('credential_expired');
            $cipher=new IntegrationCipher();$encrypted=$cipher->encrypt($token,'invoice-token:'.$profile['connection_id']);
            $db->beginTransaction();
            $this->assertCurrentPendingAuthority($db,$pending,'PROCESSING');
            $existing=$db->prepare('SELECT * FROM invoice_integrations WHERE school_id=? FOR UPDATE');$existing->execute([$pending['school_id']]);$prior=$existing->fetch(PDO::FETCH_ASSOC);
            if($prior && $prior['status']==='ACTIVE' && !empty($prior['access_token_ciphertext'])){
                $old=$cipher->decrypt((string)$prior['access_token_ciphertext'],'invoice-token:'.$prior['provider_connection_id']);
                $client->revoke($old);
            }
            $save=$db->prepare("INSERT INTO invoice_integrations
                (connection_code,school_id,connected_by,provider_connection_id,external_organization,identity_issuer,identity_account_type,identity_subject,company_reference,company_name,company_currency,scopes_json,access_token_hash,access_token_ciphertext,token_expires_at,status,last_verified_at)
                VALUES(?,?,?,?,?,?,'customer',?,?,?,?,?,?,?,FROM_UNIXTIME(?),'ACTIVE',NOW())
                ON DUPLICATE KEY UPDATE connected_by=VALUES(connected_by),provider_connection_id=VALUES(provider_connection_id),identity_issuer=VALUES(identity_issuer),identity_account_type='customer',identity_subject=VALUES(identity_subject),company_reference=VALUES(company_reference),company_name=VALUES(company_name),company_currency=VALUES(company_currency),scopes_json=VALUES(scopes_json),access_token_hash=VALUES(access_token_hash),access_token_ciphertext=VALUES(access_token_ciphertext),token_expires_at=VALUES(token_expires_at),status='ACTIVE',last_verified_at=NOW(),revoked_at=NULL,updated_at=NOW()");
            $connectionCode=$prior['connection_code']??$this->code13();
            $scopes=explode(' ',trim((string)$tokens['scope']));
            $save->execute([$connectionCode,$pending['school_id'],$pending['user_id'],$profile['connection_id'],$pending['external_organization'],$pending['identity_issuer'],$pending['identity_subject'],$profile['company']['reference'],$profile['company']['name'],$profile['company']['currency'],json_encode($scopes),hash('sha256',$token),$encrypted,$expires]);
            $connectionId=(int)($prior['id']??$db->lastInsertId());
            $db->prepare("UPDATE invoice_integration_pending SET status='COMPLETED',terminal_at=NOW(),updated_at=NOW() WHERE id=?")->execute([$pending['id']]);
            $this->audit($db,(int)$pending['school_id'],(int)$pending['user_id'],'invoices.integration.connected','invoice_integration',$connectionId,[
                'connection_code'=>$connectionCode,
                'external_organization'=>$pending['external_organization'],
                'company_reference'=>$profile['company']['reference'],
                'scopes'=>$scopes,
            ]);
            $db->commit();
            $this->redirect((string)$pending['return_path'],'connected',(string)$pending['provider_request_id']);
        }catch(Throwable $error){
            if($db->inTransaction())$db->rollBack();
            if($token!==''){try{(new InvoicesIntegrationClient())->revoke($token);}catch(Throwable){}}
            $this->failPending((int)$pending['id']);
            $this->redirect((string)$pending['return_path'],$error instanceof DomainException?$error->getMessage():'provider_error',(string)$pending['provider_request_id']);
        }finally{$token='';$verifier='';}
    }

    public function status(): array
    {
        if (!$this->enabled()) return ApiResponse::success(['status'=>'DISABLED'], 'Invoices integration is disabled');
        $actor=$this->actor();$db=getDB();$q=$db->prepare('SELECT i.*,UNIX_TIMESTAMP(i.token_expires_at) token_expires_epoch FROM invoice_integrations i WHERE school_id=? LIMIT 1');$q->execute([$actor['school_id']]);$row=$q->fetch(PDO::FETCH_ASSOC);
        if(!$row)return ApiResponse::success(['status'=>'DISCONNECTED'],'Invoices is not connected');
        if($row['status']!=='ACTIVE' || (int)$row['token_expires_epoch']<=time()){
            $publicStatus=(string)$row['status'];
            if($row['status']==='ACTIVE'){$update=$db->prepare("UPDATE invoice_integrations SET status='EXPIRED',access_token_ciphertext=NULL,updated_at=NOW() WHERE id=? AND provider_connection_id=? AND access_token_hash=? AND status='ACTIVE'");$update->execute([$row['id'],$row['provider_connection_id'],$row['access_token_hash']]);if($update->rowCount()!==1)return ApiResponse::error('Invoices connection changed; retry status',409);$publicStatus='EXPIRED';}
            return ApiResponse::success($this->publicConnection($row,$publicStatus),$publicStatus==='REVOKED'?'Invoices connection is revoked':($publicStatus==='ERROR'?'Invoices connection failed authority verification':'Invoices connection requires renewal'));
        }
        $token='';
        try{
            $token=(new IntegrationCipher())->decrypt((string)$row['access_token_ciphertext'],'invoice-token:'.$row['provider_connection_id']);
            $proof=(new InvoicesIntegrationClient())->introspect($token);$token='';
            if(($proof['active']??false)!==true){$db->beginTransaction();try{$this->assertCurrentActorAuthority($db,$actor,true);$update=$db->prepare("UPDATE invoice_integrations SET status='REVOKED',access_token_ciphertext=NULL,revoked_at=NOW(),updated_at=NOW() WHERE id=? AND provider_connection_id=? AND access_token_hash=? AND status='ACTIVE'");$update->execute([$row['id'],$row['provider_connection_id'],$row['access_token_hash']]);if($update->rowCount()!==1){$db->rollBack();return ApiResponse::error('Invoices connection changed; retry status',409);}$db->commit();}catch(DomainException){if($db->inTransaction())$db->rollBack();return ApiResponse::error('Current school owner or administrator authority is required',403);}catch(Throwable$error){if($db->inTransaction())$db->rollBack();throw$error;}return ApiResponse::success($this->publicConnection($row,'REVOKED'),'Invoices connection is no longer active');}
            $proofScopes=preg_split('/\s+/',trim((string)($proof['scope']??'')))?:[];
            if(($proof['connection_id']??'')!==$row['provider_connection_id'] || ($proof['external_organization']??'')!==$row['external_organization'] || array_diff(self::SCOPES,$proofScopes))throw new DomainException('Invoices authority proof did not match this school');
            $db->beginTransaction();try{$this->assertCurrentActorAuthority($db,$actor,true);$update=$db->prepare("UPDATE invoice_integrations SET last_verified_at=NOW() WHERE id=? AND provider_connection_id=? AND access_token_hash=? AND status='ACTIVE'");$update->execute([$row['id'],$row['provider_connection_id'],$row['access_token_hash']]);if($update->rowCount()!==1&&!$this->sameConnection($db,$row)){$db->rollBack();return ApiResponse::error('Invoices connection changed; retry status',409);}$db->commit();}catch(DomainException){if($db->inTransaction())$db->rollBack();return ApiResponse::error('Current school owner or administrator authority is required',403);}catch(Throwable$error){if($db->inTransaction())$db->rollBack();throw$error;}
            return ApiResponse::success($this->publicConnection($row,'ACTIVE'),'Invoices connection is active');
        }catch(InvoicesIntegrationException $error){$token='';return ApiResponse::error('Invoices connection could not be verified',503);}catch(Throwable){
            if($token!==''){try{(new InvoicesIntegrationClient())->revoke($token);}catch(Throwable){}$token='';}
            $db->prepare("UPDATE invoice_integrations SET status='ERROR',access_token_ciphertext=NULL,updated_at=NOW() WHERE id=? AND provider_connection_id=? AND access_token_hash=? AND status='ACTIVE'")->execute([$row['id'],$row['provider_connection_id'],$row['access_token_hash']]);
            return ApiResponse::error('Invoices connection failed authority verification',409);
        }
    }

    public function documents(array $params): array
    {
        if(!$this->enabled())return ApiResponse::error('Invoices integration is not enabled',503);
        $actor=$this->actor();$limit=filter_var($params['limit']??50,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>100]]);$cursor=(string)($params['cursor']??'');
        if($limit===false||strlen($cursor)>577||preg_match('/[\x00-\x1F\x7F]/',$cursor))return ApiResponse::error('Invalid document pagination',422);
        $db=getDB();$q=$db->prepare("SELECT * FROM invoice_integrations WHERE school_id=? AND status='ACTIVE' AND token_expires_at>NOW() LIMIT 1");$q->execute([$actor['school_id']]);$row=$q->fetch(PDO::FETCH_ASSOC);
        if(!$row)return ApiResponse::error('An active Invoices connection is required',409);
        try{$token=(new IntegrationCipher())->decrypt((string)$row['access_token_ciphertext'],'invoice-token:'.$row['provider_connection_id']);$documents=(new InvoicesIntegrationClient())->documents($token,$cursor,(int)$limit);$token='';$this->assertDocuments($documents);
            $db->beginTransaction();try{$this->assertCurrentActorAuthority($db,$actor,true);$current=$db->prepare("SELECT 1 FROM invoice_integrations WHERE id=? AND provider_connection_id=? AND access_token_hash=? AND status='ACTIVE' AND token_expires_at>NOW() FOR UPDATE");$current->execute([$row['id'],$row['provider_connection_id'],$row['access_token_hash']]);if(!$current->fetchColumn()){$db->rollBack();return ApiResponse::error('Invoices connection changed; retry documents',409);}$db->commit();}catch(DomainException){if($db->inTransaction())$db->rollBack();return ApiResponse::error('Current school owner or administrator authority is required',403);}catch(Throwable$error){if($db->inTransaction())$db->rollBack();throw$error;}
            return ApiResponse::success($documents,'Selected invoice documents retrieved');
        }catch(InvoicesIntegrationException){$token='';return ApiResponse::error('Selected invoice documents are temporarily unavailable',503);}catch(InvalidArgumentException){return ApiResponse::error('Invalid document pagination',422);}catch(Throwable){$token='';return ApiResponse::error('Selected invoice documents failed validation',409);}
    }

    public function revoke(): array
    {
        if (!$this->enabled()) return ApiResponse::error('Invoices integration is not enabled',503);
        $actor=$this->actor();$db=getDB();$db->beginTransaction();
        try{$pending=$db->prepare("SELECT id,status FROM invoice_integration_pending WHERE school_id=? AND status IN ('PENDING','PROCESSING') FOR UPDATE");$pending->execute([$actor['school_id']]);$pendingRows=$pending->fetchAll(PDO::FETCH_ASSOC);$this->assertCurrentActorAuthority($db,$actor,true);
            $db->prepare("UPDATE invoice_integration_pending SET status='FAILED',state_ciphertext=NULL,verifier_ciphertext=NULL,terminal_at=NOW(),updated_at=NOW() WHERE school_id=? AND status IN ('PENDING','PROCESSING')")->execute([$actor['school_id']]);
            $q=$db->prepare('SELECT * FROM invoice_integrations WHERE school_id=? FOR UPDATE');$q->execute([$actor['school_id']]);$row=$q->fetch(PDO::FETCH_ASSOC);if(!$row){
                if($pendingRows)$this->audit($db,$actor['school_id'],$actor['user_id'],'invoices.integration.revoked','invoice_integration_pending',(int)$pendingRows[0]['id'],['pending_requests_cancelled'=>count($pendingRows)]);
                $db->commit();$providerState=$pendingRows?'PENDING_CALLBACK_TERMINATION':'NOT_REQUIRED';return ApiResponse::success(['revoked'=>true,'provider_revocation'=>$providerState],$pendingRows?'Pending Invoices authorization was cancelled; any in-flight callback must terminate':'Invoices connection is already disconnected');
            }
            $token='';if($row['status']==='ACTIVE'&&!empty($row['access_token_ciphertext']))$token=(new IntegrationCipher())->decrypt((string)$row['access_token_ciphertext'],'invoice-token:'.$row['provider_connection_id']);
            $db->prepare("UPDATE invoice_integrations SET status='REVOKED',access_token_ciphertext=NULL,revoked_at=NOW(),updated_at=NOW() WHERE id=?")->execute([$row['id']]);
            $this->audit($db,$actor['school_id'],$actor['user_id'],'invoices.integration.revoked','invoice_integration',(int)$row['id'],[
                'connection_code'=>$row['connection_code'],
                'external_organization'=>$row['external_organization'],
            ]);
            $db->commit();
        }catch(Throwable $error){if($db->inTransaction())$db->rollBack();throw$error;}
        $providerRevoked=$token==='';if($token!==''){try{$providerRevoked=(new InvoicesIntegrationClient())->revoke($token)['revoked']??false;}catch(Throwable){}$token='';}
        return ApiResponse::success(['revoked'=>true,'provider_revocation'=>$providerRevoked?'CONFIRMED':'PENDING_EXPIRY'],'Invoices connection revoked locally');
    }

    private function actor(): array
    {
        $payload=AuthMiddleware::authenticate();
        if(!in_array((string)($payload['role']??''),['owner','admin','master'],true)){http_response_code(403);return $this->terminate('Only a school owner or administrator can manage this integration');}
        $db=getDB();$q=$db->prepare('SELECT u.id user_id,u.user_code,u.school_id primary_school_id,u.identity_issuer,u.identity_subject,u.status,s.id school_id,s.school_code,s.status school_status FROM users u JOIN schools s ON s.id=? WHERE u.id=? LIMIT 1');
        $q->execute([$payload['school_id'],$payload['user_id']]);$actor=$q->fetch(PDO::FETCH_ASSOC);
        if(!$actor||$actor['status']!=='active'||$actor['school_status']!=='active'||empty($actor['identity_issuer'])||!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i',(string)$actor['identity_subject'])||!preg_match('/^[A-Za-z0-9]{13}$/',(string)$actor['school_code'])){http_response_code(403);return $this->terminate('A centrally linked school owner account and immutable school code are required');}
        try{$this->assertCurrentActorAuthority($db,$actor,false);}catch(DomainException){http_response_code(403);return$this->terminate('Current school owner or administrator authority is required');}
        return $actor;
    }

    private function terminate(string $message): never {header('Content-Type: application/json');echo json_encode(ApiResponse::error($message,403));exit;}
    private function enabled(): bool
    {
        if (!filter_var(getenv('INVOICES_INTEGRATION_ENABLED') ?: 'false', FILTER_VALIDATE_BOOLEAN)) return false;
        $version = (string)getenv('INVOICES_INTEGRATION_PROTOCOL_VERSION');
        if ($version === '3') {
            return preg_match('/\A[A-Za-z0-9]{13}\z/', (string)getenv('INVOICES_INTEGRATION_SCHOOL_CODE')) === 1;
        }
        return getenv('APP_ENV') !== 'production' && $version === '';
    }

    /** Only the server-resolved identity can be sent as the expected actor. Invoices proves it independently. */
    private function pilotFields(array $actor): ?array
    {
        if (getenv('INVOICES_INTEGRATION_PROTOCOL_VERSION') !== '3') return [];
        $issuer = getenv('APP_ENV') === 'production' ? 'https://auth.ieosuia.com' : (string)getenv('AUTH_ISSUER');
        $subject = (string)$actor['identity_subject'];
        if ($issuer === '' || !hash_equals($issuer, (string)$actor['identity_issuer'])
            || (isset($actor['identity_account_type']) && $actor['identity_account_type'] !== 'customer')
            || !preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/', $subject)) {
            return null;
        }
        return ['protocol_version'=>3, 'expected_identity'=>['iss'=>$issuer,'account_type'=>'customer','sub'=>$subject]];
    }

    private function startFingerprint(array $actor, string $returnPath, string $callback, array $pilotFields): string
    {
        $binding = [
            'school'=>$actor['school_code'], 'user'=>$actor['user_code'], 'identity'=>[$actor['identity_issuer'],$actor['identity_subject']],
            'scopes'=>self::SCOPES, 'return_path'=>$returnPath,
        ];
        if ($pilotFields) $binding += $pilotFields + ['redirect_uri'=>$callback];
        return hash('sha256', json_encode($binding, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
    }

    private function schoolAllowed(string $schoolCode): bool
    {
        $configured = (string)getenv('INVOICES_INTEGRATION_SCHOOL_CODE');
        if ($configured === '') return getenv('APP_ENV') !== 'production';
        return preg_match('/\A[A-Za-z0-9]{13}\z/', $configured) === 1 && hash_equals($configured, $schoolCode);
    }
    private function callbackUri(): string{$uri=(string)(getenv('INVOICES_INTEGRATION_CALLBACK_URI')?:APP_URL.'/api/integrations/invoices/callback');if(!preg_match('#^https://#',$uri)&&!(getenv('APP_ENV')==='local'&&preg_match('#^http://(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?/#',$uri)))throw new RuntimeException('Invalid Invoices callback URI');return$uri;}
    private function idempotencyKey(): string{$headers=getallheaders();$key=(string)($headers['Idempotency-Key']??$headers['idempotency-key']??'');if(!preg_match('/^[A-Za-z0-9_-]{16,128}$/',$key)){http_response_code(422);return$this->terminate('A valid Idempotency-Key is required');}return$key;}
    private function returnPath(string $path): string{if(!preg_match('#^/[A-Za-z0-9/_?=&.-]{0,240}$#',$path)||str_starts_with($path,'//')||str_contains($path,'\\'))return'/settings';return$path;}
    private function challenge(string $verifier): string{return rtrim(strtr(base64_encode(hash('sha256',$verifier,true)),'+/','-_'),'=');}
    private function opaque(int $bytes): string{return rtrim(strtr(base64_encode(random_bytes($bytes)),'+/','-_'),'=');}
    private function code13(): string{return substr(bin2hex(random_bytes(7)),0,13);}
    private function recoverState(array $pending): string{return(new IntegrationCipher())->decrypt((string)$pending['state_ciphertext'],'invoice-state:'.$pending['idempotency_key']);}
    private function assertCurrentPendingAuthority(PDO $db,array $pending,string $requiredStatus):void{
        $q=$db->prepare("SELECT p.status,u.status user_status,u.school_id current_school_id,u.identity_issuer,u.identity_subject,s.school_code,s.status school_status FROM invoice_integration_pending p JOIN users u ON u.id=p.user_id JOIN schools s ON s.id=p.school_id WHERE p.id=? FOR UPDATE");$q->execute([$pending['id']]);$current=$q->fetch(PDO::FETCH_ASSOC);
        if(!$current||!$this->schoolAllowed((string)$current['school_code'])||$current['status']!==$requiredStatus||$current['user_status']!=='active'||$current['school_status']!=='active'||!hash_equals((string)$pending['identity_issuer'],(string)$current['identity_issuer'])||!hash_equals((string)$pending['identity_subject'],(string)$current['identity_subject'])||$pending['external_organization']!=='school_'.$current['school_code'])throw new DomainException('authority_changed');
        $role=$db->prepare("SELECT ur.user_id FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=? AND r.role_name IN ('admin','master','owner') LIMIT 1 FOR UPDATE");$role->execute([$pending['user_id']]);if(!$role->fetchColumn())throw new DomainException('authority_changed');
        if((int)$current['current_school_id']!==(int)$pending['school_id']){$membership=$db->prepare("SELECT id FROM user_school_access WHERE user_id=? AND school_id=? AND role_in_school IN ('admin','master','owner') AND access_level<>'view' AND (access_expires_at IS NULL OR access_expires_at>NOW()) LIMIT 1 FOR UPDATE");$membership->execute([$pending['user_id'],$pending['school_id']]);if(!$membership->fetchColumn())throw new DomainException('authority_changed');}
    }
    private function sameConnection(PDO $db,array $row):bool{$q=$db->prepare("SELECT 1 FROM invoice_integrations WHERE id=? AND provider_connection_id=? AND access_token_hash=? AND status='ACTIVE'");$q->execute([$row['id'],$row['provider_connection_id'],$row['access_token_hash']]);return(bool)$q->fetchColumn();}
    private function assertCurrentActorAuthority(PDO $db,array $actor,bool $lock):void{
        $suffix=$lock?' FOR UPDATE':'';$q=$db->prepare('SELECT u.status,u.school_id primary_school_id,u.identity_issuer,u.identity_subject,s.school_code,s.status school_status FROM users u JOIN schools s ON s.id=? WHERE u.id=?'.$suffix);$q->execute([$actor['school_id'],$actor['user_id']]);$current=$q->fetch(PDO::FETCH_ASSOC);
        if(!$current||!$this->schoolAllowed((string)$current['school_code'])||$current['status']!=='active'||$current['school_status']!=='active'||!hash_equals((string)$actor['identity_issuer'],(string)$current['identity_issuer'])||!hash_equals((string)$actor['identity_subject'],(string)$current['identity_subject'])||!hash_equals((string)$actor['school_code'],(string)$current['school_code']))throw new DomainException('current_authority_changed');
        $role=$db->prepare("SELECT ur.user_id FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=? AND r.role_name IN ('admin','master','owner') LIMIT 1".$suffix);$role->execute([$actor['user_id']]);if(!$role->fetchColumn())throw new DomainException('current_authority_changed');
        if((int)$current['primary_school_id']!==(int)$actor['school_id']){$membership=$db->prepare("SELECT id FROM user_school_access WHERE user_id=? AND school_id=? AND role_in_school IN ('admin','master','owner') AND access_level<>'view' AND (access_expires_at IS NULL OR access_expires_at>NOW()) LIMIT 1".$suffix);$membership->execute([$actor['user_id'],$actor['school_id']]);if(!$membership->fetchColumn())throw new DomainException('current_authority_changed');}
    }
    private function failPending(int $id): void{getDB()->prepare("UPDATE invoice_integration_pending SET status='FAILED',state_ciphertext=NULL,verifier_ciphertext=NULL,terminal_at=NOW(),updated_at=NOW() WHERE id=? AND status IN ('PENDING','PROCESSING')")->execute([$id]);}
    private function audit(PDO $db,int $schoolId,int $userId,string $action,string $entityType,?int $entityId,array $values):void{
        $stmt=$db->prepare('INSERT INTO audit_logs(school_id,user_id,action,entity_type,entity_id,new_values,ip_address,user_agent) VALUES(?,?,?,?,?,?,?,?)');
        $stmt->execute([$schoolId,$userId,$action,$entityType,$entityId,json_encode($values,JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR),$_SERVER['REMOTE_ADDR']??'unknown',$_SERVER['HTTP_USER_AGENT']??'unknown']);
    }
    private function startResponse(array $row): array{return['request_id'=>$row['provider_request_id'],'authorization_url'=>$row['provider_authorization_url'],'expires_in'=>max(0,(int)$row['expires_epoch']-time())];}
    private function assertStartResponse(array $r):void{$url=parse_url((string)($r['authorization_url']??''));$base=parse_url((string)getenv('INVOICES_INTEGRATION_BASE_URL'));$sameOrigin=($url['scheme']??'')===($base['scheme']??'')&&($url['host']??'')===($base['host']??'')&&($url['port']??null)===($base['port']??null);if(!$this->uuid((string)($r['request_id']??''))||!$sameOrigin||!isset($r['expires_in'])||!is_int($r['expires_in'])||(int)$r['expires_in']<0||(int)$r['expires_in']>600)throw new InvoicesIntegrationException('Invoices provider returned an invalid authorization response.');}
    private function assertTokenResponse(array $r):void{if(!preg_match('/^inv_token_[A-Za-z0-9_-]{43}$/',(string)($r['access_token']??''))||($r['token_type']??'')!=='Bearer'||!isset($r['expires_in'],$r['scope']))throw new InvoicesIntegrationException('Invoices provider returned an invalid credential response.');}
    private function assertProfile(array $r):void{$i=$r['identity']??null;$c=$r['company']??null;if(!$this->uuid((string)($r['connection_id']??''))||!is_array($i)||!is_array($c)||array_diff(['iss','account_type','sub'],array_keys($i))||array_diff(array_keys($i),['iss','account_type','sub'])||!filter_var($i['iss']??'',FILTER_VALIDATE_URL)||($i['account_type']??'')!=='customer'||!$this->uuid((string)($i['sub']??''))||!isset($r['external_organization'],$r['expires_epoch'],$c['reference'],$c['name'],$c['currency'])||(string)$c['reference']===''||(string)$c['name']===''||!preg_match('/^[A-Z]{3}$/',(string)$c['currency']))throw new InvoicesIntegrationException('Invoices provider returned an invalid profile.');}
    private function assertDocuments(array $response):void{if(!isset($response['data'],$response['limit'])||!array_key_exists('next_cursor',$response)||!is_array($response['data'])||!is_int($response['limit'])||$response['limit']<1||$response['limit']>100||($response['next_cursor']!==null&&!is_string($response['next_cursor'])))throw new InvoicesIntegrationException('Invoices provider returned invalid documents.');foreach($response['data']as$document){$required=['id','invoice_number','document_type','date','due_date','status','currency','total'];if(!is_array($document)||array_diff($required,array_keys($document))||array_diff(array_keys($document),$required)||!$this->uuid((string)$document['id'])||!preg_match('/^\d{4}-\d{2}-\d{2}$/',(string)$document['date'])||($document['due_date']!==null&&!preg_match('/^\d{4}-\d{2}-\d{2}$/',(string)$document['due_date']))||!preg_match('/^[A-Z]{3}$/',(string)$document['currency'])||!preg_match('/^[0-9]+(?:\.[0-9]+)?$/',(string)$document['total']))throw new InvoicesIntegrationException('Invoices provider returned invalid documents.');}}
    private function uuid(string $value):bool{return(bool)preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i',$value);}
    private function publicConnection(array $r,string $status):array{return['status'=>$status,'connection_id'=>$r['provider_connection_id'],'external_organization'=>$r['external_organization'],'company'=>['reference'=>$r['company_reference'],'name'=>$r['company_name'],'currency'=>$r['company_currency']],'expires_epoch'=>(int)($r['token_expires_epoch']??0),'last_verified_at'=>$r['last_verified_at']];}
    private function redirect(string $path,string $result,string $requestId=''):never{$safe=$this->returnPath($path);$separator=str_contains($safe,'?')?'&':'?';$query='invoices='.rawurlencode($result);if($this->uuid($requestId))$query.='&invoice_request='.rawurlencode($requestId);header('Cache-Control: no-store');header('Location: '.APP_URL.$safe.$separator.$query,true,302);exit;}
}
