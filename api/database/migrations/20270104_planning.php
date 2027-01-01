<?php
declare(strict_types=1);
return static function(PDO $db):void {
    if (!$db->query("SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='timetable_digests' AND column_name='last_week'")->fetchColumn())
        $db->exec("ALTER TABLE timetable_digests ADD COLUMN last_week MEDIUMTEXT NULL");
    if (!$db->query("SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='events' AND column_name='reminder_at'")->fetchColumn())
        $db->exec("ALTER TABLE events ADD COLUMN reminder_at DATETIME NULL");
    $db->exec("CREATE TABLE IF NOT EXISTS campus_event_answers (
        school_id BIGINT NOT NULL, event_id BIGINT NOT NULL, user_id BIGINT NOT NULL,
        attending TINYINT NOT NULL, PRIMARY KEY(school_id,event_id,user_id)
    ) ENGINE=InnoDB");
};
