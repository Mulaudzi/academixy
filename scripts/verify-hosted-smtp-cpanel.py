"""Verify hosted SMTP TLS/authentication without sending a message."""
import datetime
import json
import urllib.request
import uuid

from cpanel_deployment import CPanel, ROOT

stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage" / "deployments" / f"{stamp}-smtp-auth"
evidence.mkdir(parents=True, exist_ok=False)
panel = CPanel()
document_root = "/home/sxndfomx/public_html"
probe_name = f".academixy-smtp-auth-{uuid.uuid4().hex}.php"
probe = b'''<?php
header('Content-Type: application/json');header('Cache-Control: no-store');
require_once '/home/sxndfomx/public_html/api/config/environment.php';
require_once '/home/sxndfomx/public_html/api/vendor/autoload.php';
use PHPMailer\\PHPMailer\\PHPMailer;
$mail=new PHPMailer(true);$mail->isSMTP();$mail->Host=getenv('SMTP_HOST');
$mail->SMTPAuth=true;$mail->Username=getenv('SMTP_USERNAME');$mail->Password=getenv('SMTP_PASSWORD');
$mail->Port=(int)getenv('SMTP_PORT');$mode=strtolower((string)getenv('SMTP_ENCRYPTION'));
$mail->SMTPSecure=$mode==='ssl'?PHPMailer::ENCRYPTION_SMTPS:PHPMailer::ENCRYPTION_STARTTLS;
$mail->Timeout=15;$mail->Timelimit=20;$mail->SMTPAutoTLS=true;
try{$connected=$mail->smtpConnect();$mail->smtpClose();echo json_encode(['connected_and_authenticated'=>$connected,'tls_mode'=>$mode,'port'=>$mail->Port],JSON_THROW_ON_ERROR);}
catch(Throwable $error){http_response_code(500);echo json_encode(['connected_and_authenticated'=>false,'error_class'=>get_class($error)],JSON_THROW_ON_ERROR);}
'''
state = {"status": "STARTED"}
try:
    panel.upload_new(document_root, probe_name, probe)
    request = urllib.request.Request(
        "https://academixy.com/" + probe_name,
        headers={"User-Agent": "Academixy-SMTP-preflight/1", "Cache-Control": "no-cache"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        result = json.loads(response.read(1024 * 1024))
    if not result.get("connected_and_authenticated"):
        raise RuntimeError("Hosted SMTP authentication was not confirmed")
    state.update({"status": "SMTP_TLS_AND_AUTHENTICATION_CONFIRMED_NO_MESSAGE_SENT", "result": result})
except BaseException as error:
    state.update({"status": "STOPPED_REVIEW_REQUIRED", "error_type": type(error).__name__, "error": str(error)})
    raise
finally:
    deleted = False
    try:
        panel.call("Fileman", "delete_file", {"path": document_root + "/" + probe_name})
        deleted = True
    finally:
        state["temporary_probe_deleted"] = deleted
        (evidence / "smtp-auth.json").write_text(json.dumps(state, indent=2), encoding="utf-8")
        print(json.dumps({"evidence": str(evidence), **state}, indent=2), flush=True)
