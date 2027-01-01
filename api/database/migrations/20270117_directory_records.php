<?php
declare(strict_types=1);

/** A school contact is independent of a login. Preserve existing links and keys. */
return static function (PDO $db):void {
    $mysql=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql';
    $columns=[
        'students'=>['email'=>'VARCHAR(255)','phone'=>'VARCHAR(50)'],
        'drivers'=>['first_name'=>'VARCHAR(100)','last_name'=>'VARCHAR(100)','email'=>'VARCHAR(255)','phone'=>'VARCHAR(50)'],
        'school_access_states'=>['held_profile'=>'VARCHAR(16)','held_record'=>'INT'],
    ];
    foreach ($columns as $table=>$fields) {
        $existing=$mysql
            ? array_column($db->query("SHOW COLUMNS FROM $table")->fetchAll(PDO::FETCH_ASSOC),'Field')
            : array_column($db->query("PRAGMA table_info($table)")->fetchAll(PDO::FETCH_ASSOC),'name');
        foreach ($fields as $field=>$type) if (!in_array($field,$existing,true)) {
            $db->exec("ALTER TABLE $table ADD COLUMN $field $type NULL");
        }
    }
    if ($mysql) {
        $column=$db->query("SHOW COLUMNS FROM drivers WHERE Field='user_id'")->fetch(PDO::FETCH_ASSOC);
        if (!$column || !preg_match('/^int(\\(\\d+\\))?( unsigned)?$/i',$column['Type'])) {
            throw new RuntimeException('Unexpected drivers.user_id definition. Review before continuing.');
        }
        if ($column['Null']==='NO') $db->exec("ALTER TABLE drivers MODIFY COLUMN user_id ".$column['Type']." NULL");
    }
};
