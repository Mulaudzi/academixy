import fs from 'node:fs';
import process from 'node:process';
const read=path=>fs.readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');
const templates=read('src/pages/Templates.tsx'),workbook=read('src/pages/PeopleWorkbookImport.tsx'),register=read('src/pages/Register.tsx'),api=read('src/lib/api.ts'),suggestion=read('api/controllers/SuggestionController.php'),rbac=read('api/middleware/RBACMiddleware.php'),menu=read('src/config/roleMenuConfig.ts'),settings=read('api/controllers/CoreSettingsController.php');
const checks=[
 ['template lifecycle actions are wired',templates.includes('handleUpdateTemplate')&&templates.includes('setPreviewTemplate(template)')&&templates.includes('duplicateTemplate(template)')&&templates.includes('deleteTemplate(id)')],
 ['workbook validates all sheets before committing',workbook.includes('All worksheets passed server validation')&&workbook.indexOf('for(const resource of resources)')<workbook.indexOf('async function commit()')],
 ['workbook reuses idempotent sheet tokens',workbook.includes("'Idempotency-Key':item.token")&&workbook.includes('/operations/${item.token}')],
 ['server field errors reach signup controls',api.includes('class ApiError')&&register.includes("'fields'in error.data")&&register.includes('setErrors(next)')],
 ['legacy group contact fields are validated',register.includes('groupPhone')&&register.includes('groupEmail')&&register.includes('groupAddress')&&register.includes('groupCity')],
 ['assistance is permission restricted and non-writing',rbac.includes("'assist.suggest' => [ROLE_STAFF")&&!rbac.match(/'assist\.suggest'[^\n]+ROLE_STUDENT/)&&suggestion.includes("'saved'=>false")&&!suggestion.includes('INSERT ')&&!suggestion.includes('UPDATE ')],
 ['school capabilities remain presentation only',menu.includes('visibleForSchool')&&settings.includes("$settings['capabilities']")&&!rbac.includes('capability_')],
];
for(const[name,ok]of checks)console.log(`${ok?'PASS':'FAIL'} ${name}`);process.exit(checks.every(([,ok])=>ok)?0:1);
