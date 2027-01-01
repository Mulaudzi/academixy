<?php
declare(strict_types=1);
require_once __DIR__.'/ModuleScanner.php';

final class ModuleMaterials
{
    private const FILTER='school_id=? AND class_id=? AND subject_id=?';
    private const LIVE='visible_at IS NOT NULL AND visible_at<=UTC_TIMESTAMP()';
    private const LIMIT=52428800;
    private const SCHOOL_LIMIT=5368709120;
    public function __construct(private PDO $db,private array $scope,private array $actor,private bool $manage) {}

    private function sql(string $sql,array $args): PDOStatement
    {
        $q=$this->db->prepare($sql);
        $q->execute($args);
        return $q;
    }

    private function folders(): array
    {
        $saved=$this->sql('SELECT folders FROM academic_folders WHERE '.self::FILTER,$this->scope)->fetchColumn();
        if ($saved) return json_decode($saved,true,16,JSON_THROW_ON_ERROR);
        $result=[];
        foreach (['Textbooks','Notes','Slides','Past papers','Practice','Recordings'] as $name) {
            $result[]=['id'=>strtolower(str_replace(' ','-',$name)),'name'=>$name,'parent'=>''];
        }
        return $result;
    }

    private function familyBooks(): string
    {
        return $this->actor['role']==='parent' ? " AND folder='textbooks' AND mime='application/pdf'" : '';
    }

    private function open(int $id): array
    {
        $row=$this->sql('SELECT * FROM academic_materials WHERE '.self::FILTER.$this->familyBooks().' AND id=?'.($this->manage?'':' AND '.self::LIVE),
            [...$this->scope,$id])->fetch(PDO::FETCH_ASSOC);
        if (!$row) throw new DomainException('Access denied',403);
        if ($this->actor['role']==='student') {
            $this->sql('INSERT IGNORE INTO academic_material_views(material,viewer) VALUES (?,?)',[$id,$this->actor['user_id']]);
        }
        if ($row['link']) return ApiResponse::success(['link'=>$row['link']]);
        while (ob_get_level()) ob_end_clean();
        header('Content-Type: '.$row['mime']);
        header('Content-Length: '.$row['bytes']);
        header('X-Content-Type-Options: nosniff');
        header('Content-Disposition: attachment; filename="material"');
        for ($part=0,$size=0;$size<$row['bytes'];$part++) {
            $bytes=$this->sql('SELECT payload FROM academic_material_parts WHERE material=? AND part=?',[$id,$part])->fetchColumn();
            if (!$bytes) break;
            echo $bytes;
            $size+=strlen($bytes);
        }
        exit;
    }

