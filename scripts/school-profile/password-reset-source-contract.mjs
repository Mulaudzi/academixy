import {readFile} from 'node:fs/promises';

const read=path=>readFile(path,'utf8');
const auth=await read('api/controllers/AuthController.php');
const email=await read('api/config/email.php');
const forgotPassword=await read('src/pages/ForgotPassword.tsx');
const helpCenter=await read('src/pages/HelpCenter.tsx');

for(const guard of [
  'if (!EmailService::isConfigured())',
  '$this->db->beginTransaction()',
  '$resetId = (int)$this->db->lastInsertId()',
  '$this->retirePasswordResetToken($resetId)',
  "error_log('Password reset delivery was unavailable: ' . get_class($error))",
  'Password reset requested; delivery={$delivery}',
  "return $this->success(null, 'If an account exists with that email, a reset link has been sent.')",
]) if(!auth.includes(guard)) throw Error(`Password-reset privacy or recovery guard is missing: ${guard}`);

if(auth.includes("error_log('Password reset delivery was unavailable: ' . $error->getMessage())"))throw Error('Password-reset provider details are exposed to logs');
for(const guard of ['rawurlencode($resetToken)','$safeUserName = htmlspecialchars','$safeResetUrl = htmlspecialchars'])if(!email.includes(guard))throw Error(`Password-reset email output guard is missing: ${guard}`);
if(!forgotPassword.includes('If an active account exists for')||forgotPassword.includes("We've sent a password reset link"))throw Error('Forgot-password UI reveals or overstates the delivery result');
if(!helpCenter.includes('password recovery link on the IEOSUIA sign-in form')||helpCenter.includes('expires after one hour'))throw Error('Help Center must use Central Auth password recovery');

console.log('password reset source contract: PASS');
