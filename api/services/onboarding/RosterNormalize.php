<?php
declare(strict_types=1);

final class RosterNormalize
{
    private array $records = ['class'=>[], 'guardian'=>[], 'learner'=>[], 'link'=>[]];
    private array $invalid = [];
    private int $skipped = 0;

    public function normalize(array $input, int $year, bool $private): array
    {
        $this->records = ['class'=>[], 'guardian'=>[], 'learner'=>[], 'link'=>[]];
        $this->invalid = [];
        $this->skipped = 0;
        $source = $input['source'];
        $tables = $input['tables'] ?? [];
        $classes = $guardians = $learners = [];
        foreach ($tables['Classes'] ?? [] as $index=>$row) {
            $this->record('classes',$index,function() use ($row,$year,$source,&$classes) {
                $id = $this->external($row['ClassID'] ?? '');
                $classes[$id] = $this->addClass($source,$year,$row['Grade'] ?? '',$row['ClassName'] ?? '',$id);
            });
        }
        foreach ($tables['Parent_Info'] ?? [] as $index=>$row) {
            $this->record('guardians',$index,function() use ($row,$source,$private,&$guardians) {
                $id = $this->external($row['ParentID'] ?? '');
                $address = implode(', ',array_filter([$row['StreetAddress1'] ?? '',$row['Suburb'] ?? '',
                    $row['Town'] ?? '',$row['PostalCode'] ?? ''],fn($value)=>$value !== ''));
                $guardians[$id] = $this->addGuardian($source,$id,$row['FirstName'] ?? '',$row['Surname'] ?? '',
                    $row['TelCell'] ?? '',$row['Email'] ?? '',$private ? $address : '');
            });
        }

        foreach ($input['rows'] ?? $tables['Learner_Info'] ?? [] as $index=>$row) {
            $this->record('learners',$index,function() use ($row,$year,$source,$private,$classes,&$learners) {
                $external = $row['external_id'] ?? $row['LearnerID'] ?? $row['AccessionNo'] ?? '';
                $grade = $row['grade'] ?? $row['Grade'] ?? '';
                $status = strtoupper(trim((string)($row['status'] ?? $row['Status'] ?? '')));
                if ($grade === '' || ($source === 'sasams' && $status !== 'C')
                    || ($status !== '' && !in_array($status,['C','ACTIVE','CURRENT','ENROLLED'],true))) {
                    $this->skipped++;
                    return;
                }
                $aliases = [];
                if ($external !== '') $aliases[$source] = $this->external($external);
                foreach (['lurits'=>[$row['lurits_number'] ?? $row['LURITSNumber'] ?? '',12],
                    'cemis'=>[$row['cemis_number'] ?? '',null]] as $namespace=>[$identifier,$length]) {
                    if ($identifier === '') continue;
                    if ($length && !preg_match('/^[0-9]{'.$length.'}$/D',$identifier)) {
                        throw new DomainException('Invalid LURITS learner identifier.');
                    }
                    $aliases[$namespace] = $this->external($identifier);
                }
                if (!$aliases || ($source === 'lurits_xml' && !isset($aliases['lurits']))) {
                    throw new DomainException('A stable learner identifier is required.');
                }
                $grade = $this->grade($grade);
                $className = $row['class_name'] ?? $row['Class'] ?? '';
                $classId = (string)($row['class_external_id'] ?? $row['ClassID'] ?? '');
                $classKey = $classes[$classId] ?? ($className !== '' ? $this->addClass($source,$year,$grade,$className,$classId) : null);
                $gender = strtolower(trim((string)($row['gender'] ?? $row['Gender'] ?? '')));
                $gender = match ($gender) {
                    'm','male' => 'male', 'f','female' => 'female', 'o','other','x' => 'other',
                    '' => null, default => throw new DomainException('Unknown gender value.'),
                };
                $saId = (string)($row['sa_id'] ?? $row['IDNo'] ?? '');
                $detail = [
                    'first_name'=>$this->displayText($row['first_name'] ?? $row['FirstName'] ?? '',100,true),
                    'last_name'=>$this->displayText($row['last_name'] ?? $row['Surname'] ?? '',100,true),
                    'middle_name'=>$this->displayText($row['middle_name'] ?? $row['SecondName'] ?? '',100),
                    'date_of_birth'=>$this->date($row['date_of_birth'] ?? $row['BirthDate'] ?? ''),
                    'gender'=>$gender,'grade'=>$grade,'home_language'=>$this->displayText($row['home_language'] ?? $row['HomeLanguage'] ?? '',50),
                ];
                $key = $this->add('learner',$aliases,$detail,$classKey,
                    $private && preg_match('/^(?!([0-9])\1{12})[0-9]{13}$/D',$saId) ? ['sa_id'=>$saId] : []);
                if ($external !== '') $learners[(string)$external] = $key;

                $name = (string)($row['guardian_first_name'] ?? '');
                $surname = (string)($row['guardian_last_name'] ?? '');
                if ($name !== '' || $surname !== '' || !empty($row['guardian_id']) || !empty($row['guardian_email']) ||
                    !empty($row['guardian_phone'])) {
                    try {
                        // Missing guardian IDs stay scoped to this learner; shared contact details do not merge people.
                        $id = $row['guardian_id'] ?? '';
                        $guardian = $this->addGuardian($id === '' ? $source.'_household' : $source,
                            $id === '' ? hash('sha256',$key) : $this->external($id),
                            $name,$surname,$row['guardian_phone'] ?? '',$row['guardian_email'] ?? '',
                            $private ? ($row['guardian_address'] ?? '') : '');
                        $this->addLink($key,$guardian,$row['relationship'] ?? '',$row['primary_contact'] ?? '');
                    } catch (DomainException $error) {
                        $this->invalid[] = ['section'=>'guardians','row'=>$index + 2,'reason'=>$error->getMessage()];
                    }
                }
            });
        }
        foreach ($tables['Parent_Child'] ?? [] as $index=>$row) {
            $this->record('relationships',$index,function() use ($row,$learners,$guardians) {
                $learner = $learners[$row['LearnerID'] ?? ''] ?? null;
                $guardian = $guardians[$row['ParentID'] ?? ''] ?? null;
                if (!$learner) {
                    $this->skipped++;
                    return;
                }
                if (!$guardian) throw new DomainException('The guardian reference is missing or invalid.');
                $this->addLink($learner,$guardian,$row['Relation'] ?? '',$row['PrimaryContact'] ?? '');
            });
        }

        // Reclaim unreferenced guardians from the source export, including archived learners' contacts.
        $linked = array_fill_keys(array_column($this->records['link'],'guardian'),true);
        $this->records['guardian'] = array_intersect_key($this->records['guardian'],$linked);
        return ['records'=>$this->records,'skipped'=>$this->skipped,'invalid'=>$this->invalid,
            'source'=>$source,'emis'=>$input['emis']];
    }

