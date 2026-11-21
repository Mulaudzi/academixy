<?php
/** Private local clone workflow. Expected plan SHA is a separate required apply argument. */
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
$mode=$argv[1]??'';$database=$argv[2]??'';
if(!in_array($mode,['plan','apply'],true)||!preg_match('/^academixy_local_ck7[a-z0-9]+$/',$database))exit(78);
$base=getenv('ACADEMIXY_ROOT')?:'/opt/academixy';require $base.'/api/services/GradeReconciler.php';
function runtime7($path){if(!is_string($path)||realpath(dirname($path))!==realpath('/runtime')||!preg_match('/^checkpoint7-[A-Za-z0-9._-]+\.json$/',basename($path)))throw new RuntimeException('Private checkpoint7 runtime path required');return $path;}
$backup=runtime7($argv[3]??'');$input=runtime7($argv[4]??'');$output=runtime7($mode==='plan'?($argv[5]??''):($argv[6]??''));
$fp=fopen($output,'x');if(!$fp)throw new RuntimeException('Existing evidence preserved');chmod($output,0600);
try{
 $db=new PDO('mysql:host=127.0.0.1;port=3306;dbname='.$database.';charset=utf8mb4','root',trim(file_get_contents('/run/secrets/root_db_password')),[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
 $data=json_decode(file_get_contents($input),true,512,JSON_THROW_ON_ERROR);
 if($mode==='plan'){$plan=GradeReconciler::plan($db,$data['decisions'],$backup,$data['reviewer']);$result=['status'=>'PREPARED','plan_sha256'=>hash('sha256',json_encode($plan,JSON_THROW_ON_ERROR)),'plan'=>$plan];}
 else{$expected=$argv[5]??'';if(!preg_match('/^[a-f0-9]{64}$/',$expected)||($data['plan_sha256']??'')!==$expected)throw new RuntimeException('Expected reviewed plan SHA mismatch');$result=['status'=>'APPLIED','receipt'=>GradeReconciler::apply($db,$data['plan'],$expected,$backup)];}
 fwrite($fp,json_encode($result,JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR));fclose($fp);echo json_encode(['status'=>$result['status'],'output'=>basename($output),'plan_sha256'=>$result['plan_sha256']??$result['receipt']['plan_sha256']],JSON_THROW_ON_ERROR)."\n";
}catch(Throwable $e){fwrite($fp,json_encode(['status'=>'REFUSED_OR_FAILED','error'=>$e->getMessage()],JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR));fclose($fp);fwrite(STDERR,$e->getMessage()."\n");exit(1);}