    private function upload(): array
    {
        $file=$_FILES['file']??[];
        if (($file['error']??null)!==UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])
            || !$file['size'] || $file['size']>self::LIMIT) throw new DomainException('Choose a file up to 50 MB.',422);
        $path=$file['tmp_name'];
        $ext=strtolower(pathinfo($file['name'],PATHINFO_EXTENSION));
        require_once __DIR__.'/UploadPathService.php';
        // Shared hosts may lack Fileinfo. Keep the byte checks and mandatory
        // scanner, and fail closed when the format cannot be verified.
        $type=UploadPathService::detectUploadedMime($path);
        if (!$type && !class_exists('finfo') && in_array($ext,['mp3','wav','mp4'],true)) {
            throw new DomainException('Media validation is unavailable. No file saved.',503);
        }
        $office=['docx'=>['word/document.xml','wordprocessingml.document'],
            'pptx'=>['ppt/presentation.xml','presentationml.presentation'],'xlsx'=>['xl/workbook.xml','spreadsheetml.sheet']];
        $allowed=['pdf'=>'application/pdf','png'=>'image/png','jpg'=>'image/jpeg','jpeg'=>'image/jpeg',
            'webp'=>'image/webp','mp3'=>'audio/mpeg','wav'=>'audio/x-wav','mp4'=>'video/mp4'];
        if (!isset($office[$ext]) && (!$type || ($allowed[$ext]??null)!==$type)) throw new DomainException('Unsupported or mismatched file.',422);
        ModuleScanner::verify($path);
        if (isset($office[$ext])) {
            $zip=new ZipArchive();
            if ($zip->open($path)!==true || $zip->locateName('[Content_Types].xml')===false ||
                $zip->locateName($office[$ext][0])===false) throw new DomainException('Invalid Office document.',422);
            for ($i=0;$i<$zip->numFiles;$i++) {
                if (str_ends_with(strtolower($zip->getNameIndex($i)),'vbaproject.bin')) throw new DomainException('Macros are unsupported.',422);
            }
            $zip->close();
            $type='application/vnd.openxmlformats-officedocument.'.$office[$ext][1];
        }
        return [$path,$type,$file['size']];
    }

    private function visible(array $input): ?string
    {
        $when=$input['visibility']??'draft';
        if ($when==='draft') return null;
        if ($when==='visible') return gmdate('Y-m-d H:i:s');
        $date=is_string($when)?DateTimeImmutable::createFromFormat('!Y-m-d\TH:i:s.v\Z',$when,new DateTimeZone('UTC')):false;
        if (!$date || $date->format('Y-m-d\TH:i:s.v\Z')!==$when) throw new DomainException('Choose a valid release date.',422);
        return $date->format('Y-m-d H:i:s');
    }

    private function saveFolders(array $rows): void
    {
        if (count($rows)>100 || !array_is_list($rows)) throw new DomainException('Use up to 100 folders.',422);
        $ids=[];
        foreach ($rows as $folder) {
            $id=$folder['id']??'';
            $name=$folder['name']??'';
            if (!is_string($id) || !preg_match('/^[a-z][a-z0-9-]{0,31}$/D',$id) || isset($ids[$id])
                || !is_string($name) || !trim($name) || mb_strlen($name)>80 || !is_string($folder['parent']??null)
                || count($folder)!==3) throw new DomainException('Invalid folder.',422);
            $ids[$id]=$folder['parent'];
        }
        foreach ($ids as $parent) {
            if ($parent!=='' && ($ids[$parent]??null)!=='') throw new DomainException('Folders can be two levels deep.',422);
        }
        $used=$this->sql('SELECT DISTINCT folder FROM academic_materials WHERE '.self::FILTER,$this->scope)->fetchAll(PDO::FETCH_COLUMN);
        if (array_diff($used,array_keys($ids)) || ($ids['recordings']??null)!=='') throw new DomainException('Keep Recordings and folders with content.',422);
        $this->sql('INSERT INTO academic_folders VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE folders=VALUES(folders)',
            [...$this->scope,json_encode($rows,JSON_THROW_ON_ERROR)]);
    }

    public function handle(string $method,array $input,int $sourceClass): array
    {
        $scope=self::FILTER;
        if ($method==='GET') {
            if (isset($input['open'])) return $this->open((int)$input['open']);
            $editor=$this->manage && empty($input['preview']);
            $stats=$editor?',(SELECT COUNT(*) FROM academic_material_views WHERE material=m.id) AS opens':'';
            $items=$this->sql("SELECT id,folder,title,mime,bytes,visible_at,(".self::LIVE.") AS live$stats FROM academic_materials m WHERE ".$scope.
                $this->familyBooks().($editor?'':' AND '.self::LIVE).' ORDER BY id DESC',$this->scope)->fetchAll(PDO::FETCH_ASSOC);
            return ApiResponse::success(['folders'=>$this->familyBooks() ? [['id'=>'textbooks','name'=>'Textbooks','parent'=>'']] : $this->folders(),'items'=>$items,'editable'=>$editor]);
        }
        if (!$this->manage) throw new DomainException('Teaching access required.',403);
        $action=$input['action']??'';
        [$file,$mime,$size]=$action==='upload'?$this->upload():[null,'link',0];
        $this->db->beginTransaction();
        try {
            $this->sql('SELECT id FROM schools WHERE id=? FOR UPDATE',[$this->scope[0]])->fetchColumn();
            require_once __DIR__.'/SchoolOperations.php';
            $ops=new SchoolOperations($this->db,$this->actor);
            $ops->requireWrite();
            $ops->need('materials.share');
            $folders=$this->folders();
            if ($action==='folders' && is_array($input['folders']??null)) {
                if ($folders!==($input['previous']??null)) throw new DomainException('Folders changed. Refresh and retry.',409);
                $this->saveFolders($input['folders']);
            } elseif ($action==='release') {
                $id=(int)($input['id']??0);
                $this->sql("UPDATE academic_materials SET visible_at=? WHERE $scope AND id=?",[$this->visible($input),...$this->scope,$id]);

            } elseif (in_array($action,['upload','link','copy'],true)) {
                $folder=$input['folder']??'';
                if (!in_array($folder,array_column($folders,'id'),true)) throw new DomainException('Select a folder.',422);
                $title=$input['title']??'';
                $link=null;
                if ($action==='copy') {
                    $source=$this->sql("SELECT * FROM academic_materials WHERE $scope AND id=?",[$this->scope[0],$sourceClass,$this->scope[2],(int)($input['id']??0)])->fetch(PDO::FETCH_ASSOC);
                    if (!$source) throw new DomainException('Access denied',403);
                    [$title,$link,$mime,$size]=[$source['title'],$source['link'],$source['mime'],$source['bytes']];
                }
                if (!is_string($title) || !trim($title) || mb_strlen($title)>180) throw new DomainException('Enter a shorter title.',422);
                if ($action==='link') {
                    $link=$input['url']??'';
                    if (!is_string($link) || strlen($link)>2048 || !filter_var($link,FILTER_VALIDATE_URL) || !str_starts_with($link,'https://'))
                        throw new DomainException('Enter an HTTPS address.',422);
                }
                if ($file) {
                    $hash=hash_file('sha256',$file);
                    if (!$hash) throw new DomainException('Cannot verify this upload. Retry.',422);
                    $receipt=hash('sha256',json_encode([...$this->scope,$folder,$title,$hash],JSON_THROW_ON_ERROR));
                    $existing=$this->sql('SELECT material_id FROM school_material_receipts WHERE school_id=? AND author=? AND fingerprint=?',
                        [$this->scope[0],$this->actor['user_id'],$receipt])->fetchColumn();
                    if ($existing) {
                        $this->db->commit();
                        return ApiResponse::success(['saved'=>true,'replayed'=>true,'id'=>(int)$existing]);
                    }
                }
                $used=$this->sql('SELECT SUM(bytes) FROM academic_materials WHERE school_id=?',[$this->scope[0]])->fetchColumn();
                if ((int)$used+$size>self::SCHOOL_LIMIT) throw new DomainException('School storage limit of 5 GB reached.',413);
                $this->sql('INSERT INTO academic_materials(school_id,class_id,subject_id,folder,title,mime,bytes,link,visible_at,author_id) VALUES(?,?,?,?,?,?,?,?,?,?)',
                    [...$this->scope,$folder,$title,$mime,$size,$link,$action==='copy'?null:$this->visible($input),$this->actor['user_id']]);
                $id=$this->db->lastInsertId();
                if ($action==='copy') {
                    $this->sql('INSERT INTO academic_material_parts SELECT ?,part,payload FROM academic_material_parts WHERE material=?',[$id,$source['id']]);
                } elseif ($file) {
                    $this->sql('INSERT INTO school_material_receipts(school_id,author,fingerprint,material_id) VALUES (?,?,?,?)',
                        [$this->scope[0],$this->actor['user_id'],$receipt,$id]);
                    $handle=fopen($file,'rb');
                    try {
                        for ($part=0,$read=0;$read<$size;$part++) {
                            $bytes=fread($handle,1048576);
                            if ($bytes===false || $bytes==='') throw new DomainException('Upload incomplete.',422);
                            $this->sql('INSERT INTO academic_material_parts VALUES (?,?,?)',[$id,$part,$bytes]);
                            $read+=strlen($bytes);
                        }
                    } finally { fclose($handle); }
                }
            } else throw new DomainException('Choose a valid action.',422);
            $this->db->commit();
        } catch (Throwable $error) {
            $this->db->rollBack();
            throw $error;
        }
        return ApiResponse::success(['saved'=>true]);
    }
}
