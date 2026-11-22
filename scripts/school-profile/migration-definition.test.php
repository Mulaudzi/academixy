<?php
require __DIR__.'/../../api/database/MigrationDefinition.php';

function expect(bool $condition,string $message): void {if(!$condition)throw new RuntimeException($message);}

$legacy=static function(): void {};$resolved=MigrationDefinition::resolve($legacy);
expect($resolved['preflight']===null&&$resolved['apply']===$legacy,'Legacy callable migration was not preserved');
$before=static function(): void {};$apply=static function(): void {};$resolved=MigrationDefinition::resolve(['preflight'=>$before,'apply'=>$apply]);
expect($resolved['preflight']===$before&&$resolved['apply']===$apply,'Preflight migration definition was not preserved');
foreach([null,[],['apply'=>'not-callable'],['preflight'=>'not-callable','apply'=>$apply],['apply'=>$apply,'unexpected'=>true]]as$invalid){$rejected=false;try{MigrationDefinition::resolve($invalid);}catch(RuntimeException){$rejected=true;}expect($rejected,'Invalid migration definition was accepted');}
echo "migration definition: PASS\n";
