import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const read = path => readFile(path,'utf8');
const manifest=JSON.parse(await read('api/database/canonical-manifest.json'));
const predecessor=JSON.parse(await read('api/database/canonical-pre-school-profile-manifest.json'));
if(predecessor.migrations.length!==15) throw Error('Expected fifteen predecessor migrations');
if(JSON.stringify(manifest.migrations.slice(0,15))!==JSON.stringify(predecessor.migrations)) throw Error('Predecessor history changed');
const entry=manifest.migrations.find(item=>item.version==='20261121_school_profiles');
if(!entry) throw Error('School profile migration is missing from canonical history');
for(const [file,expected] of [[entry.file,entry.sha256],...Object.entries(entry.dependencies)]){
  const actual=createHash('sha256').update(await read(`api/database/${file}`)).digest('hex');
  if(actual!==expected) throw Error(`${file} hash mismatch`);
}
const registration=await read('api/controllers/RegistrationController.php');
const centralIdentity=await read('api/services/CentralIdentityService.php');
const auth=await read('api/controllers/AuthController.php');
const settings=await read('api/controllers/CoreSettingsController.php');
const ui=await read('src/pages/Register.tsx');
const settingsUi=await read('src/pages/Settings.tsx');
const emailConfig=await read('api/config/email.php');
const menu=await read('src/config/roleMenuConfig.ts');
const pdfReview=await read('src/components/settings/PdfOnboardingReview.tsx');
const profileSetup=await read('src/pages/Communications/ProfileSetup.tsx');
const pdfText=await read('src/lib/pdfText.ts');
const pdfProposals=await read('src/lib/schoolDocumentProposals.ts');
const settingsValidator=await read('api/services/SchoolSettingsValidator.php');
const authProvider=await read('src/contexts/AuthProvider.tsx');
const branding=await read('src/lib/branding.ts');
const dashboardLayout=await read('src/components/dashboard/DashboardLayout.tsx');
const routes=await read('api/routes/api.php');
const apiIndex=await read('api/index.php');
const apiClient=await read('src/lib/api.ts');
const logoPolicy=await read('api/services/SchoolLogoPolicy.php');
const migrationDefinition=await read('api/database/MigrationDefinition.php');
const canonicalMigrator=await read('api/database/CanonicalMigrator.php');
const hostedMigrator=await read('api/database/HostedCanonicalMigrator.php');
const registrationIdentity=manifest.migrations.find(item=>item.version==='20261122_school_registration_identity');
const resourcePages=await Promise.all(['Students','Classes','Subjects','Teachers','Parents','Admissions','Assignments','Exams','Grades','Dashboard'].map(name=>read(`src/pages/${name}.tsx`)));
const contactPages=await Promise.all(['src/pages/Communications/Contacts.tsx','src/pages/BulkMessaging.tsx'].map(read));
const pricingPages=await Promise.all(['src/pages/Pricing.tsx','src/components/landing/PricingSection.tsx'].map(read));
for(const [name,source,parts] of [
  ['registration',registration,['RegistrationValidator::normalize','RegistrationValidator::validate','school_type',"$registrationNumber = trim",'$stmt->execute([$registrationNumber])',"$registrationNumber !== '' ? $registrationNumber : null","!empty($data['school_email']) ? $data['school_email'] : $data['email']"]],
  ['auth',auth,['s.school_type',"SELECT s.id,s.name,s.school_type",'private function normalizeEmail',"$email = $this->normalizeEmail($data['email'] ?? '')", "$data['email'] = $this->normalizeEmail($data['email'] ?? '')"]],
  ['settings',settings,['RegistrationValidator::SCHOOL_TYPES',"'school_type'",'registration_number=? AND id<>?','School registration number is already registered']],
  ['ui',ui,['schoolTypeLabels','school_type: formData.schoolType','school_registration: registrationType === "individual" ? formData.schoolRegistration.trim() || undefined : undefined','Delivery providers and optional modules still depend on school configuration.','Continue with IEOSUIA to open your school workspace.']],
]) for(const part of parts) if(!source.includes(part)) throw Error(`${name} is missing ${part}`);
if(!ui.includes('errors.schoolRegistration')||!ui.includes('min="1600"'))throw Error('Registration-number errors or founding-year bounds are not presented consistently');
for(const field of ['registration_number','principal_name','student_count','year_founded','website']) {
  if(!settings.includes(`'${field}'`)||!settingsUi.includes(field)||!pdfProposals.includes(`'${field}'`)) throw Error(`Reviewed PDF school profile is missing ${field}`);
}
for(const guard of ['Website must be a valid http or https URL','Year founded must be between 1600 and the current year','image-only or scanned PDF']) {
  if(!(`${settings}\n${settingsValidator}\n${pdfReview}\n${pdfText}`).includes(guard)) throw Error(`School profile guard is missing ${guard}`);
}
if(!pdfReview.includes('readTextPdf')||!pdfText.includes("item.hasEOL?'\\n':' '")||!pdfProposals.includes('schoolDocumentProposals')) throw Error('Line-preserving PDF proposal extraction is missing');
if(!settingsUi.includes('await refreshUser?.()')||!authProvider.includes('const refreshUser = useCallback')||!authProvider.includes('setAvailableSchools'))throw Error('Saved branding and school type do not refresh the active UI');
for(const guard of ['foregroundForHex','--primary-foreground','--secondary-foreground','--accent-foreground','root.style.removeProperty(foreground)'])if(!branding.includes(guard))throw Error(`School branding contrast or reset guard is missing: ${guard}`);
for(const guard of ['safeLogoUrl','aria-label="Co-branding preview"','School logo preview','referrerPolicy="no-referrer"'])if(!settingsUi.includes(guard))throw Error(`School branding preview guard is missing: ${guard}`);
for(const guard of ['setting-school-logo','image/png,image/jpeg,image/webp','uploadSchoolLogo','deleteSchoolLogo','maximum 2 MB and 2048 × 2048 pixels'])if(!settingsUi.includes(guard))throw Error(`Managed school-logo UI is missing: ${guard}`);
for(const guard of ['uploadSchoolLogo','deleteSchoolLogo','new FormData()'])if(!apiClient.includes(guard))throw Error(`Managed school-logo client is missing: ${guard}`);
for(const guard of ['POST:settings/school/{id}/logo','DELETE:settings/school/{id}/logo','GET:branding/schools/{id}/logo/{fileId}'])if(!routes.includes(guard))throw Error(`Managed school-logo route is missing: ${guard}`);
for(const guard of ['Use the dedicated school logo upload','SchoolLogoPolicy::inspect','imagecreatefromstring','imagepng','school_logo_uploaded',"access_level='public'",'Cache-Control: public, max-age=31536000, immutable','OUTCOME_UNKNOWN'])if(!settings.includes(guard))throw Error(`Managed school-logo storage guard is missing: ${guard}`);
for(const guard of ['MAX_BYTES = 2097152','MAX_DIMENSION = 2048',"'image/png'","'image/jpeg'","'image/webp'",'is_uploaded_file'])if(!logoPolicy.includes(guard))throw Error(`School-logo validation guard is missing: ${guard}`);
if(!apiIndex.includes('$schoolLogoUnknown')||!apiIndex.includes("preg_match('#^/settings/school/[0-9]+/logo$#D'"))throw Error('Unknown school-logo commit outcomes are not preserved through API redaction');
if(!registrationIdentity)throw Error('School registration identity migration is missing');
for(const [file,expected] of [[registrationIdentity.file,registrationIdentity.sha256],...Object.entries(registrationIdentity.dependencies)]){
  const actual=createHash('sha256').update(await read(`api/database/${file}`)).digest('hex');if(actual!==expected)throw Error(`${file} hash mismatch`);
}
const registrationMigration=await read(`api/database/${registrationIdentity.file}`);
for(const guard of ['migration_count',"COUNT(*) AS duplicate_count",'HAVING COUNT(*)>1','reviewed reconciliation','CREATE UNIQUE INDEX uq_schools_registration_number'])if(!registrationMigration.includes(guard))throw Error(`School registration identity guard is missing: ${guard}`);
for(const source of [canonicalMigrator,hostedMigrator])for(const guard of ['MigrationDefinition::resolve',"['preflight']", "['apply']"])if(!source.includes(guard))throw Error(`Migration runner preflight support is missing: ${guard}`);
if(!hostedMigrator.includes('PREFLIGHT_BEFORE_VERSION_DDL'))throw Error('Hosted migration preflight refusal is not preserved in its receipt');
for(const guard of ['is_callable','Unsupported PHP migration definition field'])if(!migrationDefinition.includes(guard))throw Error(`Migration definition validation is missing: ${guard}`);
if((dashboardLayout.match(/referrerPolicy="no-referrer"/g)||[]).length<2)throw Error('School logos expose dashboard referrers');
for(const part of ['getSchoolSettings','getSchoolReadiness','useRequestLease','Promise.allSettled','/dashboard/settings?tab=school','/dashboard/people-import','/communications/onboarding','Launch preparation','not a production-readiness or provider-delivery claim','readiness.counts.students','readiness.counts.message_templates','readiness.counts.opportunities','readiness?.counts.chat_threads','readiness?.delivery.channels.sms'])if(!profileSetup.includes(part))throw Error(`Real setup checklist is missing ${part}`);
for(const guard of ['public function readiness','settings.view',"'message_templates'","'chat_threads'",'ProviderDisableGuard::deliveryReadiness'])if(!settings.includes(guard))throw Error(`School readiness endpoint is missing ${guard}`);
if(!routes.includes('GET:settings/school/{id}/readiness')||!apiClient.includes('getSchoolReadiness'))throw Error('School readiness route or client is missing');
for(const fake of ['2024-01-','handleToggleComplete','unlock all features','access to all premium features'])if(profileSetup.includes(fake))throw Error(`Setup checklist still contains fabricated state: ${fake}`);
if(!settingsUi.includes('useSearchParams')||!settingsUi.includes("searchParams.get('tab')"))throw Error('Setup actions cannot open the requested settings area');
if(pricingPages.some(source=>source.includes('White-label branding')||source.includes('AI-powered predictions')))throw Error('Pricing claims unsupported white-label or predictive behavior');
if(!pricingPages.every(source=>source.includes('School co-branding')&&source.includes('Permission-aware writing suggestions')))throw Error('Pricing does not describe the implemented branding and assistance model');
for(const guard of ['useRequestLease(String(currentSchoolId))','if(busy)return','submittedSchool={...school}','activeSchool.current===schoolId','<fieldset disabled={busy||readOnly}'])if(!settingsUi.includes(guard))throw Error(`School settings lifecycle guard is missing: ${guard}`);
if(!resourcePages.every(source=>source.includes('schoolTerminology')))throw Error('Core directory pages do not apply school-type terminology');
if(!menu.includes('terms.assessmentPlural')||!menu.includes('terms.gradePlural'))throw Error('Academic navigation does not apply assessment and result terminology');
if(!/label: "Settings",\s*href: "\/dashboard\/settings",\s*roles: \["developer", "owner", "master", "admin"\]/.test(menu))throw Error('Authorized owners cannot navigate to school branding and type settings');
if(!contactPages.every(source=>source.includes('schoolTerminology')))throw Error('Communication recipient pages do not apply school-type terminology');
for(const guard of ["'verification_email' => $verificationEmail['status']", "generateEmailVerificationToken", "'captured'", "catch (Throwable $error)"])if(!registration.includes(guard))throw Error(`Post-commit verification-email guard is missing: ${guard}`);
for(const guard of ["$accountStatus=$centralIdentity?'active':'pending'", "$verifiedAt=$centralIdentity?date('Y-m-d H:i:s'):null", '$verificationToken = $centralIdentity ? null : AuthMiddleware::generateEmailVerificationToken', 'CentralIdentityService::consumeSignup'])if(!registration.includes(guard))throw Error(`Local-versus-central verification branch is missing: ${guard}`);
for(const guard of ['assertProfile($profile)', "empty($profile['email_verified'])", "($profile['application'] ?? '') !== 'academixy'"])if(!centralIdentity.includes(guard))throw Error(`Central identity verification guard is missing: ${guard}`);
if(!emailConfig.includes('public static function isConfigured()')||!emailConfig.includes('$smtpConfigured')||!emailConfig.includes('if (!$localCapture && $smtpConfigured)'))throw Error('Email dependencies are loaded without an explicit provider configuration guard');
console.log('school profile source contract: PASS');