    private function record(string $section, int $index, callable $parse): void
    {
        try {
            $parse();
        } catch (DomainException $error) {
            if ($error->getCode() === 409) throw $error;
            $this->invalid[] = ['section'=>$section,'row'=>$index + 2,'reason'=>$error->getMessage()];
        }
    }

    private function addClass(string $source, int $year, string $grade, string $name, string $external): string
    {
        $grade = $this->grade($grade);
        $name = $this->displayText($name,100,true);
        $aliases = ['class_name'=>hash('sha256',$year."\0".mb_strtolower($grade)."\0".mb_strtolower($name))];
        if ($external !== '') $aliases[$source.'_'.$year] = $this->external($external);
        return $this->add('class',$aliases,['name'=>$name,'grade'=>$grade,'academic_year'=>$year]);
    }

    private function addGuardian(string $source, string $id, string $first, string $last, string $phone, string $email, string $address): string
    {
        $email = $this->text($email,254);
        if ($email !== null && !filter_var($email,FILTER_VALIDATE_EMAIL)) throw new DomainException('Invalid guardian email.');
        $phone = $this->text($phone,30);
        if ($phone !== null && !preg_match('/^\+?[0-9][0-9 ()-]{5,29}$/D',$phone)) throw new DomainException('Invalid guardian phone.');
        $address = $this->text($address,800);
        return $this->add('guardian',[$source=>$id],[
            'first_name'=>$this->displayText($first,100,true),'last_name'=>$this->displayText($last,100,true),
            'phone'=>$phone,'email'=>$email,
        ],null,$address === null ? [] : ['address'=>$address]);
    }

