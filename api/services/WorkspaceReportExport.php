<?php
declare(strict_types=1);

final class WorkspaceReportExport
{
    public static function download(array $report, string $kind, string $format): never
    {
        $rows = [
            [$report['title']],
            ['Scope',$report['scope']],
            ['Generated (UTC)',$report['generated_at']],
        ];
        if ($report['note']) $rows[] = [$report['note']];
        $rows[] = [];
        $rows[] = ['Metric','Value'];
        array_push($rows, ...$report['cards']);
        foreach ($report['tables'] as $table) {
            $rows[] = [];
            $rows[] = [$table['title']];
            $rows[] = $table['columns'];
            array_push($rows, ...$table['rows']);
        }

        [$bytes,$mime] = match ($format) {
            'csv' => [self::csv($rows),'text/csv; charset=UTF-8'],
            'xlsx' => [self::xlsx($rows),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
            'pdf' => [self::pdf($report),'application/pdf'],
        };
        while (ob_get_level() > 0) ob_end_clean();
        header('Cache-Control: no-store');
        header('Content-Type: '.$mime);
        header('X-Content-Type-Options: nosniff');
        header('Content-Disposition: attachment; filename="academixy-'.$kind.'.'.$format.'"');
        header('Content-Length: '.strlen($bytes));
        echo $bytes;
        exit;
    }

    private static function csv(array $rows): string
    {
        $output = fopen('php://temp','w+');
        if (!$output) throw new RuntimeException('CSV stream failed');
        try {
            fwrite($output,"\xEF\xBB\xBF");
            foreach ($rows as $row) {
                // Spreadsheet programs may parse even quoted CSV cells as formulas.
                $safe = array_map(fn($value) => is_string($value) && preg_match('/\A(?:\s*[=+@-]|[\t\r\n])/u',$value) ? "'".$value : $value,$row);
                fputcsv($output,$safe,',','"','');
            }
            rewind($output);
            return stream_get_contents($output);
        } finally {
            fclose($output);
        }
    }

    private static function xlsx(array $rows): string
    {
        if (!class_exists(ZipArchive::class)) throw new RuntimeException('Excel export is unavailable');
        $path = tempnam(sys_get_temp_dir(),'academixy-report-');
        if ($path === false) throw new RuntimeException('Excel file could not be created');
        try {
            $zip = new ZipArchive();
            if ($zip->open($path,ZipArchive::OVERWRITE) !== true) throw new RuntimeException('Excel archive failed');
            $schema = 'http://schemas.openxmlformats.org';
            $office = $schema.'/officeDocument/2006/relationships';
            $package = $schema.'/package/2006/relationships';
            $spreadsheet = $schema.'/spreadsheetml/2006/main';
            $types = '<Types xmlns="'.$schema.'/package/2006/content-types">'
                .'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                .'<Default Extension="xml" ContentType="application/xml"/>'
                .'<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
                .'<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>';
            $sheet = '<worksheet xmlns="'.$spreadsheet.'"><sheetData>';
            foreach ($rows as $index=>$values) {
                $row = $index+1;
                $sheet .= '<row r="'.$row.'">';
                foreach ($values as $column=>$value) {
                    $cell = chr(65+$column).$row;
                    $sheet .= is_int($value) || is_float($value) ? '<c r="'.$cell.'"><v>'.$value.'</v></c>'
                        : '<c r="'.$cell.'" t="inlineStr"><is><t xml:space="preserve">'.self::escape($value).'</t></is></c>';
                }
                $sheet .= '</row>';
            }
            $sheet .= '</sheetData></worksheet>';
            $files = [
                '[Content_Types].xml'=>$types,
                '_rels/.rels'=>'<Relationships xmlns="'.$package.'"><Relationship Id="rId1" Type="'.$office.'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
                'xl/workbook.xml'=>'<workbook xmlns="'.$spreadsheet.'" xmlns:r="'.$office.'"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>',
                'xl/_rels/workbook.xml.rels'=>'<Relationships xmlns="'.$package.'"><Relationship Id="rId1" Type="'.$office.'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
                'xl/worksheets/sheet1.xml'=>$sheet,
            ];
            foreach ($files as $name=>$xml) {
                if (!$zip->addFromString($name,'<?xml version="1.0" encoding="UTF-8"?>'.$xml)) {
                    $zip->close();
                    throw new RuntimeException('Excel archive failed');
                }
            }
            if (!$zip->close()) throw new RuntimeException('Excel archive failed');
            $bytes = file_get_contents($path);
            if ($bytes === false) throw new RuntimeException('Excel archive failed');
            return $bytes;
        } finally {
            unlink($path);
        }
    }

    private static function pdf(array $report): string
    {
        require_once __DIR__.'/../vendor/tecnickcom/tcpdf/tcpdf.php';
        $pdf = new TCPDF('L');
        $pdf->SetCreator('Academixy');
        $pdf->SetTitle($report['title']);
        $pdf->setPrintHeader(false);
        $pdf->setPrintFooter(false);
        $pdf->AddPage();
        $pdf->SetFont('dejavusans','',10);
        $html = '<h1>'.self::escape($report['title']).'</h1><p>'.self::escape($report['scope']).'</p>'
            .'<p>Generated (UTC) '.self::escape($report['generated_at']).'</p>';
        if ($report['note']) $html .= '<p>'.self::escape($report['note']).'</p>';
        $tables = array_merge([['title'=>'Summary','columns'=>['Metric','Value'],'rows'=>$report['cards']]],$report['tables']);
        foreach ($tables as $table) {
            $html .= '<h2>'.self::escape($table['title']).'</h2><table cellpadding="4" border="1"><thead><tr>';
            foreach ($table['columns'] as $column) $html .= '<th><b>'.self::escape($column).'</b></th>';
            $html .= '</tr></thead><tbody>';
            foreach ($table['rows'] as $row) {
                $html .= '<tr>';
                foreach ($row as $value) $html .= '<td>'.self::escape($value).'</td>';
                $html .= '</tr>';
            }
            $html .= '</tbody></table>';
        }
        $pdf->writeHTML($html);
        return $pdf->Output('report.pdf','S');
    }

    private static function escape(mixed $value): string
    {
        $text = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/u','',(string)$value) ?? '';
        return htmlspecialchars($text,ENT_QUOTES | ENT_SUBSTITUTE | ENT_XML1,'UTF-8');
    }
}
