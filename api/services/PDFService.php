<?php
/**
 * PDF Generation Service
 * Uses TCPDF for generating invoices, report cards, and other documents
 */

require_once __DIR__ . '/../vendor/autoload.php';
require_once __DIR__ . '/../config/db.php';

use TCPDF;

class PDFService {
    private static $instance = null;
    private $db;
    private $uploadPath;

    private function __construct() {
        $this->db = getDB();
        $this->uploadPath = __DIR__ . '/../uploads/';
    }

    public static function getInstance(): PDFService {
        if (self::$instance === null) {
            self::$instance = new PDFService();
        }
        return self::$instance;
    }

    /**
     * Generate Invoice PDF
     */
    public function generateInvoice(int $invoiceId, int $schoolId): array {
        try {
            // Fetch invoice data
            $stmt = $this->db->prepare("
                SELECT i.*, s.first_name as student_first, s.last_name as student_last,
                       s.student_id as student_number, c.name as class_name,
                       sc.name as school_name, sc.address as school_address, 
                       sc.phone as school_phone, sc.email as school_email,
                       sc.logo_path as school_logo
                FROM invoices i
                JOIN students s ON i.student_id = s.id
                LEFT JOIN classes c ON s.class_id = c.id
                JOIN schools sc ON i.school_id = sc.id
                WHERE i.id = ? AND i.school_id = ?
            ");
            $stmt->execute([$invoiceId, $schoolId]);
            $invoice = $stmt->fetch();

            if (!$invoice) {
                return ['success' => false, 'message' => 'Invoice not found'];
            }

            // Fetch invoice items
            $stmt = $this->db->prepare("
                SELECT * FROM invoice_items WHERE invoice_id = ?
            ");
            $stmt->execute([$invoiceId]);
            $items = $stmt->fetchAll();

            // Fetch parent info
            $stmt = $this->db->prepare("
                SELECT p.* FROM parents p
                JOIN student_parents sp ON p.id = sp.parent_id
                JOIN students s ON sp.student_id = s.id
                WHERE s.id = ? AND sp.financial_responsible = 1
                LIMIT 1
            ");
            $stmt->execute([$invoice['student_id']]);
            $parent = $stmt->fetch();

            // Create PDF
            $pdf = new TCPDF(PDF_PAGE_ORIENTATION, PDF_UNIT, PDF_PAGE_FORMAT, true, 'UTF-8', false);
            
            // Set document information
            $pdf->SetCreator('Academixy');
            $pdf->SetAuthor($invoice['school_name']);
            $pdf->SetTitle('Invoice #' . $invoice['invoice_number']);
            $pdf->SetSubject('School Invoice');

            // Remove default header/footer
            $pdf->setPrintHeader(false);
            $pdf->setPrintFooter(false);

            // Set margins
            $pdf->SetMargins(15, 15, 15);
            $pdf->SetAutoPageBreak(TRUE, 25);

            // Add a page
            $pdf->AddPage();

            // School header
            $pdf->SetFont('helvetica', 'B', 20);
            $pdf->SetTextColor(30, 64, 175);
            $pdf->Cell(0, 10, $invoice['school_name'], 0, 1, 'C');
            
            $pdf->SetFont('helvetica', '', 10);
            $pdf->SetTextColor(100, 100, 100);
            $pdf->Cell(0, 5, $invoice['school_address'] ?? '', 0, 1, 'C');
            $pdf->Cell(0, 5, 'Tel: ' . ($invoice['school_phone'] ?? 'N/A') . ' | Email: ' . ($invoice['school_email'] ?? 'N/A'), 0, 1, 'C');

            $pdf->Ln(10);

            // Invoice title
            $pdf->SetFont('helvetica', 'B', 16);
            $pdf->SetTextColor(0, 0, 0);
            $pdf->Cell(0, 10, 'INVOICE', 0, 1, 'C');

            $pdf->Ln(5);

            // Invoice details box
            $pdf->SetFont('helvetica', '', 10);
            $pdf->SetFillColor(245, 245, 245);
            
            // Left column - Bill To
            $pdf->SetFont('helvetica', 'B', 10);
            $pdf->Cell(90, 6, 'BILL TO:', 0, 0);
            $pdf->Cell(90, 6, 'INVOICE DETAILS:', 0, 1);
            
            $pdf->SetFont('helvetica', '', 10);
            $parentName = $parent ? ($parent['first_name'] . ' ' . $parent['last_name']) : 'Parent/Guardian';
            $pdf->Cell(90, 5, $parentName, 0, 0);
            $pdf->Cell(40, 5, 'Invoice #:', 0, 0);
            $pdf->Cell(50, 5, $invoice['invoice_number'], 0, 1);
            
            $pdf->Cell(90, 5, $parent['address'] ?? '', 0, 0);
            $pdf->Cell(40, 5, 'Date:', 0, 0);
            $pdf->Cell(50, 5, date('d M Y', strtotime($invoice['issue_date'])), 0, 1);
            
            $pdf->Cell(90, 5, ($parent['city'] ?? '') . ' ' . ($parent['postal_code'] ?? ''), 0, 0);
            $pdf->Cell(40, 5, 'Due Date:', 0, 0);
            $pdf->Cell(50, 5, date('d M Y', strtotime($invoice['due_date'])), 0, 1);
            
            $pdf->Cell(90, 5, 'Email: ' . ($parent['email'] ?? 'N/A'), 0, 0);
            $pdf->Cell(40, 5, 'Status:', 0, 0);
            $pdf->SetFont('helvetica', 'B', 10);
            $statusColor = $invoice['status'] === 'paid' ? [16, 185, 129] : ($invoice['status'] === 'overdue' ? [239, 68, 68] : [245, 158, 11]);
            $pdf->SetTextColor(...$statusColor);
            $pdf->Cell(50, 5, strtoupper($invoice['status']), 0, 1);
            $pdf->SetTextColor(0, 0, 0);
            
            $pdf->Ln(5);
            
            // Student info
            $pdf->SetFont('helvetica', 'B', 10);
            $pdf->Cell(40, 6, 'Student:', 0, 0);
            $pdf->SetFont('helvetica', '', 10);
            $pdf->Cell(0, 6, $invoice['student_first'] . ' ' . $invoice['student_last'] . ' (' . $invoice['student_number'] . ')', 0, 1);
            
            $pdf->Cell(40, 6, 'Class:', 0, 0);
            $pdf->Cell(0, 6, $invoice['class_name'] ?? 'N/A', 0, 1);

            $pdf->Ln(10);

            // Items table header
            $pdf->SetFont('helvetica', 'B', 10);
            $pdf->SetFillColor(30, 64, 175);
            $pdf->SetTextColor(255, 255, 255);
            $pdf->Cell(90, 8, 'Description', 1, 0, 'L', true);
            $pdf->Cell(30, 8, 'Quantity', 1, 0, 'C', true);
            $pdf->Cell(30, 8, 'Unit Price', 1, 0, 'R', true);
            $pdf->Cell(30, 8, 'Amount', 1, 1, 'R', true);

            // Items
            $pdf->SetFont('helvetica', '', 10);
            $pdf->SetTextColor(0, 0, 0);
            $subtotal = 0;
            
            foreach ($items as $item) {
                $amount = $item['quantity'] * $item['unit_price'];
                $subtotal += $amount;
                
                $pdf->Cell(90, 7, $item['description'], 1, 0, 'L');
                $pdf->Cell(30, 7, $item['quantity'], 1, 0, 'C');
                $pdf->Cell(30, 7, 'R ' . number_format($item['unit_price'], 2), 1, 0, 'R');
                $pdf->Cell(30, 7, 'R ' . number_format($amount, 2), 1, 1, 'R');
            }

            // Totals
            $pdf->Ln(5);
            $pdf->SetFont('helvetica', '', 10);
            $pdf->Cell(120, 6, '', 0, 0);
            $pdf->Cell(30, 6, 'Subtotal:', 0, 0, 'R');
            $pdf->Cell(30, 6, 'R ' . number_format($invoice['subtotal'] ?? $subtotal, 2), 0, 1, 'R');

            if (($invoice['discount'] ?? 0) > 0) {
                $pdf->Cell(120, 6, '', 0, 0);
                $pdf->Cell(30, 6, 'Discount:', 0, 0, 'R');
                $pdf->Cell(30, 6, '- R ' . number_format($invoice['discount'], 2), 0, 1, 'R');
            }

            if (($invoice['tax'] ?? 0) > 0) {
                $pdf->Cell(120, 6, '', 0, 0);
                $pdf->Cell(30, 6, 'VAT (15%):', 0, 0, 'R');
                $pdf->Cell(30, 6, 'R ' . number_format($invoice['tax'], 2), 0, 1, 'R');
            }

            $pdf->SetFont('helvetica', 'B', 12);
            $pdf->Cell(120, 8, '', 0, 0);
            $pdf->Cell(30, 8, 'TOTAL:', 0, 0, 'R');
            $pdf->Cell(30, 8, 'R ' . number_format($invoice['total_amount'], 2), 0, 1, 'R');

            if (($invoice['amount_paid'] ?? 0) > 0) {
                $pdf->SetFont('helvetica', '', 10);
                $pdf->Cell(120, 6, '', 0, 0);
                $pdf->Cell(30, 6, 'Paid:', 0, 0, 'R');
                $pdf->Cell(30, 6, '- R ' . number_format($invoice['amount_paid'], 2), 0, 1, 'R');

                $balance = $invoice['total_amount'] - $invoice['amount_paid'];
                $pdf->SetFont('helvetica', 'B', 12);
                $pdf->SetTextColor(239, 68, 68);
                $pdf->Cell(120, 8, '', 0, 0);
                $pdf->Cell(30, 8, 'BALANCE:', 0, 0, 'R');
                $pdf->Cell(30, 8, 'R ' . number_format($balance, 2), 0, 1, 'R');
                $pdf->SetTextColor(0, 0, 0);
            }

            // Payment instructions
            $pdf->Ln(15);
            $pdf->SetFont('helvetica', 'B', 10);
            $pdf->Cell(0, 6, 'Payment Instructions:', 0, 1);
            $pdf->SetFont('helvetica', '', 9);
            $pdf->MultiCell(0, 5, "Please make payment via EFT or cash at the school office.\nReference: " . $invoice['invoice_number'] . "\n\nFor queries, contact the school administration.", 0, 'L');

            // Footer
            $pdf->Ln(10);
            $pdf->SetFont('helvetica', 'I', 8);
            $pdf->SetTextColor(150, 150, 150);
            $pdf->Cell(0, 5, 'Generated by Academixy School Management System on ' . date('d M Y H:i'), 0, 1, 'C');

            // Save PDF
            $filename = "Invoice_{$invoice['invoice_number']}.pdf";
            $savePath = $this->uploadPath . "schools/school_{$schoolId}/invoices/";
            
            if (!is_dir($savePath)) {
                mkdir($savePath, 0755, true);
            }
            
            $fullPath = $savePath . $filename;
            $pdf->Output($fullPath, 'F');

            // Update invoice with PDF path
            $relativePath = "schools/school_{$schoolId}/invoices/{$filename}";
            $stmt = $this->db->prepare("UPDATE invoices SET pdf_path = ? WHERE id = ?");
            $stmt->execute([$relativePath, $invoiceId]);

            return [
                'success' => true,
                'path' => $relativePath,
                'filename' => $filename,
                'message' => 'Invoice PDF generated successfully'
            ];

        } catch (Exception $e) {
            error_log("PDF Generation Error: " . $e->getMessage());
            return ['success' => false, 'message' => 'Failed to generate PDF: ' . $e->getMessage()];
        }
    }

    /**
     * Generate Report Card PDF
     */
    public function generateReportCard(int $studentId, int $termId, int $schoolId): array {
        try {
            // Fetch student data
            $stmt = $this->db->prepare("
                SELECT s.*, c.name as class_name, c.grade,
                       sc.name as school_name, sc.address as school_address,
                       sc.phone as school_phone, sc.logo_path
                FROM students s
                LEFT JOIN classes c ON s.class_id = c.id
                JOIN schools sc ON s.school_id = sc.id
                WHERE s.id = ? AND s.school_id = ?
            ");
            $stmt->execute([$studentId, $schoolId]);
            $student = $stmt->fetch();

            if (!$student) {
                return ['success' => false, 'message' => 'Student not found'];
            }

            // Fetch term info
            $stmt = $this->db->prepare("SELECT * FROM terms WHERE id = ?");
            $stmt->execute([$termId]);
            $term = $stmt->fetch();

            // Fetch grades for this term
            $stmt = $this->db->prepare("
                SELECT g.*, sub.name as subject_name, sub.code as subject_code,
                       CONCAT(t.first_name, ' ', t.last_name) as teacher_name
                FROM grades g
                JOIN subjects sub ON g.subject_id = sub.id
                LEFT JOIN teachers t ON g.teacher_id = t.id
                WHERE g.student_id = ? AND g.term_id = ?
                ORDER BY sub.name
            ");
            $stmt->execute([$studentId, $termId]);
            $grades = $stmt->fetchAll();

            // Create PDF
            $pdf = new TCPDF('P', 'mm', 'A4', true, 'UTF-8', false);
            
            $pdf->SetCreator('Academixy');
            $pdf->SetTitle('Report Card - ' . $student['first_name'] . ' ' . $student['last_name']);
            $pdf->setPrintHeader(false);
            $pdf->setPrintFooter(false);
            $pdf->SetMargins(15, 15, 15);
            $pdf->AddPage();

            // Header
            $pdf->SetFont('helvetica', 'B', 18);
            $pdf->SetTextColor(30, 64, 175);
            $pdf->Cell(0, 10, $student['school_name'], 0, 1, 'C');
            
            $pdf->SetFont('helvetica', 'B', 14);
            $pdf->SetTextColor(0, 0, 0);
            $pdf->Cell(0, 8, 'STUDENT REPORT CARD', 0, 1, 'C');
            
            $pdf->SetFont('helvetica', '', 10);
            $pdf->Cell(0, 6, ($term['name'] ?? 'Term') . ' - ' . ($term['academic_year'] ?? date('Y')), 0, 1, 'C');

            $pdf->Ln(10);

            // Student info
            $pdf->SetFont('helvetica', 'B', 10);
            $pdf->Cell(40, 6, 'Student Name:', 0, 0);
            $pdf->SetFont('helvetica', '', 10);
            $pdf->Cell(70, 6, $student['first_name'] . ' ' . $student['last_name'], 0, 0);
            $pdf->SetFont('helvetica', 'B', 10);
            $pdf->Cell(30, 6, 'Student ID:', 0, 0);
            $pdf->SetFont('helvetica', '', 10);
            $pdf->Cell(0, 6, $student['student_id'], 0, 1);

            $pdf->SetFont('helvetica', 'B', 10);
            $pdf->Cell(40, 6, 'Class:', 0, 0);
            $pdf->SetFont('helvetica', '', 10);
            $pdf->Cell(70, 6, $student['class_name'] ?? 'N/A', 0, 0);
            $pdf->SetFont('helvetica', 'B', 10);
            $pdf->Cell(30, 6, 'Grade:', 0, 0);
            $pdf->SetFont('helvetica', '', 10);
            $pdf->Cell(0, 6, $student['grade'] ?? 'N/A', 0, 1);

            $pdf->Ln(10);

            // Grades table
            $pdf->SetFont('helvetica', 'B', 10);
            $pdf->SetFillColor(30, 64, 175);
            $pdf->SetTextColor(255, 255, 255);
            $pdf->Cell(60, 8, 'Subject', 1, 0, 'L', true);
            $pdf->Cell(25, 8, 'Mark (%)', 1, 0, 'C', true);
            $pdf->Cell(25, 8, 'Grade', 1, 0, 'C', true);
            $pdf->Cell(70, 8, 'Comment', 1, 1, 'L', true);

            $pdf->SetFont('helvetica', '', 9);
            $pdf->SetTextColor(0, 0, 0);
            $totalMarks = 0;
            $subjectCount = 0;

            foreach ($grades as $grade) {
                $pdf->Cell(60, 7, $grade['subject_name'], 1, 0, 'L');
                $pdf->Cell(25, 7, $grade['mark'] ?? '-', 1, 0, 'C');
                $pdf->Cell(25, 7, $grade['letter_grade'] ?? '-', 1, 0, 'C');
                $pdf->Cell(70, 7, substr($grade['comment'] ?? '', 0, 40), 1, 1, 'L');
                
                if ($grade['mark']) {
                    $totalMarks += $grade['mark'];
                    $subjectCount++;
                }
            }

            // Average
            $average = $subjectCount > 0 ? round($totalMarks / $subjectCount, 1) : 0;
            $pdf->SetFont('helvetica', 'B', 10);
            $pdf->Cell(60, 8, 'AVERAGE', 1, 0, 'R');
            $pdf->Cell(25, 8, $average . '%', 1, 0, 'C');
            $pdf->Cell(25, 8, $this->getLetterGrade($average), 1, 0, 'C');
            $pdf->Cell(70, 8, '', 1, 1, 'L');

            // Signature section
            $pdf->Ln(20);
            $pdf->SetFont('helvetica', '', 10);
            $pdf->Cell(60, 6, '________________________', 0, 0, 'C');
            $pdf->Cell(60, 6, '________________________', 0, 0, 'C');
            $pdf->Cell(60, 6, '________________________', 0, 1, 'C');
            
            $pdf->Cell(60, 6, 'Class Teacher', 0, 0, 'C');
            $pdf->Cell(60, 6, 'Principal', 0, 0, 'C');
            $pdf->Cell(60, 6, 'Parent/Guardian', 0, 1, 'C');

            // Save PDF
            $filename = "ReportCard_{$student['student_id']}_{$termId}.pdf";
            $savePath = $this->uploadPath . "schools/school_{$schoolId}/reports/";
            
            if (!is_dir($savePath)) {
                mkdir($savePath, 0755, true);
            }
            
            $fullPath = $savePath . $filename;
            $pdf->Output($fullPath, 'F');

            return [
                'success' => true,
                'path' => "schools/school_{$schoolId}/reports/{$filename}",
                'filename' => $filename,
                'message' => 'Report card generated successfully'
            ];

        } catch (Exception $e) {
            error_log("Report Card Generation Error: " . $e->getMessage());
            return ['success' => false, 'message' => 'Failed to generate report card: ' . $e->getMessage()];
        }
    }

    private function getLetterGrade(float $mark): string {
        if ($mark >= 80) return 'A';
        if ($mark >= 70) return 'B';
        if ($mark >= 60) return 'C';
        if ($mark >= 50) return 'D';
        if ($mark >= 40) return 'E';
        return 'F';
    }
}

function getPDFService(): PDFService {
    return PDFService::getInstance();
}
