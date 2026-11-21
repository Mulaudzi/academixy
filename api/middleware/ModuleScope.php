<?php
require_once __DIR__.'/RBACMiddleware.php';
require_once __DIR__.'/../config/db.php';

/** Server-owned tenancy boundary for the communications and payroll HTTP surface. */
class ModuleScope {
    private static $user;

    public static function current(): array {
        if (!self::$user) throw new LogicException('Protected module requires authorized dispatch');
        return self::$user;
    }

    public static function deny(string $message, int $status): void {
        http_response_code($status);
        header('Content-Type: application/json');
        echo json_encode(['success'=>false,'message'=>$message,'data'=>null]);
        exit;
    }

    public static function enforce(string $method, string $uri, array &$params): void {
        if ($uri === 'health/detailed') { RBACMiddleware::requirePermission('diagnostics.view'); return; }
        $parts = explode('/', $uri);
        $resource = $parts[0];
        $refund = $resource === 'payments' && ($parts[2] ?? '') === 'refund';
        if (!$refund && !in_array($resource, ['contacts','contact-groups','campaigns','credits','payroll'], true)) return;
        $permission = match ($resource) {
            'payments' => 'payments.refund',
            'contacts','contact-groups' => $method === 'GET' ? 'contacts.view' : 'contacts.manage',
            'campaigns' => $method === 'GET' ? 'campaigns.view' : (($parts[2] ?? '') === 'send' ? 'campaigns.send' : 'campaigns.manage'),
            'credits' => $method === 'GET' ? 'credits.view' : (($parts[1] ?? '') === 'purchase' ? 'credits.settle' : 'credits.deduct'),
            'payroll' => $method === 'GET' ? 'payroll.view' : (($parts[1] ?? '') === 'run' ? 'payroll.process' : 'payroll.create')
        };
        $user = RBACMiddleware::requirePermission($permission);
        $db = getDB();
        $school = (int)($user['school_id'] ?? 0);
        if (!$school) self::deny('No active school selected', 403);
        $q = $db->prepare('SELECT school_id FROM users WHERE id=?');
        $q->execute([$user['user_id']]);
        if ((int)$q->fetchColumn() !== $school) {
            $q = $db->prepare('SELECT access_level FROM user_school_access WHERE user_id=? AND school_id=? AND (access_expires_at IS NULL OR access_expires_at>NOW())');
            $q->execute([$user['user_id'],$school]);
            $access = $q->fetchColumn();
            if (!$access || ($method !== 'GET' && $access === 'view')) self::deny('School membership does not permit this operation',403);
        }
        $q = $db->prepare('SELECT school_code FROM schools WHERE id=?'); $q->execute([$school]); $schoolCode = $q->fetchColumn();
        $check = function($values) use (&$check,$school,$schoolCode) {
            foreach ((array)$values as $key=>$value) {
                if ($key === 'school_id' && (!is_scalar($value) || !ctype_digit((string)$value) || (int)$value !== $school)) self::deny('School access denied',403);
                if ($key === 'school_code' && $value !== $schoolCode) self::deny('School access denied',403);
                if (is_array($value)) $check($value);
            }
        };
        foreach ([$params, $_GET, $_POST, json_decode($GLOBALS['REQUEST_BODY'] ?? '',true) ?: []] as $values) $check($values);
        foreach (getallheaders() as $key=>$value) if (strtolower($key)==='x-school-id') $check(['school_id'=>$value]);
        $params['school_id'] = $school;
        $params['created_by'] = $user['user_id'];
        self::$user = $user;
        $GLOBALS['CORE_AUTH'] = $user;

        $tables = match ($resource) {
            'payments' => ['payments'],
            'contacts','contact-groups' => ['contacts','contact_groups','contact_group_members'],
            'campaigns' => ['campaigns','campaign_recipients','campaign_groups','contacts','contact_groups','contact_group_members'],
            'credits' => ['credit_balance','credit_transactions','credit_packages'],
            'payroll' => ['payroll_records','payroll_periods']
        };
        foreach ($tables as $table) {
            $q=$db->prepare('SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name=?'); $q->execute([$table]);
            if (!$q->fetchColumn()) self::deny('Module schema upgrade required',503);
        }
        // Every referenced row is resolved inside the current school before controller work.
        $references = [];
        if ($refund) $references[]=['payments',$parts[1] ?? ''];
        if ($resource==='contacts' && isset($parts[1]) && $parts[1]!=='import') $references[]=['contacts',$parts[1]];
        if ($resource==='contact-groups' && isset($parts[1])) $references[]=['contact_groups',$parts[1]];
        if ($resource==='contact-groups' && isset($parts[3])) $references[]=['contacts',$parts[3]];
        if ($resource==='campaigns' && isset($parts[1])) $references[]=['campaigns',$parts[1]];
        foreach (['group_id'=>'contact_groups','contact_id'=>'contacts','template_id'=>'email_templates'] as $key=>$table) {
            if (!empty($params[$key])) $references[]=[$table,$params[$key]];
        }
        if (isset($params['group_ids'])) {
            if (!is_array($params['group_ids'])) self::deny('Invalid groups',422);
            foreach ($params['group_ids'] as $id) $references[]=['contact_groups',$id];
        }
        foreach ($references as [$table,$id]) {
            if (!is_scalar($id) || !ctype_digit((string)$id)) self::deny('Resource not found',404);
            $q=$db->prepare("SELECT id FROM `$table` WHERE id=? AND school_id=?"); $q->execute([$id,$school]);
            if (!$q->fetchColumn()) self::deny('Resource not found',404);
        }
    }
}
