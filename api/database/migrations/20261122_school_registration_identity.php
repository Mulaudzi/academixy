<?php
return [
    'preflight'=>function(PDO $db): void {
        $history=json_decode(file_get_contents(__DIR__.'/../canonical-pre-school-registration-identity-manifest.json'),true,512,JSON_THROW_ON_ERROR);
        $current=json_decode(file_get_contents(__DIR__.'/../canonical-manifest.json'),true,512,JSON_THROW_ON_ERROR);
        $count=(int)($history['migration_count']??0);$prefix=array_slice($current['migrations']??[],0,$count);
        if($count!==20||count($prefix)!==$count||hash('sha256',json_encode($prefix,JSON_UNESCAPED_SLASHES))!==($history['migrations_sha256']??null))throw new RuntimeException('School registration identity migration requires the pinned twenty-version predecessor');
        $duplicate=$db->query("SELECT registration_number,COUNT(*) AS duplicate_count FROM schools WHERE registration_number IS NOT NULL GROUP BY registration_number HAVING COUNT(*)>1 LIMIT 1")->fetch(PDO::FETCH_ASSOC);
        if($duplicate)throw new RuntimeException('Duplicate school registration numbers require reviewed reconciliation before the unique constraint can be applied');
    },
    'apply'=>function(PDO $db): void {
        $db->exec('CREATE UNIQUE INDEX uq_schools_registration_number ON schools(registration_number)');
    },
];
