<?php
require_once __DIR__.'/CanonicalMigrator.php';

/** Logical backup/restore for explicitly isolated synthetic databases, never an in-place reset. */
class CanonicalBackup {
    private static function scope(PDO $db):void {
        $name=$db->query('SELECT DATABASE()')->fetchColumn();
        if(PHP_SAPI!=='cli' || getenv('APP_ENV')!=='local' || getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1' || !preg_match('/^academixy_local_[a-z0-9]+$/',(string)$name))throw new RuntimeException('Isolated backup/restore scope required');
    }
    public static function rows(PDO $db):array {
        $out=[];
        foreach(CanonicalMigrator::tables($db) as $table) {
            $rows=$db->query("SELECT * FROM `$table`")->fetchAll(PDO::FETCH_ASSOC);
            $encoded=array_map(fn($row)=>json_encode($row,JSON_THROW_ON_ERROR),$rows);sort($encoded,SORT_STRING);
            $out[$table]=['rows'=>count($rows),'sha256'=>hash('sha256',json_encode($encoded))];
        }
        ksort($out);return $out;
    }
    public static function save(PDO $db,string $path):array {
        self::scope($db);
        $blocks=[];$data=[];
        foreach(CanonicalMigrator::tables($db) as $table) {
            $ddl=$db->query("SHOW CREATE TABLE `$table`")->fetch(PDO::FETCH_NUM)[1];$blocks[]=$ddl;
            foreach($db->query("SELECT * FROM `$table`")->fetchAll(PDO::FETCH_ASSOC) as $row) {
                $columns=implode(',',array_map(fn($name)=>'`'.$name.'`',array_keys($row)));
                $values=implode(',',array_map(fn($v)=>$v===null?'NULL':$db->quote((string)$v),array_values($row)));
                $data[]="INSERT INTO `$table` ($columns) VALUES ($values)";
            }
        }
        $blocks=array_merge($blocks,$data);$triggerSql=[];
        foreach(CanonicalMigrator::triggers($db) as $trigger) {
            $triggerSql[]='CREATE TRIGGER `'.$trigger['TRIGGER_NAME'].'` '.$trigger['ACTION_TIMING'].' '.$trigger['EVENT_MANIPULATION'].' ON `'.$trigger['EVENT_OBJECT_TABLE'].'` FOR EACH ROW '.$trigger['ACTION_STATEMENT'];
        }
        $payload=['format'=>1,'statements'=>array_merge($blocks,$triggerSql),'row_fingerprints'=>self::rows($db),'schema_fingerprint'=>CanonicalMigrator::fingerprint($db)];
        $receipt=['sha256'=>hash('sha256',json_encode($payload,JSON_THROW_ON_ERROR)),'payload'=>$payload];
        $fp=fopen($path,'x');fwrite($fp,json_encode($receipt,JSON_THROW_ON_ERROR));fclose($fp);chmod($path,0600);
        $sql="-- Synthetic logical backup. Restore only to a newly created, empty isolated schema.\nSET FOREIGN_KEY_CHECKS=0;\n".implode(";\n",$blocks).";\n";
        if($triggerSql)$sql.="DELIMITER $$\n".implode("$$\n",$triggerSql)."$$\nDELIMITER ;\n";
        $sql.="SET FOREIGN_KEY_CHECKS=1;\n";
        $fp=fopen($path.'.sql','x');fwrite($fp,$sql);fclose($fp);chmod($path.'.sql',0600);
        return ['sha256'=>$receipt['sha256'],'tables'=>count($payload['row_fingerprints']),'rows'=>array_sum(array_column($payload['row_fingerprints'],'rows'))];
    }
    public static function restore(PDO $db,string $path):array {
        self::scope($db);
        if(CanonicalMigrator::tables($db))throw new RuntimeException('Restore target must be empty; existing data retained');
        $receipt=json_decode(file_get_contents($path),true,512,JSON_THROW_ON_ERROR);$payload=$receipt['payload'];
        if(hash('sha256',json_encode($payload,JSON_THROW_ON_ERROR))!==$receipt['sha256'])throw new RuntimeException('Backup checksum mismatch');
        // This is deliberate empty-target DDL, not a transaction or rollback promise.
        $db->exec('SET FOREIGN_KEY_CHECKS=0');
        try {foreach($payload['statements'] as $statement) {
            if(!preg_match('/^(CREATE TABLE|CREATE TRIGGER|INSERT INTO)\b/i',$statement))throw new RuntimeException('Unexpected restore statement');
            $db->exec($statement);
        }} finally {$db->exec('SET FOREIGN_KEY_CHECKS=1');}
        if(self::rows($db)!==$payload['row_fingerprints'] || CanonicalMigrator::fingerprint($db)!==$payload['schema_fingerprint'])throw new RuntimeException('Restore readback differs');
        self::foreignKeys($db);
        return ['tables'=>count($payload['row_fingerprints']),'rows'=>array_sum(array_column($payload['row_fingerprints'],'rows')),'verified'=>true,'ddl_transactional'=>false];
    }
    public static function foreignKeys(PDO $db):void {
        $constraints=[];
        foreach($db->query('SELECT TABLE_NAME,CONSTRAINT_NAME,COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY TABLE_NAME,CONSTRAINT_NAME,ORDINAL_POSITION')->fetchAll(PDO::FETCH_ASSOC) as $row)$constraints[$row['TABLE_NAME'].'.'.$row['CONSTRAINT_NAME']][]=$row;
        foreach($constraints as $keys) {
            $child=$keys[0]['TABLE_NAME'];$parent=$keys[0]['REFERENCED_TABLE_NAME'];
            $join=implode(' AND ',array_map(fn($k)=>'c.`'.$k['COLUMN_NAME'].'`=p.`'.$k['REFERENCED_COLUMN_NAME'].'`',$keys));
            $notNull=implode(' AND ',array_map(fn($k)=>'c.`'.$k['COLUMN_NAME'].'` IS NOT NULL',$keys));
            $missing='p.`'.$keys[0]['REFERENCED_COLUMN_NAME'].'` IS NULL';
            if($db->query("SELECT COUNT(*) FROM `$child` c LEFT JOIN `$parent` p ON $join WHERE $notNull AND $missing")->fetchColumn())throw new RuntimeException('Foreign-key restoration readback failed');
        }
    }
}
