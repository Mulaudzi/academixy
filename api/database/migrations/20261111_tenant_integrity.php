<?php
/** Additive database invariants for module-owned relationships; never rewrites existing rows. */
return function(PDO $db):void {
    $pairs=[
        ['contact_group_members','group_id','contact_groups','contact_id','contacts'],
        ['campaign_groups','campaign_id','campaigns','group_id','contact_groups'],
        ['campaign_recipients','campaign_id','campaigns','contact_id','contacts']
    ];
    foreach($pairs as [$child,$left,$leftTable,$right,$rightTable]) {
        $count=$db->query("SELECT COUNT(*) FROM `$child` x JOIN `$leftTable` a ON a.id=x.`$left` JOIN `$rightTable` b ON b.id=x.`$right` WHERE a.school_id<>b.school_id")->fetchColumn();
        if($count)throw new RuntimeException('Existing cross-school relationships require reviewed recovery');
        foreach(['INSERT','UPDATE'] as $event) {
            $name='ck2_'.$child.'_'.strtolower($event);
            $db->exec("CREATE TRIGGER `$name` BEFORE $event ON `$child` FOR EACH ROW BEGIN IF NEW.`$right` IS NOT NULL AND (SELECT school_id FROM `$leftTable` WHERE id=NEW.`$left`)<>(SELECT school_id FROM `$rightTable` WHERE id=NEW.`$right`) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Cross-school relationship denied'; END IF; END");
        }
    }
    foreach(['contacts','contact_groups','campaigns','credit_balance','credit_packages','credit_transactions','payroll_periods','payroll_records'] as $table) {
        $db->exec("CREATE TRIGGER `ck2_{$table}_school_immutable` BEFORE UPDATE ON `$table` FOR EACH ROW BEGIN IF NOT(NEW.school_id<=>OLD.school_id) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Tenant ownership is immutable'; END IF; END");
    }
    foreach(['INSERT','UPDATE'] as $event) {
        $db->exec("CREATE TRIGGER `ck2_payroll_records_".strtolower($event)."` BEFORE $event ON payroll_records FOR EACH ROW BEGIN IF NEW.period_id IS NOT NULL AND NEW.school_id<>(SELECT school_id FROM payroll_periods WHERE id=NEW.period_id) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Cross-school payroll period denied'; END IF; IF NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.employee_id AND school_id=NEW.school_id) AND NOT EXISTS(SELECT 1 FROM user_school_access WHERE user_id=NEW.employee_id AND school_id=NEW.school_id AND (access_expires_at IS NULL OR access_expires_at>NOW())) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Payroll employee membership required'; END IF; END");
    }
};
