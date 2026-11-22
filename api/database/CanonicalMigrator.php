<?php
require_once __DIR__.'/MigrationDefinition.php';
/** Versioned, fail-closed migration execution. DDL is never represented as transactional. */
class CanonicalMigrator {
    private const META=['schema_migrations','canonical_migration_runs','checkpoint_environment'];

    public static function manifest(): array { return require __DIR__.'/canonical-manifest.php'; }

    public static function tables(PDO $db): array { return $db->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN); }

    public static function definition(PDO $db,string $table): string {
        if (!preg_match('/^[a-z0-9_]+$/',$table)) throw new RuntimeException('Invalid schema identifier');
        $row=$db->query("SHOW CREATE TABLE `{$table}`")->fetch(PDO::FETCH_NUM);
        return preg_replace('/AUTO_INCREMENT=[0-9]+ /','',$row[1]);
    }

    public static function schema(PDO $db): array {
        $out=[];
        foreach (self::tables($db) as $table) if (!in_array($table,self::META,true)) $out[$table]=hash('sha256',self::definition($db,$table));
        ksort($out);return $out;
    }

    public static function triggers(PDO $db): array {
        return $db->query('SELECT TRIGGER_NAME,ACTION_TIMING,EVENT_MANIPULATION,EVENT_OBJECT_TABLE,ACTION_STATEMENT FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME')->fetchAll(PDO::FETCH_ASSOC);
    }

    public static function fingerprint(PDO $db): string { return hash('sha256',json_encode(['tables'=>self::schema($db),'triggers'=>self::triggers($db)])); }

    private static function baseline(PDO $db): void {
        $contract=json_decode(file_get_contents(__DIR__.'/canonical-baseline.json'),true)['tables'];
        $actual=self::schema($db);$expected=array_map(fn($table)=>$table['sha256'],$contract);ksort($expected);
        if ($actual!==$expected) throw new RuntimeException('Core schema drift or missing prerequisite; no automatic adoption');
    }

    public static function statements(string $sql): array {
        $out=[];$buffer='';$quote=null;$length=strlen($sql);
        for ($i=0;$i<$length;$i++) {
            $c=$sql[$i];$next=$sql[$i+1]??'';
            if ($quote!==null) {
                $buffer.=$c;
                if ($c==='\\' && $i+1<$length) {$buffer.=$sql[++$i];continue;}
                if ($c===$quote) {if ($next===$quote) {$buffer.=$sql[++$i];}else $quote=null;}
                continue;
            }
            if ($c==='-' && $next==='-') {while($i<$length && $sql[$i]!=="\n")$i++;$buffer.="\n";continue;}
            if ($c==='/' && $next==='*') {$i+=2;while($i<$length-1 && substr($sql,$i,2)!=='*/')$i++;$i++;continue;}
            if (in_array($c,["'",'"','`'],true)) {$quote=$c;$buffer.=$c;continue;}
            if ($c===';') {if(trim($buffer)!=='')$out[]=trim($buffer);$buffer='';}else $buffer.=$c;
        }
        if ($quote!==null) throw new RuntimeException('Unterminated migration SQL');
        if(trim($buffer)!=='')$out[]=trim($buffer);
        return $out;
    }

    public static function apply(PDO $db,?array $manifest=null,?callable $fault=null): array {
        if (PHP_SAPI!=='cli' || getenv('APP_ENV')!=='local' || getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1') throw new RuntimeException('Local synthetic migration scope required');
        $name=$db->query('SELECT DATABASE()')->fetchColumn();
        if (!is_string($name) || !preg_match('/^academixy_local_[a-z0-9]+$/',$name)) throw new RuntimeException('Database outside isolated migration namespace');
        $manifest=$manifest??self::manifest();$entries=$manifest['migrations'];$byVersion=[];
        foreach($entries as $entry) {
            if(isset($byVersion[$entry['version']]))throw new RuntimeException('Duplicate manifest version');
            $byVersion[$entry['version']]=$entry;
            foreach(array_merge([$entry['file']=>$entry['sha256']],$entry['dependencies']??[]) as $file=>$expected) {
                $path=realpath(__DIR__.'/'.$file);
                if(!$path || !str_starts_with($path,__DIR__.DIRECTORY_SEPARATOR) || hash_file('sha256',$path)!==$expected) throw new RuntimeException('Migration source checksum drift');
            }
        }
        $baselineFile=__DIR__.'/canonical-baseline.json';
        if(hash_file('sha256',$baselineFile)!==$manifest['baseline_contract_sha256'])throw new RuntimeException('Baseline contract checksum drift');
        $lock='academixy-migrate-'.$name;
        $q=$db->prepare('SELECT GET_LOCK(?,0)');$q->execute([$lock]);
        if((int)$q->fetchColumn()!==1)throw new RuntimeException('Migration already running');
        $result=[];
        try {
            $tables=self::tables($db);$saved=[];$runs=[];
            if(in_array('schema_migrations',$tables,true))$saved=$db->query('SELECT version,sha256 FROM schema_migrations')->fetchAll(PDO::FETCH_KEY_PAIR);
            foreach($saved as $version=>$hash)if(!isset($byVersion[$version]) || $byVersion[$version]['sha256']!==$hash)throw new RuntimeException('Unknown applied version or changed applied checksum');
            if(in_array('canonical_migration_runs',$tables,true)) {
                $runs=$db->query('SELECT * FROM canonical_migration_runs')->fetchAll(PDO::FETCH_UNIQUE|PDO::FETCH_ASSOC);
                foreach($runs as $version=>$run)if(!isset($byVersion[$version]) || $run['sha256']!==$byVersion[$version]['sha256'] || $run['status']!=='APPLIED' || !isset($saved[$version]))throw new RuntimeException('Interrupted, failed or inconsistent migration; restore or reviewed successor required');
            }
            $application=array_diff($tables,self::META);$legacyAdoption=false;
            if($application && !$runs) {
                foreach(['20261110_core','20261110_core_integrity','20261110_core_sessions'] as $version)if(!isset($saved[$version]))throw new RuntimeException('Pre-existing schema lacks verified migration prerequisites');
                self::baseline($db);
                if(self::triggers($db))throw new RuntimeException('Untracked core triggers require review');
                $legacyAdoption=true;
            }
            $last=null;
            foreach($entries as $entry)if(isset($runs[$entry['version']]))$last=$runs[$entry['version']];
            if($last && $last['schema_fingerprint']!==self::fingerprint($db))throw new RuntimeException('Applied schema drift detected');
            // Metadata DDL is deliberate and nontransactional, like every schema change below.
            $db->exec('CREATE TABLE IF NOT EXISTS schema_migrations(version VARCHAR(100) PRIMARY KEY,sha256 CHAR(64) NOT NULL,applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
            $db->exec("CREATE TABLE IF NOT EXISTS canonical_migration_runs(version VARCHAR(100) PRIMARY KEY,sha256 CHAR(64) NOT NULL,status VARCHAR(20) NOT NULL,step_count INT NOT NULL DEFAULT 0,started_at DATETIME DEFAULT CURRENT_TIMESTAMP,finished_at DATETIME NULL,schema_fingerprint CHAR(64) NULL,error_code VARCHAR(100) NULL)");
            foreach($entries as $entry) {
                $version=$entry['version'];
                if(isset($saved[$version])) {
                    // Adopt the immutable historical receipt after its baseline was verified.
                    if(!isset($runs[$version]))$db->prepare("INSERT INTO canonical_migration_runs(version,sha256,status,finished_at,schema_fingerprint) VALUES(?,?,'APPLIED',NOW(),?)")->execute([$version,$entry['sha256'],self::fingerprint($db)]);
                    $result[]=['version'=>$version,'status'=>'ALREADY_APPLIED'];continue;
                }
                $phpMigration=null;
                if($entry['kind']==='php'){
                    $phpMigration=MigrationDefinition::resolve(require __DIR__.'/'.$entry['file']);
                    if($phpMigration['preflight'])($phpMigration['preflight'])($db);
                }
                $db->prepare("INSERT INTO canonical_migration_runs(version,sha256,status) VALUES(?,?,'STARTED')")->execute([$version,$entry['sha256']]);
                $step=0;
                $tick=function()use($db,$version,&$step,$fault){$step++;$db->prepare('UPDATE canonical_migration_runs SET step_count=? WHERE version=?')->execute([$step,$version]);if($fault)$fault($version,$step,$db);};
                try {
                    $path=__DIR__.'/'.$entry['file'];
                    if($entry['kind']==='baseline') {
                        if(!$legacyAdoption) {
                            $sql=file_get_contents($path);$end=strpos($sql,'-- DEMO DATA');
                            if($end===false)throw new RuntimeException('Base schema demo boundary missing');
                            foreach(self::statements(substr($sql,0,$end)) as $statement){$db->exec($statement);$tick();}
                        }
                    } elseif($entry['kind']==='php') {
                        ($phpMigration['apply'])($db);$tick();
                    } else {
                        self::baseline($db);
                        foreach(self::statements(file_get_contents($path)) as $statement) {
                            if(!preg_match('/^CREATE TABLE\b/i',$statement))throw new RuntimeException('Unexpected module migration statement');
                            $db->exec($statement);$tick();
                        }
                    }
                    $fingerprint=self::fingerprint($db);
                    $db->prepare('INSERT INTO schema_migrations(version,sha256) VALUES(?,?)')->execute([$version,$entry['sha256']]);
                    $db->prepare("UPDATE canonical_migration_runs SET status='APPLIED',finished_at=NOW(),schema_fingerprint=? WHERE version=?")->execute([$fingerprint,$version]);
                    $saved[$version]=$entry['sha256'];$result[]=['version'=>$version,'status'=>$legacyAdoption && $entry['kind']==='baseline'?'ADOPTED_VERIFIED_CORE':'APPLIED','steps'=>$step];
                } catch(Throwable $e) {
                    try{$db->prepare("UPDATE canonical_migration_runs SET status='FAILED',finished_at=NOW(),error_code=? WHERE version=?")->execute([get_class($e),$version]);}catch(Throwable $ignored){}
                    throw $e; // DDL already committed may remain. Never claim or attempt DDL rollback.
                }
            }
            return ['migrations'=>$result,'tables'=>count(self::tables($db)),'schema_fingerprint'=>self::fingerprint($db),'ddl_transactional'=>false];
        } finally {$q=$db->prepare('SELECT RELEASE_LOCK(?)');$q->execute([$lock]);}
    }
}
