<?php
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
require dirname(__DIR__,2).'/api/config/db.php';
$db=getDB();if($db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==getenv('CHECKPOINT_RUN'))exit(78);
$dir='/runtime/avatar-fixtures';if(!is_dir($dir))mkdir($dir,0700);
$image=imagecreatetruecolor(32,16);imagefill($image,0,0,imagecolorallocate($image,30,140,210));
foreach(['png','jpeg','gif','webp']as$format){$function='image'.$format;if(!$function($image,$dir.'/photo.'.$format))exit(1);}
imagedestroy($image);
$wide=imagecreatetruecolor(1200,600);imagefill($wide,0,0,imagecolorallocate($wide,200,80,40));imagejpeg($wide,$dir.'/wide.jpeg');imagedestroy($wide);
echo json_encode(['scope'=>'Generated synthetic test pixels only','gd'=>gd_info(),'dimensions'=>[32,16]]);
