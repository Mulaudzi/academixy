<?php
declare(strict_types=1);

require_once __DIR__.'/SchoolOperations.php';
require_once __DIR__.'/LearningPdf.php';

/** A shared employment folder, isolated from personal uploads and learner files. */
final class SchoolEmployment
{
    public function __construct(private SchoolOperations $o) {}

    private function subject(array $input): int
    {
        $o=$this->o;
        if (!$o->ownSession) SchoolOperations::deny();
        $o->employee($o->user);
        $id=filter_var($input['employee']??$o->user,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        if (!$id) SchoolOperations::deny();
        if ($id!==$o->user) {
            $o->need('staff.profiles');
            $o->need('staff.documents');
            if (!SchoolRolePolicy::includes($o,'staff.profiles',$o->user,$id) || !SchoolRolePolicy::includes($o,'staff.documents',$o->user,$id)) SchoolOperations::deny();
            $o->employee($id);
        }
        return $id;
    }

    public function listing(array $input): array
    {
        $o=$this->o;
        $id=$this->subject($input);
        $files=$o->rows('SELECT file_key,label,bytes,created_on,author_id FROM school_employment_documents
            WHERE school_id=? AND employee_id=? AND withdrawn_on IS NULL ORDER BY created_on DESC,file_key DESC',[$o->school,$id]);
        $canWrite=($o->actor['school_access_level']??'view')!=='view' && $o->member($o->user)['access_level']!=='view';
        foreach ($files as &$file) {
            $file['withdraw']=$canWrite && ($o->owner || (int)$file['author_id']===$o->user);
            unset($file['author_id']);
        }
        return ['id'=>$id,'can_attach'=>$canWrite,'files'=>$files];
    }

    public function attach(array $input): array
    {
        $o=$this->o;
        $o->requireWrite();
        $id=$this->subject($input);
        [$bytes,$label,$digest]=LearningPdf::document();
        $previous=$o->rows('SELECT file_key,withdrawn_on FROM school_employment_documents
            WHERE school_id=? AND employee_id=? AND content_digest=?',[$o->school,$id,$digest]);
        if ($previous) {
            if ($previous[0]['withdrawn_on']!==null) throw new DomainException('This file was withdrawn. Choose a revised document.',409);
            return ['file_key'=>$previous[0]['file_key'],'replayed'=>true];
        }
        $used=$o->rows('SELECT SUM(bytes) total,SUM(CASE WHEN employee_id=? AND withdrawn_on IS NULL THEN 1 ELSE 0 END) files
            FROM school_employment_documents WHERE school_id=?',[$id,$o->school])[0];
        if ((int)$used['files']>=10 || (int)$used['total']+strlen($bytes)>5368709120) {
            throw new DomainException('Employment document storage is full. Each person has ten active files. The school has 5 GB including withdrawn records.',413);
        }
        require_once __DIR__.'/ModuleScanner.php';
        ModuleScanner::verify($_FILES['file']['tmp_name']);
        $key=bin2hex(random_bytes(16));
        $o->write('INSERT INTO school_employment_documents(file_key,school_id,employee_id,author_id,content_digest,label,bytes,body,created_on)
            VALUES (?,?,?,?,?,?,?,?,?)',[$key,$o->school,$id,$o->user,$digest,$label,strlen($bytes),$bytes,gmdate('Y-m-d H:i:s')]);
        $o->event('employment.attached',$key,['employee'=>$id]);
        return ['file_key'=>$key,'replayed'=>false];
    }

    private static function fileKey(array $input): string
    {
        $key=SchoolOperations::text($input,'file',32);
        if (!preg_match('/\A[a-f0-9]{32}\z/',$key)) SchoolOperations::deny();
        return $key;
    }

    public function withdraw(array $input): array
    {
        $o=$this->o;
        $o->requireWrite();
        $id=$this->subject($input);
        $key=self::fileKey($input);
        $file=$o->rows('SELECT author_id,withdrawn_on FROM school_employment_documents
            WHERE school_id=? AND employee_id=? AND file_key=?',[$o->school,$id,$key])[0] ?? null;
        if (!$file || (!$o->owner && (int)$file['author_id']!==$o->user)) SchoolOperations::deny();
        if (!$file['withdrawn_on']) {
            $o->write('UPDATE school_employment_documents SET withdrawn_by=?,withdrawn_on=?
                WHERE school_id=? AND employee_id=? AND file_key=? AND withdrawn_on IS NULL',
                [$o->user,gmdate('Y-m-d H:i:s'),$o->school,$id,$key]);
            $o->event('employment.withdrawn',$key,['employee'=>$id]);
        }
        return ['withdrawn'=>true];
    }

    public function download(array $input): never
    {
        $o=$this->o;
        $id=$this->subject($input);
        $key=self::fileKey($input);
        $file=$o->rows('SELECT body,label,content_digest FROM school_employment_documents
            WHERE school_id=? AND employee_id=? AND file_key=? AND withdrawn_on IS NULL',[$o->school,$id,$key])[0] ?? null;
        if (!$file || !hash_equals($file['content_digest'],hash('sha256',$file['body']))) throw new DomainException('Document unavailable.',404);
        LearningPdf::download($file['body'],$file['label']);
    }
}
