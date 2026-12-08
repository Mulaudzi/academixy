<?php
declare(strict_types=1);

require_once __DIR__.'/ApiResponse.php';

final class DbeSchoolDirectory
{
    private const PROVINCE = [
        1=>'Western Cape',2=>'Eastern Cape',3=>'Northern Cape',4=>'Free State',5=>'KwaZulu-Natal',
        6=>'North West',7=>'Gauteng',8=>'Mpumalanga',9=>'Limpopo',
    ];
    private const PUBLIC_FIELDS = 'nat_emis, official_name, province, district, circuit, sector, phase, status,
        street_address, town_city, postal_code, telephone, latitude, longitude';
    private const OPEN = "(status IS NULL OR status LIKE 'Open%')";

    public function __construct(private PDO $db) {}

    private static function scope(): string
    {
        return getenv('APP_ENV')==='local' ? '1=1' : 'is_sample=0';
    }

    private function ready(): void
    {
        if (!$this->db->query('SELECT 1 FROM dbe_schools WHERE '.self::scope().' LIMIT 1')->fetchColumn()) {
            throw new DomainException('The DBE school directory is not available. Try again later.',503);
        }
    }

    public static function validEmis(mixed $emis): bool
    {
        return is_string($emis) && preg_match('/\A[1-9][0-9]{8}\z/D',$emis)===1;
    }

