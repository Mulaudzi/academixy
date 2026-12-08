const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');
const baseline = path.join(root,'storage/deployments/test-role-live-readback-20261130/candidate');
const out = path.join(root,'storage/local/learning-system-artifacts/live-classroom-preflight/frontend');
const entryName = 'index-test-role-0e923e1ea1f2.js';
const layoutName = 'DashboardLayout-test-role-974f5ad5680e.js';
const sha = value => createHash('sha256').update(value).digest('hex');
const read = name => fs.readFileSync(path.join(root,name),'utf8');
const replace = (value, before, after) => {
  if (value.split(before).length !== 2) throw Error('Unexpected live frontend anchor');
  const edited = value.replace(before, () => after);
  if (edited.split(after).length !== 2 || edited.replace(after, () => before) !== value) throw Error('Non-reversible overlay');
  return edited;
};
const imports = `
import {a as normalize} from './rolldown-runtime-BWaJ3C7D.js';
import {p as reactFactory,u as jsxFactory} from './vendor-react-R-NgSfUh.js';
import {A as useAuth,N as api} from './index-DvCzYtoH.js';
import {t as DashboardLayout} from './DashboardLayout-B8rTUpB4.js';
import {r as Button} from './AcademixyBrand-DsMT48MY.js';
const {useCallback,useEffect,useState,useRef}=normalize(reactFactory(),1);
const J=jsxFactory();
`;
const compat = `
function AlertDialog({open,onOpenChange,children}) {
  const ref=useRef(null);
  useEffect(() => {
    const dialog=ref.current;
    if(open&&!dialog.open) dialog.showModal();
    else if(!open&&dialog.open) dialog.close();
  },[open]);
  return J.jsx('dialog',{ref,role:'alertdialog','aria-labelledby':'classroom-remove-title',className:'rounded-lg border bg-card p-6 text-foreground shadow-lg',
    onCancel:(e)=>{e.preventDefault();onOpenChange(false)},onClose:()=>onOpenChange(false),children:open?children:null});
}
const AlertDialogContent=({children})=>J.jsx('div',{className:'space-y-4',children});
const AlertDialogHeader=({children})=>J.jsx('div',{className:'space-y-2',children});
const AlertDialogTitle=({children})=>J.jsx('h2',{id:'classroom-remove-title',className:'text-lg font-semibold',children});
const AlertDialogDescription=({children})=>J.jsx('p',{children});
const AlertDialogFooter=({children})=>J.jsx('form',{method:'dialog',className:'flex justify-end gap-2',children});
const AlertDialogCancel=({children})=>J.jsx(Button,{type:'submit',variant:'outline',children});
const AlertDialogAction=({children,onClick})=>J.jsx(Button,{type:'button',variant:'destructive',onClick,children});
`;
const lease=read('src/hooks/useRequestLease.ts').replace(/^import[^\n]+\n/m,'');
const apiSource=read('src/lib/api.ts');
const download=/export async function downloadLearningPdf\([\s\S]+?\n\}/.exec(apiSource)?.[0];
if (!download) throw Error('Missing PDF helper');
const page=read('src/pages/ClassLearning.tsx').replace(/^import[^\n]+\n/gm,'');
const result=ts.transpileModule(imports+compat+lease+"\nconst API_BASE_URL=api.getBaseUrl();\n"+download+"\n"+page,{
  compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},fileName:'classroom.tsx',reportDiagnostics:true
});
if(result.diagnostics?.length)throw Error('Classroom module did not transpile');
const jsxImport=/import \{([^}]+)\} from "react\/jsx-runtime";/.exec(result.outputText);
if (!jsxImport) throw Error('JSX import missing');
const jsxBindings='const {'+jsxImport[1].split(',').map(v=>v.trim().replace(/ as /,':')).join(',')+'}=J;';
const body=replace(result.outputText.replace(jsxImport[0],''),'const J = jsxFactory();','const J = jsxFactory();\n'+jsxBindings);
if (/from ["']react\//.test(body)) throw Error('Unmapped JSX runtime');
const chunk='ClassLearning-live-'+sha(body).slice(0,12)+'.js';
const entry=fs.readFileSync(path.join(baseline,'assets',entryName),'utf8');
const layout=fs.readFileSync(path.join(baseline,'assets',layoutName),'utf8');
const html=fs.readFileSync(path.join(baseline,'index.html'),'utf8');
const route='(0,L.jsx)(i,{path:`/dashboard/assignments`,element:(0,L.jsx)(Rl,{})})';
const lazyAnchor='Rl=(0,I.lazy)(()=>';
const withLazy=replace(entry,lazyAnchor,'AcademixyClassroomPage=(0,I.lazy)(()=>import("./'+chunk+'")),'+lazyAnchor);
const liveEntry=replace(withLazy,route,route+', (0,L.jsx)(i,{path:`/dashboard/classroom`,element:(0,L.jsx)(AcademixyClassroomPage,{})})');
const nav='{label:`Classroom`,href:`/dashboard/classroom`}';
const student='{label:`My Assignments`,href:`/dashboard/assignments`}]';
const teacher='{label:`My Resources`,href:`/dashboard/library`}]';
const admin='{label:`Assignments`,href:`/dashboard/assignments`}]},{icon:L,label:`Academics`,roles:[`teacher`]';
const liveLayout=replace(replace(replace(layout,student,student.slice(0,-1)+','+nav+']'),
  teacher,teacher.slice(0,-1)+','+nav+']'),admin,admin.replace('}]','},'+nav+']'));
const nextEntry='index-classroom-'+sha(liveEntry).slice(0,12)+'.js';
const nextLayout='DashboardLayout-classroom-'+sha(liveLayout).slice(0,12)+'.js';
const nextHtml=html.replaceAll('/assets/'+entryName,'/assets/'+nextEntry).replaceAll('/assets/'+layoutName,'/assets/'+nextLayout);
if(nextHtml===html||nextHtml.replaceAll('/assets/'+nextEntry,'/assets/'+entryName).replaceAll('/assets/'+nextLayout,'/assets/'+layoutName)!==html) throw Error('HTML overlay mismatch');
fs.mkdirSync(path.join(out,'assets'),{recursive:true});
const files={'index.html':nextHtml,['assets/'+chunk]:body,['assets/'+nextEntry]:liveEntry,['assets/'+nextLayout]:liveLayout};
for(const [name,value] of Object.entries(files))fs.writeFileSync(path.join(out,name),value);
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({baseline:{'index.html':sha(html),['assets/'+entryName]:sha(entry),['assets/'+layoutName]:sha(layout)},files:Object.fromEntries(Object.entries(files).map(([name,value])=>[name,sha(value)]))},null,2));
