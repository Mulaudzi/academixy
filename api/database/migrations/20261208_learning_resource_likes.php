<?php
declare(strict_types=1);

return static function (PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS class_learning_resource_likes (
        resource_code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        user_id INT NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (resource_code, user_id),
        KEY class_learning_likes_user (user_id),
        FOREIGN KEY (resource_code) REFERENCES class_learning_resources(resource_code) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
};

