<?php
declare(strict_types=1);

/** Optional, explicitly reviewed appointments for new school members. */
return static function(PDO $db):void {
    $mysql=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql';
    $existing=$mysql ? $db->query('SHOW COLUMNS FROM school_join_links')->fetchAll(PDO::FETCH_COLUMN)
        : array_column($db->query('PRAGMA table_info(school_join_links)')->fetchAll(PDO::FETCH_ASSOC),'name');
    foreach (['appointment_title'=>'VARCHAR(60)','appointment_unit'=>'VARCHAR(100)','appointment_review'=>'CHAR(64)'] as $name=>$type) {
        if (!in_array($name,$existing,true)) $db->exec("ALTER TABLE school_join_links ADD COLUMN $name $type NULL");
    }
};
