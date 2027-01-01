<?php
declare(strict_types=1);

/** Sender identity only. No mailbox, password, SMTP login or delivery capability. */
final class SchoolSender
{
    public static function choice(SchoolOperations $o):?array
    {
        $row=$o->rows('SELECT local_part,signature,revision FROM school_sender_choices WHERE school_id=?',[$o->school])[0]??null;
        return $row ? $row+['address'=>$row['local_part'].'@academixy.com'] : null;
    }

    public static function save(SchoolOperations $o,array $input):array
    {
        if (!$o->owner) SchoolOperations::deny();
        $o->requireWrite();
        $current=self::choice($o);
        $name=strtolower(SchoolOperations::text($input,'local_part',48));
        if (!preg_match('/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/D',$name) || strlen($name)<3 ||
            preg_match('/^(?:academixy|admin|administrator|abuse|billing|contact|help|hello|info|ieosuia|mail|mailer-daemon|no-?reply|postmaster|privacy|root|sales|security|support|webmaster)(?:[.-]|$)/',$name))
            throw new DomainException('Choose a school name with 3–48 letters, digits, dots or hyphens. System names are reserved.',422);
        if (($input['revision']??'')!==($current['revision']??'') || ($current && $name!==$current['local_part']))
            throw new DomainException('The address is already reserved. Reload school setup.',409);
        $signature=SchoolOperations::text($input,'signature',600,false);
        $revision=bin2hex(random_bytes(16));
        try {
            if ($current) $o->write('UPDATE school_sender_choices SET signature=?,revision=? WHERE school_id=?',[$signature,$revision,$o->school]);
            else $o->write('INSERT INTO school_sender_choices(school_id,local_part,signature,chosen_by,revision) VALUES(?,?,?,?,?)',
                [$o->school,$name,$signature,$o->user,$revision]);
        } catch (PDOException $e) {
            if ($e->getCode()==='23000') throw new DomainException('That address is unavailable. Choose another school name.',409);
            throw $e;
        }
        $o->event('sender.saved',(string)$o->school);
        return ['reserved'=>true];
    }
}
