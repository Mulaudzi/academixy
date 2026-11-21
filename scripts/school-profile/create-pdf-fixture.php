<?php
if(PHP_SAPI!=='cli'||empty($argv[1]))exit(64);
require_once dirname(__DIR__,2).'/api/vendor/tecnickcom/tcpdf/tcpdf.php';
$pdf=new TCPDF();$pdf->setPrintHeader(false);$pdf->setPrintFooter(false);$pdf->AddPage();$pdf->SetFont('helvetica','',11);
$pdf->MultiCell(0,7,"School name: Cedar Combined School\nRegistration number: EMIS-12345\nPrincipal: Dr N. Dlamini\nEmail: office@cedar.example\nPhone: +27 11 555 0123\nWebsite: https://cedar.example\nPhysical address: 10 Learning Road\nCity: Johannesburg\nProvince: Gauteng\nPostal code: 2001\nEstablished: 1998\nLearner count: 640\nPrimary and secondary education");
$pdf->Output($argv[1],'F');
