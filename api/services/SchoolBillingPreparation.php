<?php
declare(strict_types=1);

/** Server integration point for Portal's preparation-only service. No payment or delivery methods. */
interface SchoolBillingPreparationService
{
    public function request(array $school,string $idempotencyKey):array;
    public function read(array $school,string $request):array;
}

/** The school owner can request a review, but only the Portal can record payer consent.
 * Do not treat setup state or an unauthenticated browser return as financial authority. */
final class SchoolBillingPreparation
{
    private static ?SchoolBillingPreparationService $service=null;

    public static function register(SchoolBillingPreparationService $service):void
    {
        if (self::$service!==null) throw new LogicException('School setup provider already registered.');
        self::$service=$service;
    }

    public static function connected():bool
    {
        return self::$service!==null;
    }

    /** Consumes only a reverified, server-derived SchoolCredits buyer. */
    public static function identity(array $buyer):array
    {
        if (($buyer['owner']??false)!==true || !is_string($buyer['source_id']??null)
            || !preg_match('/\A[1-9][0-9]{0,18}\z/',$buyer['source_id'])
            || !is_string($buyer['school']??null) || !preg_match('/\Aschool_([A-Za-z0-9]{13})\z/',$buyer['school'],$match)
            || !is_string($buyer['subject']??null) || !preg_match('/\A[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\z/',$buyer['subject'])) {
            throw new DomainException('School billing setup needs a verified school owner.',403);
        }
        return ['school_id'=>$buyer['source_id'],'school_code'=>$match[1],'actor_subject'=>$buyer['subject']];
    }

    public static function prepare(array $buyer,string $key):array
    {
        $source=self::identity($buyer);
        if (!self::$service) throw new DomainException('SMS Portal has not connected school billing setup yet.',503);
        if (!preg_match('/\A[0-9a-f]{32}\z/',$key)) throw new DomainException('Invalid setup reference.',422);
        return self::verified($buyer,self::$service->request($source,$key),null);
    }

    /** Re-read the owner's exact prior request. A browser cannot supply the reference. */
    public static function status(array $buyer,string $request):array
    {
        $source=self::identity($buyer);
        if (!self::$service || !preg_match('/\A[a-f0-9]{32}\z/',$request)) {
            throw new DomainException('School setup could not be checked.',503);
        }
        return self::verified($buyer,self::$service->read($source,$request),$request);
    }

    private static function verified(array $buyer,array $reply,?string $request):array
    {
        $state=$reply['state']??null;
        $active=in_array($state,['pending_consent','consented_pending_decisions'],true);
        $actions=$reply['operations']??null;
        $required=['send','schedule','purchase','wallet_mutation','credential_issue','deploy'];
        if (($reply['workspace_key']??null)!==$buyer['school'] || ($reply['credential_kind']??null)!=='school_preparation_only'
            || ($reply['billing_model']??null)!=='undecided'
            || (!$active && ($request===null || !in_array($state,['expired','revoked','authorization_stale','declined'],true)))
            || ($request!==null && $request!==($reply['request_id']??null))
            || !is_bool($reply['setup_consent_recorded']??null)
            || ($active && $reply['setup_consent_recorded']!==($state==='consented_pending_decisions'))
            || !is_int($reply['expires_at']??null) || ($active && $reply['expires_at']<=time())
            || ($state==='expired' && $reply['expires_at']>time())
            || !is_string($reply['request_id']??null) || !preg_match('/\A[a-f0-9]{32}\z/',$reply['request_id'])
            || !is_array($actions) || array_diff($required,array_keys($actions)) || array_filter($actions,fn($v)=>$v!==false)) {
            throw new DomainException('Unable to verify the school setup response. No purchase was authorised.',503);
        }
        return ['state'=>$reply['state'],'request'=>$reply['request_id'],'expires'=>$reply['expires_at']];
    }
}
