<?php
declare(strict_types=1);

require_once __DIR__.'/RosterVault.php';
require_once __DIR__.'/RosterNormalize.php';

final class RosterImport
{
    private const TABLES = ['class'=>'classes','guardian'=>'parents','learner'=>'students'];

    public function __construct(private PDO $db, private RosterVault $vault, private int $school, private int $actor) {}

    public function agreement(): array
    {
        $version = (string)getenv('ROSTER_IMPORT_DPA_VERSION');
        $file = (string)getenv('ROSTER_IMPORT_DPA_PATH');
        $text = $file !== '' && realpath($file) === $file && is_file($file)
            ? file_get_contents($file,false,null,0,131073) : false;
        if (!preg_match('/^[A-Za-z0-9._-]{1,50}$/D',$version) || !is_string($text) || $text === ''
            || strlen($text) > 131072 || !mb_check_encoding($text,'UTF-8')) {
            throw new DomainException('The school import agreement has not been configured.',503);
        }
        $sha = hash('sha256',$text);
        return ['version'=>$version,'sha256'=>$sha,'text'=>$text,'accepted'=>$this->acceptance($version,$sha) !== null];
    }

    public function accept(array $data, string $ip): array
    {
        $agreement = $this->agreement();
        $address = inet_pton($ip);
        if (($data['accepted'] ?? false) !== true || ($data['authorized'] ?? false) !== true || $address === false
            || ($data['version'] ?? '') !== $agreement['version'] || ($data['sha256'] ?? '') !== $agreement['sha256']
            || !in_array($data['lawful_basis'] ?? null,['competent_person_consent','legal_authority'],true)) {
            throw new DomainException('Review the current agreement and confirm your authority and lawful basis.',422);
        }
        $this->db->beginTransaction();
        try {
            $this->lockSchool();
            if ($this->acceptance($agreement['version'],$agreement['sha256']) === null) {
                $this->query('INSERT INTO roster_dpa_acceptances(school_id,accepted_by,agreement_version,agreement_sha256,lawful_basis,accepted_ip)
                    VALUES(?,?,?,?,?,?)',[$this->school,$this->actor,$agreement['version'],$agreement['sha256'],$data['lawful_basis'],$address]);
                $this->audit('agreement.accepted',0);
            }
            $this->db->commit();
            return ['accepted'=>true];
        } catch (Throwable $error) {
            $this->db->rollBack();
            throw $error;
        }
    }

    public function requireAcceptance(): int
    {
        $agreement = $this->agreement();
        return $this->acceptance($agreement['version'],$agreement['sha256'])
            ?? throw new DomainException('An authorized school representative must accept the current agreement.',403);
    }

    public function preview(array $parsed, int $year, int $acceptance): array
    {
        $this->checkEmis($parsed['emis']);
        $roster = (new RosterNormalize())->normalize($parsed,$year,getenv('ROSTER_IMPORT_HIGH_RISK_FIELDS') === '1');
        if (!$roster['records']['learner']) {
            $this->audit('import.no_valid_learners',0);
            return ['counts'=>['new'=>0,'updated'=>0,'unchanged'=>0,'skipped'=>$roster['skipped'],'invalid'=>count($roster['invalid'])],
                'errors'=>array_slice($roster['invalid'],0,100),'ticket'=>null];
        }
        $plan = $this->plan($roster['records'],false);
        $ticket = bin2hex(random_bytes(16));
        $counts = $this->counts($roster,$plan);
        $sealed = $this->vault->seal(['records'=>$roster['records'],'emis'=>$roster['emis'],
            'plan'=>$this->fingerprint($plan),'counts'=>$counts],$this->context($ticket));
        if (strlen($sealed) > 15 * 1024 * 1024) throw new DomainException('This roster is too large to stage.',413);
        $this->db->beginTransaction();
        try {
            $this->lockSchool();
            if ($this->requireAcceptance() !== $acceptance) {
                throw new DomainException('The import agreement changed during upload. Review it and try again.',409);
            }
            $this->query("DELETE FROM roster_import_jobs WHERE school_id=? AND actor_id=? AND state='preview'",[$this->school,$this->actor]);
            $this->query('INSERT INTO roster_import_jobs(school_id,actor_id,acceptance_id,ticket,source,ciphertext,expires_at)
                VALUES(?,?,?,?,?,?,DATE_ADD(NOW(),INTERVAL 15 MINUTE))',
                [$this->school,$this->actor,$acceptance,$ticket,$roster['source'],$sealed]);
            $this->audit('import.preview',count($roster['records']['learner']));
            $this->db->commit();
        } catch (Throwable $error) {
            $this->db->rollBack();
            throw $error;
        }
        return ['ticket'=>$ticket,'counts'=>$counts,'errors'=>array_slice($roster['invalid'],0,100),
            'source'=>$roster['source'],'expires_in_seconds'=>900];
    }

    public function commit(string $ticket): array
    {
        if (!preg_match('/^[a-f0-9]{32}$/D',$ticket)) throw new DomainException('Invalid roster preview ticket.',422);
        $this->db->beginTransaction();
        try {
            $this->lockSchool();
            $acceptance = $this->requireAcceptance();
            $job = $this->query('SELECT state,ciphertext,receipt_json FROM roster_import_jobs
                WHERE school_id=? AND actor_id=? AND acceptance_id=? AND ticket=? AND expires_at>NOW() FOR UPDATE',
                [$this->school,$this->actor,$acceptance,$ticket])->fetch();
            if (!$job) throw new DomainException('This preview expired or belongs to another session.',409);
            if ($job['state'] === 'committed') {
                $this->db->commit();
                return json_decode($job['receipt_json'],true,32,JSON_THROW_ON_ERROR);
            }
            $saved = $this->vault->open($job['ciphertext'],$this->context($ticket));
            $this->checkEmis($saved['emis']);
            $plan = $this->plan($saved['records'],true);
            if (!hash_equals($saved['plan'],$this->fingerprint($plan))) {
                throw new DomainException('The roster changed after preview. Upload the file again to review current changes.',409);
            }
            $this->apply($saved['records'],$plan);
            $count = count($saved['records']['learner']);
            $receipt = ['committed'=>true,'counts'=>$saved['counts']];
            $this->query("UPDATE roster_import_jobs SET ciphertext=NULL,state='committed',receipt_json=?,
                expires_at=DATE_ADD(NOW(),INTERVAL 1 DAY) WHERE school_id=? AND actor_id=? AND ticket=?",
                [json_encode($receipt,JSON_THROW_ON_ERROR),$this->school,$this->actor,$ticket]);
            $this->audit('import.committed',$count);
            $this->db->commit();
            return $receipt;
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $error;
        }
    }

    public function audit(string $action, int $count): void
    {
        $this->query('INSERT INTO roster_audit_events(school_id,actor_id,action,record_count) VALUES(?,?,?,?)',
            [$this->school,$this->actor,$action,$count]);
    }

    private function plan(array $records, bool $lock): array
    {
        $plan = $links = [];
        $suffix = $lock ? ' FOR UPDATE' : '';
        foreach (self::TABLES as $kind=>$table) {
            $used = $claims = [];
            foreach ($records[$kind] as $key=>$record) {
                $matches = [];
                foreach ($record['ids'] as $namespace=>$identifier) {
                    $claim = $namespace."\0".$identifier;
                    if (isset($claims[$claim])) throw new DomainException('Overlapping learner, guardian or class identifiers need review.',409);
                    $claims[$claim] = true;
                    $id = $this->query("SELECT entity_id FROM roster_{$kind}_identities WHERE school_id=? AND namespace=? AND external_id=?".$suffix,
                        [$this->school,$namespace,$identifier])->fetchColumn();
                    if ($id !== false) $matches[(int)$id] = true;
                }
                if ($kind === 'class' && !$matches) {
                    $fields = $record['fields'];
                    $existing = $this->query('SELECT id FROM classes WHERE school_id=? AND grade=? AND name=? AND academic_year=? LIMIT 2'.$suffix,
                        [$this->school,$fields['grade'],$fields['name'],$fields['academic_year']])->fetchAll(PDO::FETCH_COLUMN);
                    foreach ($existing as $id) $matches[(int)$id] = true;
                }
                if (count($matches) > 1) throw new DomainException('Roster identifiers match different records in this school.',409);
                $id = array_key_first($matches);
                if ($id !== null && isset($used[$id])) throw new DomainException('Multiple input rows target the same school record.',409);
                if ($id !== null) $used[$id] = true;
                $fields = $record['fields'];
                if ($kind === 'learner' && $record['class'] !== null) {
                    $fields['class_id'] = $plan['class'][$record['class']]['id'];
                }
                $previous = null;
                $private = false;
                if ($id !== null) {
                    $columns = implode(',',array_keys($fields));
                    $previous = $this->query("SELECT $columns FROM $table WHERE school_id=? AND id=?".$suffix,[$this->school,$id])->fetch();
                    if (!$previous) throw new DomainException('A roster identifier no longer belongs to this school.',409);
                    if ($record['private']) {
                        $sealed = $this->query("SELECT ciphertext FROM roster_{$kind}_private WHERE school_id=? AND entity_id=?".$suffix,
                            [$this->school,$id])->fetchColumn();
                        $private = $sealed === false ? false : $this->vault->open($sealed,$this->fieldContext($kind,$id));
                    }
                }
                $different = $record['private'] && $record['private'] !== $private;
                foreach ($fields as $field=>$value) {
                    // Missing optional cells leave existing values in place.
                    if ($value !== null && (string)$value !== (string)($previous[$field] ?? '')) $different = true;
                    if ($field === 'class_id' && $value === null) $different = true;
                }
                $plan[$kind][$key] = ['id'=>$id,'previous'=>$previous,'private'=>$private,
                    'change'=>$id === null ? 'new' : ($different ? 'updated' : 'unchanged')];
            }
            $plan[$kind] ??= [];
        }
        foreach ($records['link'] as $key=>$link) {
            $student = $plan['learner'][$link['learner']]['id'];
            $parent = $plan['guardian'][$link['guardian']]['id'];
            $links[$key] = $student && $parent
                ? $this->query('SELECT relation,is_primary FROM student_parents WHERE student_id=? AND parent_id=?'.$suffix,[$student,$parent])->fetch()
                : null;
        }
        $plan['link'] = $links;
        return $plan;
    }

    private function apply(array $records, array $plan): void
    {
        $ids = [];
        foreach (self::TABLES as $kind=>$table) {
            foreach ($records[$kind] as $key=>$record) {
                $item = $plan[$kind][$key];
                $id = $item['id'];
                $values = array_filter($record['fields'],static fn($value)=>$value !== null);
                if ($kind === 'learner' && $record['class'] !== null) $values['class_id'] = $ids['class'][$record['class']];
                if ($id === null) {
                    $values['school_id'] = $this->school;
                    $code = substr(bin2hex(random_bytes(7)),0,13);
                    $keyColumn = ['class'=>'class','learner'=>'student','guardian'=>'parent'][$kind];
                    $values[$keyColumn.'_code'] = $code;
                    if ($kind !== 'class') $values[$keyColumn.'_id'] = 'ROSTER-'.$code;
                    $columns = implode(',',array_keys($values));
                    $params = implode(',',array_fill(0,count($values),'?'));
                    $this->query("INSERT INTO $table($columns) VALUES($params)",array_values($values));
                    $id = (int)$this->db->lastInsertId();
                } elseif ($item['change'] === 'updated') {
                    $assign = implode(',',array_map(static fn($field)=>$field.'=?',array_keys($values)));
                    $this->query("UPDATE $table SET $assign WHERE school_id=? AND id=?",
                        [...array_values($values),$this->school,$id]);
                }
                $ids[$kind][$key] = $id;
                foreach ($record['ids'] as $namespace=>$external) {
                    // Existing identities are never reassigned.
                    $this->query("INSERT INTO roster_{$kind}_identities(school_id,entity_id,namespace,external_id)
                        VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE external_id=VALUES(external_id)",
                        [$this->school,$id,$namespace,$external]);
                }
                if ($record['private'] && $record['private'] !== $item['private']) {
                    $this->query("INSERT INTO roster_{$kind}_private(school_id,entity_id,ciphertext)
                        VALUES(?,?,?) ON DUPLICATE KEY UPDATE ciphertext=VALUES(ciphertext)",
                        [$this->school,$id,$this->vault->seal($record['private'],$this->fieldContext($kind,$id))]);
                }
            }
        }
        foreach ($records['link'] as $key=>$link) {
            $student = $ids['learner'][$link['learner']];
            $parent = $ids['guardian'][$link['guardian']];
            $before = $plan['link'][$key];
            if (!$before) {
                $this->query('INSERT INTO student_parents(student_id,parent_id,relation,is_primary,can_pickup,financial_responsible)
                    VALUES(?,?,?,?,FALSE,FALSE)',[$student,$parent,$link['relation'],(int)$link['is_primary']]);
            } elseif ($before['relation'] !== $link['relation'] || (bool)$before['is_primary'] !== $link['is_primary']) {
                $this->query('UPDATE student_parents SET relation=?,is_primary=? WHERE student_id=? AND parent_id=?',
                    [$link['relation'],(int)$link['is_primary'],$student,$parent]);
            }
        }
    }

    private function counts(array $roster,array $plan): array
    {
        $counts = ['new'=>0,'updated'=>0,'unchanged'=>0,'skipped'=>$roster['skipped'],'invalid'=>count($roster['invalid'])];
        foreach ($plan['learner'] as $entry) $counts[$entry['change']]++;
        return $counts + ['classes'=>count($plan['class']),'guardians'=>count($plan['guardian']),'relationships'=>count($plan['link'])];
    }

    private function checkEmis(?string $provided): void
    {
        if ($provided === null) return;
        $expected = $this->query('SELECT emis_number FROM school_dbe_registrations WHERE school_id=?',[$this->school])->fetchColumn();
        if ($provided !== $expected) throw new DomainException('The source EMIS does not match the selected school.',403);
    }

    private function lockSchool(): void
    {
        if (!$this->query('SELECT id FROM schools WHERE id=? FOR UPDATE',[$this->school])->fetchColumn()) {
            throw new DomainException('The selected school is unavailable.',403);
        }
    }

    private function acceptance(string $version, string $sha): ?int
    {
        $id = $this->query('SELECT id FROM roster_dpa_acceptances WHERE school_id=? AND agreement_version=? AND agreement_sha256=?',
            [$this->school,$version,$sha])->fetchColumn();
        return $id === false ? null : (int)$id;
    }

    private function context(string $ticket): string { return "roster:v1:{$this->school}:{$this->actor}:{$ticket}"; }
    private function fieldContext(string $kind,int $id): string { return "roster-private:v1:{$this->school}:{$kind}:{$id}"; }
    private function fingerprint(array $plan): string { return hash('sha256',json_encode($plan,JSON_THROW_ON_ERROR)); }

    private function query(string $sql,array $values): PDOStatement
    {
        $statement = $this->db->prepare($sql);
        $statement->execute($values);
        return $statement;
    }
}
