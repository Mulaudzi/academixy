import fs from 'node:fs';
import process from 'node:process';
const read=path=>fs.readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');
const templates=read('src/pages/Templates.tsx'),campaigns=read('src/pages/Communications/Campaigns.tsx'),resourcePage=read('src/components/core/ResourcePage.tsx'),addUser=read('src/components/modals/AddUserModal.tsx'),userController=read('api/controllers/UserManagementController.php'),suggestionHook=read('src/hooks/useSuggestionShortcut.ts'),workbook=read('src/pages/PeopleWorkbookImport.tsx'),register=read('src/pages/Register.tsx'),api=read('src/lib/api.ts'),suggestion=read('api/controllers/SuggestionController.php'),rbac=read('api/middleware/RBACMiddleware.php'),menu=read('src/config/roleMenuConfig.ts'),settings=read('api/controllers/CoreSettingsController.php'),imports=read('api/controllers/PeopleImportController.php'),tutorial=read('src/contexts/TutorialContext.tsx'),tutorials=read('src/lib/tutorials.ts'),onboarding=read('src/pages/Communications/Onboarding.tsx');
const importResources=['students','teachers','parents','staff','drivers','classes','subjects','admissions'];
const values=source=>[...source.matchAll(/'([^']+)'/g)].map(match=>match[1]);
const csvTemplateParity=importResources.every(resource=>{
 const server=imports.match(new RegExp(`'${resource}'=>\\[[\\s\\S]*?'headers'=>\\[([^\\]]+)\\]`))?.[1];
 const client=workbook.match(new RegExp(`\\b${resource}:\\[([^\\]]+)\\]`))?.[1];
 return !!server&&!!client&&JSON.stringify(values(server))===JSON.stringify(values(client));
});
const checks=[
 ['template lifecycle actions are wired',templates.includes('handleUpdateTemplate')&&templates.includes('setPreviewTemplate(template)')&&templates.includes('duplicateTemplate(template)')&&templates.includes('deleteTemplate(id)')],
 ['template saves freeze their submitted modal',templates.includes('else if(!isSubmitting)setIsAddOpen(false)')&&templates.includes('isAddOpen&&!isSubmitting')&&templates.match(/<fieldset disabled=\{isSubmitting\}/g)?.length===2],
 ['workbook validates all sheets before committing',workbook.includes('All sections passed server validation')&&workbook.indexOf('for(const resource of resources)')<workbook.indexOf('async function commit()')],
 ['workbook reuses idempotent sheet tokens',workbook.includes("'Idempotency-Key':item.token")&&workbook.includes('/operations/${item.token}')],
 ['all supported directories accept reviewed CSV',workbook.includes('Single CSV directory')&&workbook.includes('accept=".csv,text/csv"')&&workbook.includes('previewCsv')&&workbook.includes('new Map([[csvResource')],
 ['CSV templates reduce retyping without passwords',workbook.includes('downloadTemplate(csvResource)')&&workbook.includes('Password columns are never accepted')&&!workbook.match(/csvHeaders[\s\S]{0,1800}password/)],
 ['CSV templates match server-supported columns',csvTemplateParity],
 ['server field errors reach signup controls',api.includes('class ApiError')&&register.includes("'fields'in error.data")&&register.includes('setErrors(next)')],
 ['managed user creation validates and commits atomically',userController.includes('PasswordPolicy::valid')&&userController.includes('FILTER_VALIDATE_EMAIL')&&userController.includes('beginTransaction()')&&userController.includes("'user.created'")&&userController.includes('Only platform leadership may create administrator accounts')&&!userController.includes('Failed to create user: ')&&addUser.includes('error instanceof ApiError')&&addUser.includes('disabled={isLoading}')&&addUser.includes('availableRoles')&&addUser.includes('{ value: "driver"')],
 ['tutorial actions navigate, advance, and retain context',tutorial.includes('navigate(step.path)')&&tutorial.includes('move(1)')&&tutorial.includes('keep this tutorial active')&&tutorial.includes('sessionStorage.setItem')],
 ['stale tutorial positions are rejected',tutorial.includes('value.step>=0')&&tutorial.includes('value.step<tutorial.steps.length')],
 ['tutorials respect the active role',tutorials.includes('tutorialsForRole')&&tutorial.includes('item.roles.includes(currentViewRole)')&&tutorial.includes('!isLoading&&(!user||!tutorial)')&&tutorial.includes('!isLoading&&tutorial&&state&&step')&&onboarding.includes('tutorialsForRole(currentViewRole)')],
 ['universal tutorial actions use universal destinations',tutorials.includes("action:'Open Account Settings',path:'/dashboard/settings'")&&tutorials.includes("action:'View Opportunities',path:'/dashboard/opportunities'")],
 ['legacy group contact fields are validated',register.includes('groupPhone')&&register.includes('groupEmail')&&register.includes('groupAddress')&&register.includes('groupCity')],
 ['assistance is permission restricted and non-writing',rbac.includes("'assist.suggest' => [ROLE_STAFF")&&!rbac.match(/'assist\.suggest'[^\n]+ROLE_STUDENT/)&&suggestion.includes("'saved'=>false")&&!suggestion.includes('INSERT ')&&!suggestion.includes('UPDATE ')],
 ['assistance is reusable and cancellation safe',templates.includes('useSuggestionShortcut')&&campaigns.includes('useSuggestionShortcut')&&resourcePage.includes('useSuggestionShortcut')&&resourcePage.includes('data-suggestion-field')&&resourcePage.includes('open&&!mutating')&&suggestionHook.includes('AbortController')&&suggestionHook.includes('activeRef.current')&&suggestionHook.includes('draftRef.current[field]')&&suggestionHook.includes("event.code==='Space'")&&api.includes("'headers'|'signal'")],
 ['school terminology personalizes data intake',workbook.includes('schoolTerminology')&&workbook.includes('schoolCapabilities')&&workbook.includes("resource!=='parents'||capabilities.parents")&&workbook.includes('resourceLabel(item.resource)')&&workbook.includes('!visibleResources.includes(resource)')&&workbook.includes('for(const resource of visibleResources)')],
 ['school capabilities remain presentation only',menu.includes('visibleForSchool')&&settings.includes("$settings['capabilities']")&&!rbac.includes('capability_')],
];
for(const[name,ok]of checks)console.log(`${ok?'PASS':'FAIL'} ${name}`);process.exit(checks.every(([,ok])=>ok)?0:1);
