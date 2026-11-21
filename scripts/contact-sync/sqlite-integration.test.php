<?php
require_once __DIR__.'/../../api/services/ContactSyncService.php';
function ensure(bool $condition,string $message): void {if(!$condition)throw new RuntimeException($message);}

$db=new PDO('sqlite::memory:');
$db->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);
$db->exec('CREATE TABLE users(id INTEGER PRIMARY KEY,first_name TEXT,last_name TEXT,email TEXT,phone TEXT)');
$db->exec('CREATE TABLE students(id INTEGER PRIMARY KEY,user_id INTEGER,school_id INTEGER,first_name TEXT,last_name TEXT,status TEXT)');
$db->exec("CREATE TABLE contacts(id INTEGER PRIMARY KEY AUTOINCREMENT,school_id INTEGER,user_id INTEGER,source_type TEXT,source_id INTEGER,source_active INTEGER DEFAULT 1,first_name TEXT,last_name TEXT,email TEXT,phone TEXT,contact_type TEXT,created_by INTEGER,is_opted_out INTEGER DEFAULT 0,opted_out_reason TEXT,updated_at TEXT,UNIQUE(school_id,source_type,source_id))");
$db->exec("INSERT INTO users VALUES(10,'Ada','Lovelace','ada@school.test','+27110000000')");
$db->exec("INSERT INTO students VALUES(20,10,1,'Ada','Lovelace','active')");
$sync=new ContactSyncService($db);

$db->beginTransaction();
$first=$sync->syncSourceRecord(1,99,'student',20);
$db->commit();
$row=$db->query('SELECT * FROM contacts')->fetch(PDO::FETCH_ASSOC);
ensure($first===(int)$row['id'],'Initial contact id mismatch');
ensure($row['email']==='ada@school.test' && (int)$row['source_active']===1,'Initial identity or activity mismatch');

$db->exec("UPDATE contacts SET is_opted_out=1,opted_out_reason='Guardian request'");
$db->exec("UPDATE users SET email='ada.updated@school.test',phone='+27110000001' WHERE id=10");
$db->exec("UPDATE students SET first_name='Augusta' WHERE id=20");
$db->beginTransaction();
$second=$sync->syncSourceRecord(1,99,'student',20);
$db->commit();
$row=$db->query('SELECT * FROM contacts')->fetch(PDO::FETCH_ASSOC);
ensure($second===$first && $row['first_name']==='Augusta' && $row['email']==='ada.updated@school.test','Identity update was not synchronized');
ensure((int)$row['is_opted_out']===1 && $row['opted_out_reason']==='Guardian request','Consent state was overwritten');
ensure((int)$db->query('SELECT COUNT(*) FROM contacts')->fetchColumn()===1,'Synchronization duplicated the contact');

$db->exec("UPDATE students SET status='inactive' WHERE id=20");
$db->beginTransaction();$sync->syncSourceRecord(1,99,'student',20);$db->commit();
ensure((int)$db->query('SELECT source_active FROM contacts')->fetchColumn()===0,'Archived source remained active');
$db->exec("UPDATE students SET status='active' WHERE id=20");
$db->beginTransaction();$sync->syncSourceRecord(1,99,'student',20);$db->commit();
$row=$db->query('SELECT source_active,is_opted_out FROM contacts')->fetch(PDO::FETCH_ASSOC);
ensure((int)$row['source_active']===1 && (int)$row['is_opted_out']===1,'Reactivation did not preserve consent state');

echo "contact synchronization SQLite integration: PASS\n";
