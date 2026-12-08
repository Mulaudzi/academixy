<?php
declare(strict_types=1);

require_once __DIR__.'/RosterScratch.php';
require_once __DIR__.'/RosterWorker.php';

final class RosterParser
{
    private const MAX_ROWS = 6000;
    private const MAX_COLUMNS = 80;
    private const MAX_UNCOMPRESSED = 36 * 1024 * 1024;
    public const FIELDS = [
        'external_id','first_name','last_name','middle_name','grade','class_name','class_external_id','date_of_birth',
        'gender','home_language','status','lurits_number','cemis_number','sa_id','guardian_id','guardian_first_name',
        'guardian_last_name','guardian_phone','guardian_email','guardian_address','relationship','primary_contact',
    ];

    public function __construct(private RosterScratch $scratch) {}

    public function parse(string $path, string $extension, array $mapping = []): array
    {
        return match ($extension) {
            'csv' => $this->spreadsheet($this->csv($path), $mapping),
            'xlsx' => $this->spreadsheet($this->xlsx($path), $mapping),
            'xml' => $this->xml(file_get_contents($path)),
            'mdb' => $this->mdb($path),
            'zip' => $this->fromArchive($path, $mapping),
            default => throw new DomainException('File type is not supported.', 415),
        };
    }

    private function csv(string $path): array
    {
        $file = fopen($path, 'rb');
        try {
            $firstLine = fgets($file, 16385);
            if (!$firstLine || strlen($firstLine) >= 16384) throw new DomainException('Invalid CSV header.', 422);
            $delimiter = substr_count($firstLine,';') > substr_count($firstLine,',') ? ';' : ',';
            rewind($file);
            $rows = [];
            while (($row = fgetcsv($file, null, $delimiter, '"', '')) !== false) {
                if ($row === [null]) continue;
                if (count($rows) > self::MAX_ROWS || count($row) > self::MAX_COLUMNS) {
                    throw new DomainException('The spreadsheet has too many rows or columns.', 413);
                }
                $rows[] = array_map(fn($cell)=>$this->cell((string)$cell), $row);
            }
            return $rows;
        } finally {
            fclose($file);
        }
    }

    private function xlsx(string $path): array
    {
        $zip = $this->archive($path);
        try {
            $workbook = $zip->getFromName('xl/workbook.xml');
            if ($workbook !== false) {
                $settings = $this->document($workbook)->getElementsByTagNameNS('*','workbookPr')->item(0);
                if ($settings && in_array($settings->getAttribute('date1904'),['1','true'],true)) {
                    throw new DomainException('Save the workbook using the standard 1900 date system.',422);
                }
            }
            $strings = [];
            $text = $zip->getFromName('xl/sharedStrings.xml');
            if ($text !== false) {
                foreach ($this->document($text)->getElementsByTagNameNS('*','si') as $entry) {
                    if (count($strings) >= 120000) throw new DomainException('The XLSX string table is too large.', 413);
                    $strings[] = $this->cell($entry->textContent);
                }
            }
            $sheet = $zip->getFromName('xl/worksheets/sheet1.xml');
            if ($sheet === false) throw new DomainException('The Excel file must contain a first worksheet.', 422);
            $rows = [];
            foreach ($this->document($sheet)->getElementsByTagNameNS('*','row') as $entry) {
                $row = [];
                $next = 0;
                foreach ($entry->childNodes as $node) {
                    if (!$node instanceof DOMElement || $node->localName !== 'c') continue;
                    $ref = $node->getAttribute('r');
                    if (!preg_match('/^([A-Z]{1,3})[1-9][0-9]{0,6}$/D', $ref, $match)) {
                        throw new DomainException('Invalid Excel cell reference.', 422);
                    }
                    $index = 0;
                    foreach (str_split($match[1]) as $letter) $index = $index * 26 + ord($letter) - 64;
                    if ($index <= $next || $index > self::MAX_COLUMNS) throw new DomainException('Invalid or oversized Excel row.', 422);
                    while (++$next < $index) $row[] = '';
                    $type = $node->getAttribute('t');
                    $raw = $node->getElementsByTagNameNS('*','v')->item(0)?->textContent ?? '';
                    if ($node->getElementsByTagNameNS('*','f')->length) throw new DomainException('Save the worksheet with values only. Formula cells are unsupported.', 422);
                    if ($type === 's' && (!ctype_digit($raw) || !array_key_exists((int)$raw,$strings))) {
                        throw new DomainException('Invalid Excel string index.',422);
                    }
                    $row[] = $this->cell(match ($type) {
                        's' => $strings[(int)$raw],
                        'inlineStr' => $node->textContent,
                        default => $raw,
                    });
                }
                if ($row !== []) $rows[] = $row;
                if (count($rows) > self::MAX_ROWS + 1) throw new DomainException('The worksheet has too many rows.',413);
            }
            return $rows;
        } finally {
            $zip->close();
        }
    }

