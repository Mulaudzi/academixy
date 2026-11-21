<?php
/** Nullable legacy identifier aliases for newly canonical module tables. No existing values are rewritten. */
return function(PDO $db):void {
    $fields=[
        'custom_field_definitions'=>['definition_code'],
        'documents'=>['document_code'],
        'notifications'=>['notification_code'],
        'payroll_periods'=>['period_code'],
        'payroll_records'=>['payroll_record_code','record_code'],
        'request_logs'=>['request_code'],
        'rooms'=>['room_code'],
        'terms'=>['term_code'],
    ];
    foreach($fields as $table=>$columns) {
        $existing=$db->query("SHOW COLUMNS FROM `$table`")->fetchAll(PDO::FETCH_COLUMN);
        foreach($columns as $column)if(!in_array($column,$existing,true))$db->exec("ALTER TABLE `$table` ADD COLUMN `$column` VARCHAR(13) NULL UNIQUE");
    }
};
