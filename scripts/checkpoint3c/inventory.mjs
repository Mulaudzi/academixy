import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd(),out=process.argv[2];
const parse=p=>ts.createSourceFile(p,fs.readFileSync(p,'utf8'),ts.ScriptTarget.Latest,true,p.endsWith('tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
const loc=(sf,n)=>sf.getLineAndCharacterOfPosition(n.getStart(sf)).line+1;
function walk(n,fn){fn(n);ts.forEachChild(n,c=>walk(c,fn));}
let bindings={};
function literal(n){
 if(!n)return null;
 if(ts.isAsExpression(n)||ts.isParenthesizedExpression(n))return literal(n.expression);
 if(ts.isIdentifier(n)&&bindings[n.text]&&ts.isArrayLiteralExpression(bindings[n.text]))return literal(bindings[n.text]);if(ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n))return n.text;
 if(ts.isNumericLiteral(n))return Number(n.text);if(n.kind===ts.SyntaxKind.TrueKeyword)return true;if(n.kind===ts.SyntaxKind.FalseKeyword)return false;
 if(ts.isArrayLiteralExpression(n))return n.elements.map(literal);
 if(ts.isObjectLiteralExpression(n))return Object.fromEntries(n.properties.filter(ts.isPropertyAssignment).map(p=>[p.name.getText().replace(/^['"]|['"]$/g,''),literal(p.initializer)]));
 return {expression:n.getText()};
}
const api=parse('src/lib/api.ts'),client={};
walk(api,n=>{if(!ts.isMethodDeclaration(n))return;const calls=[];walk(n,c=>{if(ts.isCallExpression(c)&&c.expression.getText()==='this.request'){
 const option=c.arguments[1];let method='GET';if(option&&ts.isObjectLiteralExpression(option)){const p=option.properties.find(p=>ts.isPropertyAssignment(p)&&p.name.getText()==='method');if(p)method=literal(p.initializer);}
 calls.push({method,endpoint:c.arguments[0]?.getText(),line:loc(api,c)});
}});client[n.name.getText()]={file:'src/lib/api.ts',line:loc(api,n),calls};});
const app=parse('src/App.tsx'),imports={},routes=[];
walk(app,n=>{if(ts.isImportDeclaration(n)&&n.importClause?.name&&ts.isStringLiteral(n.moduleSpecifier))imports[n.importClause.name.text]=n.moduleSpecifier.text;});
walk(app,n=>{if(!ts.isJsxSelfClosingElement(n)||n.tagName.getText()!=='Route')return;const attrs=n.attributes.properties;const p=attrs.find(a=>a.name?.getText()==='path'),e=attrs.find(a=>a.name?.getText()==='element');if(!p)return;const element=e?.initializer?.getText()??'';const symbol=element.match(/<([A-Za-z0-9_]+)/)?.[1];routes.push({path:p.initializer?.text??p.initializer?.getText(),component:symbol,source:imports[symbol]?path.posix.normalize('src/'+imports[symbol]).replace(/^src\/src\//,'src/')+'.tsx':null,line:loc(app,n)});});
function apiCalls(sf,node){const calls=[];walk(node,n=>{if(!ts.isCallExpression(n)||!ts.isPropertyAccessExpression(n.expression)||n.expression.expression.getText()!=='api')return;const name=n.expression.name.text;
 calls.push({client_method:name,line:loc(sf,n),arguments:n.arguments.map(x=>x.getText()),endpoints:client[name]?.calls??[],resolution:['get','post','put','delete','request'].includes(name)?'generic HTTP call; see argument expression':client[name]?'named client method':'missing client method'});
});return calls;}
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(d=>d.isDirectory()?files(path.join(dir,d.name)):/\.tsx?$/.test(d.name)?[path.join(dir,d.name).replaceAll('\\','/')]:[]);}
const authSF=parse('src/contexts/AuthContext.tsx'),authFunctions={};walk(authSF,n=>{if(ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name)&&n.initializer&&ts.isArrowFunction(n.initializer))authFunctions[n.name.text]=n.initializer;});
const modules=[];
for(const file of files('src')){
 const sf=parse(file),functions={},actions=[],configs=[],fields=[],deps=[];
 bindings={};walk(sf,n=>{if(ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name)&&n.initializer)bindings[n.name.text]=n.initializer;});
 walk(sf,n=>{if(ts.isFunctionDeclaration(n)&&n.name)functions[n.name.text]=n;if(ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name)&&n.initializer&&(ts.isArrowFunction(n.initializer)||ts.isFunctionExpression(n.initializer)||ts.isCallExpression(n.initializer)&&n.initializer.expression.getText()==='useCallback'))functions[n.name.text]=ts.isCallExpression(n.initializer)?n.initializer.arguments[0]:n.initializer;
  if(ts.isImportDeclaration(n)&&ts.isStringLiteral(n.moduleSpecifier))deps.push(n.moduleSpecifier.text);
  if(ts.isVariableDeclaration(n)&&n.name.getText()==='config'&&n.initializer&&ts.isObjectLiteralExpression(n.initializer))configs.push(literal(n.initializer));
 });
 walk(sf,n=>{if(ts.isJsxSelfClosingElement(n)&&n.tagName.getText()==='ResourcePage'){const props={};for(const a of n.attributes.properties){if(!ts.isJsxAttribute(a))continue;const value=a.initializer;props[a.name.getText()]=value&&ts.isJsxExpression(value)?literal(value.expression):value&&ts.isStringLiteral(value)?value.text:true;}if(props.endpoint)configs.push(props);}if(!ts.isJsxAttribute(n))return;const name=n.name.getText();
  if(/^on[A-Z]/.test(name)){
   const expression=n.initializer?.expression;const text=expression?.getText()??n.initializer?.getText()??'';const body=functions[text]??expression;
   actions.push({event:name,line:loc(sf,n),handler:text,api_calls:body?apiCalls(sf,body):[],called_helpers:body?(()=>{const x=[];walk(body,c=>{if(ts.isCallExpression(c))x.push(c.expression.getText());});return [...new Set(x)];})():[],status:'untested',note:'Static dispatch edge; helper/modal resolution and runtime assertion coverage must be assessed separately'});
  }
  if(['id','name','required','type'].includes(name)&&n.parent.parent.tagName){const tag=n.parent.parent.tagName.getText();if(/Input|Select|Textarea|input|select|textarea/.test(tag))fields.push({tag,attribute:name,value:n.initializer?.getText()??true,line:loc(sf,n)});}
 });
 // Resolve local helper chains (including useCallback), retaining call sites and ambiguity.
 for(const action of actions){
  const seen=new Set(),chain=[],raw=[],unresolved=[];
  const resolveBody=(body,depth=0)=>{if(!body||depth>12)return;for(const c of apiCalls(sf,body))raw.push(c);
   walk(body,n=>{if(!ts.isCallExpression(n))return;const name=n.expression.getText();
    if(name==='fetch'){const options=n.arguments[1];let method='GET';if(options&&ts.isObjectLiteralExpression(options)){const p=options.properties.find(p=>ts.isPropertyAssignment(p)&&p.name.getText()==='method');if(p)method=literal(p.initializer);}raw.push({client_method:'fetch',line:loc(sf,n),arguments:n.arguments.map(x=>x.getText()),endpoints:[{method,endpoint:n.arguments[0]?.getText().replace('${API_BASE_URL}','/api'),line:loc(sf,n)}],resolution:'raw fetch; API_BASE_URL matched to local /api only; credentials and scope require source review'});}
    if(functions[name]&&!seen.has(name)){seen.add(name);chain.push({helper:name,file,line:loc(sf,functions[name])});resolveBody(functions[name],depth+1);}
    else if(['login','logout','switchSchool'].includes(name)&&authFunctions[name]&&deps.some(d=>d.includes('contexts/AuthContext'))&&!seen.has('auth:'+name)){seen.add('auth:'+name);chain.push({helper:name,file:'src/contexts/AuthContext.tsx',line:loc(authSF,authFunctions[name])});raw.push(...apiCalls(authSF,authFunctions[name]).map(c=>({...c,source_file:'src/contexts/AuthContext.tsx'})));}
    else if(/^(handle|fetch|load|submit|save|upload|delete|update|create|on[A-Z])/.test(name)&&!functions[name]&&!name.startsWith('api.'))unresolved.push(name);
   });};
  resolveBody(functions[action.handler]??(()=>{let found;walk(sf,n=>{if(ts.isJsxAttribute(n)&&loc(sf,n)===action.line&&n.name.getText()===action.event)found=n.initializer?.expression;});return found;})());
  action.api_calls=[...new Map(raw.map(c=>[c.line+':'+c.client_method,c])).values()];action.helper_chain=chain;action.unresolved_helpers=[...new Set(unresolved)];
  walk(sf,n=>{if(ts.isJsxAttribute(n)&&loc(sf,n)===action.line&&n.name.getText()===action.event){action.disabled_expression=n.parent.properties.find(a=>ts.isJsxAttribute(a)&&a.name.getText()==='disabled')?.initializer?.getText()??null;}});
 }
 const allCalls=apiCalls(sf,sf);if(file.startsWith('src/pages/')||actions.length||allCalls.length)modules.push({file,routes:routes.filter(r=>r.source===file).map(r=>r.path),imports:deps,resource_configs:configs,ui_actions:actions,form_fields:fields,api_calls:allCalls,signals:{browser_storage:/localStorage|sessionStorage/.test(sf.text),simulated_or_static:/Math\.random|mock[A-Z]|mockData|coming soon/i.test(sf.text)}});
}
const result={scope:'Complete source enumeration of routed/unrouted page modules, JSX event handlers and lexical API edges. Static edges are not runtime acceptance; unresolved helper/modal dispatch remains explicit.',routes,client_methods:client,modules};
fs.writeFileSync(out+'/ui-source-inventory.json',JSON.stringify(result,null,2));
console.log(JSON.stringify({routes:routes.length,page_modules:modules.filter(m=>m.file.startsWith('src/pages/')).length,modules_with_actions_or_api:modules.length,jsx_event_handlers:modules.reduce((n,m)=>n+m.ui_actions.length,0),api_call_sites:modules.reduce((n,m)=>n+m.api_calls.length,0)}));