    private function archive(string $path): ZipArchive
    {
        if (!class_exists(ZipArchive::class)) throw new DomainException('ZIP and XLSX processing is unavailable.', 503);
        $zip = new ZipArchive();
        if ($zip->open($path, ZipArchive::RDONLY) !== true) throw new DomainException('Invalid or unreadable ZIP container.',422);
        try {
            $uncompressed = 0;
            $seen = [];
            if ($zip->numFiles > 256) throw new DomainException('The ZIP has too many entries.',413);
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $stat = $zip->statIndex($i);
                if (!$stat || $stat['size'] < 0 || isset($seen[$stat['name']])
                    || preg_match('~(?:^[/\\\\]|[\\\\:]|(?:^|/)\.\.?(?:/|$)|[\x00-\x1f])~',$stat['name'])
                    || ($zip->getExternalAttributesIndex($i,$os,$attributes) && (($attributes >> 16) & 0170000) === 0120000)
                    || ($stat['encryption_method'] ?? 0) !== 0) {
                    throw new DomainException('The ZIP contains an unsupported entry.',422);
                }
                $seen[$stat['name']] = true;
                $uncompressed += $stat['size'];
                if ($uncompressed > self::MAX_UNCOMPRESSED) throw new DomainException('The ZIP expands beyond the allowed size.',413);
            }
            return $zip;
        } catch (Throwable $exception) {
            $zip->close();
            throw $exception;
        }
    }

    private function fromArchive(string $path, array $mapping): array
    {
        $zip = $this->archive($path);
        try {
            $file = null;
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $name = $zip->getNameIndex($i);
                if (str_ends_with($name,'/')) continue;
                if ($file !== null || !preg_match('/\.(mdb|xml|csv|xlsx)$/iD',$name,$match)) {
                    throw new DomainException('Put exactly one supported roster file in the ZIP.',422);
                }
                $file = [$i,strtolower($match[1])];
            }
            if (!$file) throw new DomainException('The ZIP contains no roster file.',422);
            $entry = $zip->getStreamIndex($file[0]);
            if (!$entry) throw new DomainException('Could not read the roster file inside the ZIP.',422);
            try {
                return $this->scratch->withFile($entry, fn($temporary)=>$this->parse($temporary,$file[1],$mapping));
            } finally {
                fclose($entry);
            }
        } finally {
            $zip->close();
        }
    }

    private function document(string $bytes): DOMDocument
    {
        $root = new DOMDocument();
        if (strlen($bytes) > self::MAX_UNCOMPRESSED || !mb_check_encoding($bytes,'UTF-8')
            || str_contains($bytes,"\0") || preg_match('/<!\s*(DOCTYPE|ENTITY)\b/i',$bytes)
            || !@$root->loadXML($bytes, LIBXML_NONET | LIBXML_COMPACT) || $root->doctype !== null) {
            throw new DomainException('Invalid or unsafe XML. Use UTF-8 XML without external definitions.',422);
        }
        return $root;
    }

    private function xml(string $bytes): array
    {
        $doc = $this->document($bytes);
        $root = $doc->documentElement;
        if (!in_array(strtolower($root->localName), ['lurits','luritssubmission','luritsfeedback'], true)) {
            throw new DomainException('This XML layout is not recognized as a LURITS roster.', 422);
        }
        $xsd = (string)getenv('ROSTER_IMPORT_LURITS_XSD');
        if (getenv('APP_ENV') !== 'local' || $xsd !== '') {
            $schema = $xsd === '' ? false : @file_get_contents($xsd,false,null,0,1048577);
            // Allow a pinned, standalone XSD only. Schema imports and external DTDs are deliberately unavailable.
            if (!is_string($schema) || strlen($schema) > 1048576 || preg_match('/\b(?:schemaLocation|DOCTYPE|ENTITY)\b/i',$schema)
                || !@$doc->schemaValidateSource($schema)) {
                throw new DomainException('An approved matching LURITS schema is required for this export.',422);
            }
        }
        $school = $root->getElementsByTagNameNS('*','School')->item(0);
        $emis = $school?->getElementsByTagNameNS('*','EMISNo')->item(0)?->textContent;
        $rows = [];
        foreach ($root->getElementsByTagNameNS('*','Learner') as $learner) {
            $row = [];
            foreach ($learner->childNodes as $child) {
                if ($child instanceof DOMElement) $row[$child->localName] = $this->cell($child->textContent);
            }
            $rows[] = $row;
            if (count($rows) > self::MAX_ROWS) throw new DomainException('The XML has too many learners.',413);
        }
        if (!$rows || !preg_match('/^[1-9][0-9]{8}$/D',(string)$emis)) {
            throw new DomainException('LURITS XML must include the school EMIS and at least one recognized learner.',422);
        }
        return ['source'=>'lurits_xml','emis'=>$emis,'tables'=>['Learner_Info'=>$rows]];
    }

    private function mdb(string $path): array
    {
        $tables = RosterWorker::execute('ROSTER_IMPORT_MDB_WORKER',[$path],[],25,
            'The isolated SA-SAMS reader has not been configured.',
            'Unreadable or password-protected SA-SAMS file. Use a supported unlocked export.');
        if (!is_array($tables) || !isset($tables['General_Info'][0]['EMISNo'], $tables['Learner_Info'])
            || !preg_match('/^[1-9][0-9]{8}$/D',(string)$tables['General_Info'][0]['EMISNo'])) {
            throw new DomainException('Unreadable or password-protected SA-SAMS file. Use a supported unlocked export.',422);
        }
        foreach (['Learner_Info','Parent_Info','Parent_Child','Classes'] as $table) {
            if (count($tables[$table] ?? []) > self::MAX_ROWS) throw new DomainException('The SA-SAMS database has too many records.',413);
        }
        return ['source'=>'sasams','emis'=>(string)$tables['General_Info'][0]['EMISNo'],'tables'=>$tables];
    }

    private function spreadsheet(array $rows, array $mapping): array
    {
        $header = array_shift($rows);
        if (!$header || !$rows) throw new DomainException('Add a header row and at least one learner.',422);
        $names = array_map(static fn($cell)=>preg_replace('/[^a-z0-9]/','',strtolower($cell)), $header);
        $aliases = [
            'external_id'=>['learnerid','studentid','externalid','studentno','admissionnumber','accessionno','learnernumber'],
            'cemis_number'=>['cemisno','cemisnumber'], 'lurits_number'=>['luritsnumber','luritsno'],
            'first_name'=>['firstname','givennames','givenname','name'], 'last_name'=>['surname','lastname','familyname'],
            'middle_name'=>['middlename','secondname'], 'grade'=>['grade','currentgrade'],
            'class_name'=>['class','classname','registerclass'], 'class_external_id'=>['classid','classexternalid'],
            'date_of_birth'=>['dob','birthdate','dateofbirth'], 'gender'=>['gender','sex'],
            'status'=>['status','learnerstatus'], 'home_language'=>['homelanguage'],
            'guardian_id'=>['parentid','guardianid'], 'guardian_first_name'=>['parentfirstname','guardianfirstname'],
            'guardian_last_name'=>['parentsurname','guardiansurname','parentlastname','guardianlastname'],
            'guardian_phone'=>['parenttelcell','parentphone','guardianphone','cellphone'],
            'guardian_email'=>['parentemail','guardianemail'], 'guardian_address'=>['parentaddress','guardianaddress'],
            'relationship'=>['relationship','relation'], 'primary_contact'=>['primarycontact'],
            'sa_id'=>['saidnumber','idno','idnumber'],
        ];
        $guess = [];
        foreach ($aliases as $field=>$values) {
            $matches = array_keys(array_filter($names,fn($name)=>in_array($name,$values,true)));
            if (count($matches) === 1) $guess[$field] = $matches[0];
        }
        $cemis = isset($guess['cemis_number'], $guess['first_name'], $guess['last_name'], $guess['grade']);
        if (!$cemis && $mapping === []) {
            return ['mapping_required'=>true,'headers'=>array_values($header),'suggested'=>$guess];
        }
        $mapping = $mapping ?: $guess;
        if (array_diff(array_keys($mapping), self::FIELDS) || count(array_unique($mapping,SORT_REGULAR)) !== count($mapping)
            || !isset($mapping['first_name'],$mapping['last_name'],$mapping['grade'])
            || !array_intersect(['external_id','lurits_number','cemis_number'],array_keys($mapping))) {
            throw new DomainException('Map first name, surname, grade and at least one learner identifier.',422);
        }
        foreach ($mapping as $column) {
            if (!is_int($column) || !array_key_exists($column,$header)) throw new DomainException('Invalid mapped column.',422);
        }
        $mapped = [];
        foreach ($rows as $row) {
            $mapped[] = array_map(static fn($column)=>$row[$column] ?? '',$mapping);
        }
        return ['source'=>$cemis?'cemis':'spreadsheet','emis'=>null,'rows'=>$mapped];
    }

    private function cell(string $value): string
    {
        if (!mb_check_encoding($value,'UTF-8') || strlen($value) > 4096 || str_contains($value,"\0")) {
            throw new DomainException('Cells must be UTF-8 text within the length limit.',422);
        }
        return trim(preg_replace('/^\xEF\xBB\xBF/','',$value));
    }
}
