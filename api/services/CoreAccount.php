<?php
require_once __DIR__.'/PasswordPolicy.php';
/** Called only by authorized people-management controllers, inside their transaction. */
class CoreAccount {
    public static function sync(PDO $db,?int $userId,array $data): void {
        if(!$userId)return;$fields=[];$values=[];
        foreach(['first_name','last_name','email','phone']as$key)if(array_key_exists($key,$data)){$fields[]="`{$key}`=?";$values[]=$data[$key];}
        if($fields){$values[]=$userId;$db->prepare('UPDATE users SET '.implode(',',$fields).' WHERE id=?')->execute($values);}
    }
    public static function link(PDO $db,array $data,array $actor,string $role): ?int {
        if(empty($data['email']))return null;
        $q=$db->prepare('SELECT id,school_id FROM users WHERE email=?');$q->execute([$data['email']]);$existing=$q->fetch();
        if($existing){
            $q=$db->prepare('SELECT r.role_name FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=?');$q->execute([$existing['id']]);
            if((int)$existing['school_id']!==(int)$actor['school_id']||!in_array($role,$q->fetchAll(PDO::FETCH_COLUMN),true))throw new DomainException('Email belongs to a different account or school');
            return (int)$existing['id'];
        }
        $password=$data['password']??bin2hex(random_bytes(64));
        if(strlen($password)<PasswordPolicy::MINIMUM)throw new DomainException('Password must contain at least 8 characters');
        $q=$db->prepare("INSERT INTO users(email,password,first_name,last_name,phone,school_id,user_code,status) VALUES(?,?,?,?,?,?,?,'active')");
        $q->execute([$data['email'],password_hash($password,PASSWORD_DEFAULT),$data['first_name'],$data['last_name'],$data['phone']??null,$actor['school_id'],substr(bin2hex(random_bytes(7)),0,13)]);$id=(int)$db->lastInsertId();
        $db->prepare('INSERT INTO user_roles(user_id,role_id) SELECT ?,id FROM roles WHERE role_name=?')->execute([$id,$role]);return $id;
    }
}