    private function add(string $kind, array $ids, array $fields, ?string $class = null, array $private = []): string
    {
        $namespace = array_key_first($ids);
        $key = $namespace.':'.$ids[$namespace];
        $record = compact('ids','fields','class','private');
        $previous = $this->records[$kind][$key] ?? null;
        if ($previous && (array_intersect_assoc($previous['ids'],$ids) === []
            || $previous['fields'] !== $fields || $previous['class'] !== $class || $previous['private'] !== $private
            || array_replace($previous['ids'],$ids) !== ($previous['ids'] + $ids))) {
            throw new DomainException('An identifier appears with conflicting values in the upload.',409);
        }
        if ($previous) $record['ids'] = $previous['ids'] + $ids;
        $this->records[$kind][$key] = $record;
        return $key;
    }

    private function addLink(string $learner,string $guardian,string $relationship,string $primary): void
    {
        $relation = strtolower(trim($relationship)) ?: 'guardian';
        if (!in_array($relation,['father','mother','guardian','grandparent','sibling','other'],true)) $relation = 'other';
        $record = ['learner'=>$learner,'guardian'=>$guardian,'relation'=>$relation,
            'is_primary'=>in_array(strtolower(trim($primary)),['yes','true','1','y'],true)];
        $hash = hash('sha256',$learner."\0".$guardian);
        if (isset($this->records['link'][$hash]) && $this->records['link'][$hash] !== $record) {
            throw new DomainException('A learner and guardian have conflicting relationship details.',409);
        }
        $this->records['link'][$hash] = $record;
    }

    private function text(string $value, int $limit, bool $required = false): ?string
    {
        $value = trim($value);
        if (($required && $value === '') || !mb_check_encoding($value,'UTF-8')
            || mb_strlen($value) > $limit || preg_match('/[\p{Cc}\p{Cf}]/u',$value)) {
            throw new DomainException('A required or allowlisted field is invalid.');
        }
        return $value === '' ? null : $value;
    }

    private function external(string $value): string
    {
        $key = $this->text($value,160,true);
        if (strlen($key) > 160) throw new DomainException('The source identifier is too long.');
        return $key;
    }

    private function displayText(string $value, int $limit, bool $required = false): ?string
    {
        $value = $this->text($value,$limit,$required);
        if ($value !== null && preg_match('/^[=+@-]/D',$value)) {
            throw new DomainException('A display field begins with a spreadsheet formula marker.');
        }
        return $value;
    }

    private function grade(string $value): string
    {
        if (!preg_match('/^(?:grade\s*)?(R|0?[1-9]|1[0-2])$/iD',trim($value),$match)) {
            throw new DomainException('Use Grade R or Grades 1 to 12.');
        }
        return 'Grade '.(strtoupper($match[1]) === 'R' ? 'R' : (int)$match[1]);
    }

    private function date(string $value): ?string
    {
        if ($value === '') return null;
        if (ctype_digit($value) && (int)$value > 1 && (int)$value < 80000) {
            $value = (new DateTimeImmutable('1899-12-30',new DateTimeZone('UTC')))
                ->modify('+'.(int)$value.' days')->format('Y-m-d');
        }
        foreach (['Y-m-d','d/m/Y','Y/m/d'] as $format) {
            $parsed = DateTimeImmutable::createFromFormat('!'.$format,$value);
            if ($parsed && $parsed->format($format) === $value && $parsed->format('Y-m-d') <= date('Y-m-d')
                && $parsed->format('Y-m-d') >= '1900-01-01') return $parsed->format('Y-m-d');
        }
        throw new DomainException('Use an unambiguous learner date of birth.');
    }
}