    public function search(mixed $query,mixed $province): array
    {
        if (!is_string($query) || !is_string($province) || mb_strlen($query)>100
            || ($province!=='' && !in_array($province,self::PROVINCE,true))) {
            throw new DomainException('Enter a school name or National EMIS number and a valid province.',422);
        }
        $query = trim($query);
        if (mb_strlen($query)<3) return [];
        $this->ready();
        $escaped = strtr($query,['!'=>'!!','%'=>'!%','_'=>'!_']);
        $where = self::scope().' AND '.self::OPEN;
        $params = [];
        if ($province!=='') {
            $where .= ' AND province=?';
            $params[] = $province;
        }
        $order = 'official_name,nat_emis';
        if (ctype_digit($query)) {
            if (strlen($query)>9 || $query[0]==='0') return [];
            $where .= ' AND nat_emis LIKE ?';
            $params[] = $query.'%';
        } else {
            $where .= " AND official_name LIKE ? ESCAPE '!'";
            $params[] = '%'.$escaped.'%';
            $order = "CASE WHEN official_name LIKE ? ESCAPE '!' THEN 0 ELSE 1 END,".$order;
            $params[] = $escaped.'%';
        }
        $stmt = $this->db->prepare('SELECT '.self::PUBLIC_FIELDS." FROM dbe_schools WHERE $where ORDER BY $order LIMIT 15");
        $stmt->execute($params);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function validate(mixed $emis): array
    {
        if (!self::validEmis($emis)) throw new DomainException('Enter a 9-digit National EMIS number starting with 1 to 9.',422);
        $this->ready();
        $this->assertAvailable($emis);
        $school = $this->lookup($emis);
        if (!$school) return ApiResponse::error('This school is not in the current DBE masterlist.',404,['reason'=>'not_listed']);
        return ApiResponse::success($school);
    }

    private function lookup(string $emis): ?array
    {
        $stmt = $this->db->prepare('SELECT '.self::PUBLIC_FIELDS.', '.self::OPEN.' AS registration_open FROM dbe_schools
            WHERE nat_emis=? AND '.self::scope());
        $stmt->execute([$emis]);
        $record = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$record) return null;
        if (!(bool)$record['registration_open']) {
            throw new DomainException('This EMIS number is listed by DBE but is not open for registration.',409);
        }
        unset($record['registration_open']);
        return $record;
    }

    private function assertAvailable(string $emis): void
    {
        $stmt = $this->db->prepare('SELECT 1 FROM school_dbe_registrations WHERE emis_number=?
            UNION ALL SELECT 1 FROM schools s WHERE s.registration_number=?
                AND NOT EXISTS (SELECT 1 FROM school_dbe_registrations d WHERE d.school_id=s.id) LIMIT 1');
        $stmt->execute([$emis,$emis]);
        if ($stmt->fetchColumn()) throw new DomainException('This EMIS number is already registered in Academixy.',409);
    }

    public function registration(array &$input): array
    {
        $emis = $input['emis_number'] ?? null;
        if (!self::validEmis($emis)) throw new DomainException('Enter a 9-digit National EMIS number starting with 1 to 9.',422);
        $manual = $input['is_manual_override'] ?? false;
        if (!is_bool($manual)) throw new DomainException('Choose how to verify your school.',422);
        $this->ready();
        $this->assertAvailable($emis);
        $school = $this->lookup($emis);
        if ($manual && $school) throw new DomainException('Select the matching school from the DBE masterlist.',409);
        if (!$manual && !$school) throw new DomainException('No DBE match. Select School not listed and attach your EMIS proof.',422);
        if ($school) {
            foreach (['official_name'=>'school_name','province'=>'province','town_city'=>'city',
                'street_address'=>'address','telephone'=>'school_phone'] as $from=>$to) {
                $input[$to] = $school[$from] ?? '';
            }
        } elseif (($input['province'] ?? null)!==self::PROVINCE[(int)$emis[0]]) {
            throw new DomainException('The National EMIS number and selected province do not match.',422);
        }

        $documents = [];
        if ($manual) {
            foreach (['emis_proof','supporting'] as $field) {
                $bytes = self::readDocument($field);
                if ($bytes!==null) $documents[$field] = $bytes;
            }
            if (!isset($documents['emis_proof'])) throw new DomainException('Upload the school’s EMIS allocation certificate or provincial registration letter as a PDF.',422);
        }
        $details = ['emis_number'=>$emis,'validation_status'=>$manual?'pending_review':'masterlist_matched'];
        foreach (['district'=>160,'sector'=>80,'phase'=>100,'postal_code'=>10] as $field=>$limit) {
            $value = $manual ? ($input[$field] ?? null) : $school[$field];
            if ($field === 'postal_code') {
                $value = self::registrationPostalCode($input[$field] ?? null, $school[$field] ?? null);
            }
            if ($value!==null && (!is_string($value) || mb_strlen($value)>$limit || preg_match('/[\p{Cc}\p{Cf}]/u',$value))) {
                throw new DomainException('Enter valid school directory details.',422);
            }
            $details[$field] = $value==='' ? null : $value;
        }
        return [$details,$documents];
    }

    private static function registrationPostalCode(mixed $entered, ?string $official): ?string
    {
        if ($entered === null || $entered === '') return $official;
        if (!is_string($entered)) throw new DomainException('Enter a 4-digit postal code.',422);
        $entered = trim($entered);
        if ($entered === '' || $entered === trim($official ?? '')) return $official;
        if (!preg_match('/^[0-9]{4}$/D',$entered)) throw new DomainException('Enter a 4-digit postal code.',422);
        return $entered;
    }

    private static function readDocument(string $field): ?string
    {
        $file = $_FILES[$field] ?? null;
        if ($file===null || ($file['error']??null)===UPLOAD_ERR_NO_FILE) return null;
        if (($file['error']??null)!==UPLOAD_ERR_OK || !is_int($file['size']??null)
            || $file['size']<1 || $file['size']>2*1024*1024
            || !is_string($file['tmp_name']??null) || !is_uploaded_file($file['tmp_name'])) {
            throw new DomainException('Each supporting document must be a PDF no larger than 2 MB.',422);
        }
        $bytes = file_get_contents($file['tmp_name']);
        if (!is_string($bytes) || strlen($bytes)!==$file['size'] || !self::looksLikePdf($bytes)
            || (class_exists('finfo') && (new finfo(FILEINFO_MIME_TYPE))->buffer($bytes)!=='application/pdf')) {
            throw new DomainException('Upload a valid PDF.',422);
        }
        return $bytes;
    }

    private static function looksLikePdf(string $bytes): bool
    {
        // Files remain untrusted evidence and are never rendered by Academixy.
        if (!preg_match('/\A%PDF-(?:1\.[0-7]|2\.0)[\r\n]/D',$bytes)
            || !preg_match('/startxref\s+([0-9]{1,10})\s+%%EOF[\x00\t\r\n\f ]*\z/D',substr($bytes,-2048),$trailer)) {
            return false;
        }
        $offset = (int)$trailer[1];
        if ($offset<9 || $offset>=strlen($bytes)) return false;
        $xref = substr($bytes,$offset,4096);
        return preg_match('/\Axref\s+[0-9]+\s+[0-9]+\s/D',$xref)===1
            || preg_match('/\A[0-9]+\s+[0-9]+\s+obj\s*<<[^\x00]*?\/Type\s*\/XRef\b/sD',$xref)===1;
    }

    public function persist(int $school,int $owner,array $metadata,array $documents): void
    {
        try {
            $this->db->prepare('INSERT INTO school_dbe_registrations
                (school_id,admin_user_id,emis_number,validation_status,district,sector,phase,postal_code)
                VALUES (?,?,?,?,?,?,?,?)')->execute([$school,$owner,...array_values($metadata)]);
        } catch (PDOException $error) {
            if ($error->getCode()==='23000' && (int)($error->errorInfo[1]??0)===1062) {
                throw new DomainException('This EMIS number is already registered in Academixy.',409, $error);
            }
            throw $error;
        }
        $insert = $this->db->prepare('INSERT INTO school_dbe_registration_documents
            (school_id,document_kind,file_sha256,pdf) VALUES (?,?,?,?)');
        foreach ($documents as $kind=>$pdf) $insert->execute([$school,$kind,hash('sha256',$pdf),$pdf]);
    }
}
