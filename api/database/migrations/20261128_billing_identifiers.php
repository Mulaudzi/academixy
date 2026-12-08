<?php
/** Add the public identifiers used by the billing controllers, preserving existing values. */
return function(PDO $db): void {
    foreach (['invoices'=>'invoice_code','invoice_items'=>'item_code','payments'=>'payment_code'] as $table=>$column) {
        $existing = $db->query("SHOW COLUMNS FROM `$table`")->fetchAll(PDO::FETCH_COLUMN);
        if (!in_array($column, $existing, true)) {
            $db->exec("ALTER TABLE `$table` ADD COLUMN `$column` VARCHAR(13) NULL UNIQUE");
        }
        $update = $db->prepare("UPDATE `$table` SET `$column`=? WHERE id=? AND `$column` IS NULL");
        do {
            $ids = $db->query("SELECT id FROM `$table` WHERE `$column` IS NULL ORDER BY id LIMIT 500")->fetchAll(PDO::FETCH_COLUMN);
            foreach ($ids as $id) $update->execute(['b'.bin2hex(random_bytes(6)), $id]);
        } while ($ids);
    }
};
