import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import api from '@/lib/api';
import type { Field } from './ResourcePage';
import readXlsxFile from 'read-excel-file/browser';

type ImportResult = { row: number; label: string; status: 'created'|'failed'; message?: string };
type PreviewError = {row:number;message:string};
type PreviewResponse = {valid:boolean;token?:string;rows:{row:number;values:Record<string,string>}[];errors:PreviewError[]};
type CommitResponse = {token:string;outcome:'COMMITTED';created:{row:number;code:string;record_id:string}[];count:number};
type StatusResponse = CommitResponse|{token:string;outcome:'PREVIEWED';retryable:true};

function csvCell(value: string) { return `"${value.replace(/"/g, '""')}"`; }
function workbookCell(value: unknown) {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString().slice(0,10);
  return String(value);
}

async function fileToCsv(file: File, resource: string) {
  if (file.name.toLowerCase().endsWith('.csv')) return file.text();
  const sheets=await readXlsxFile(file);
  const selected=sheets.find(sheet=>sheet.sheet.toLowerCase()===resource.toLowerCase())??sheets[0];
  if(!selected) throw new Error('The workbook has no worksheets.');
  const workbookRows=selected.data;
  if(!workbookRows.length) throw new Error(`Worksheet “${selected.sheet}” is empty.`);
  return workbookRows.map(row=>row.map(value=>csvCell(workbookCell(value))).join(',')).join('\r\n')+'\r\n';
}

export function BulkImportDialog({ title, endpoint, fields, onComplete, allowCommit }: { allowCommit:boolean;title:string;endpoint:string;fields:Field[];onComplete:()=>Promise<boolean|void> }) {
  const [open,setOpen]=useState(false);
  const [rows,setRows]=useState<Record<string,string>[]>([]);
  const [error,setError]=useState('');
  const [running,setRunning]=useState(false);
  const [previewing,setPreviewing]=useState(false);
  const [recovering,setRecovering]=useState(false);
  const [recoveryRequired,setRecoveryRequired]=useState(false);
  const [results,setResults]=useState<ImportResult[]>([]);
  const [previewErrors,setPreviewErrors]=useState<PreviewError[]>([]);
  const [importToken,setImportToken]=useState('');
  const previewEpoch=useRef(0);
  const importFields=useMemo(()=>fields.filter(field=>field.type!=='password'&&field.importable!==false),[fields]);
  const headers=useMemo(()=>importFields.map(field=>field.importKey??(field.reference?field.key.replace(/_id$/,'_code'):field.key)),[importFields]);

  const resource=endpoint.replace(/^\//,'');
  const peopleDirectory=['students','teachers','parents','staff','drivers'].includes(resource);
  function reset(){previewEpoch.current+=1;setRows([]);setError('');setResults([]);setPreviewErrors([]);setImportToken('');setRunning(false);setPreviewing(false);setRecovering(false);setRecoveryRequired(false);}
  function downloadTemplate(){
    const example=importFields.map(field=>{if(!field.required)return '';if(field.default)return field.default;if(field.key==='date_of_birth')return '2010-01-01';if(field.type==='date')return '2030-12-31';if(field.type==='email')return 'person@example.test';if(field.type==='number')return '1';if(field.options?.length)return field.options[0];return `Example ${field.label}`;});
    const blob=new Blob(['\uFEFF'+headers.map(csvCell).join(',')+'\r\n'+example.map(csvCell).join(',')+'\r\n'],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=`${endpoint.replace(/^\//,'')}-import-template.csv`;link.click();URL.revokeObjectURL(url);
  }
  async function chooseFile(file:File|undefined){
    reset();if(!file)return;
    if(file.size>1024*1024){setError('The CSV or Excel file must be 1 MB or smaller.');return;}
    const epoch=previewEpoch.current;setPreviewing(true);
    try{
      const response=await api.post<PreviewResponse>(`/imports/${resource}/preview`,{csv:await fileToCsv(file,resource)});
      if(epoch!==previewEpoch.current)return;
      setPreviewErrors(response.data.errors);
      if(!response.data.valid){setError('Correct the reported rows and preview the CSV again.');return;}
      setRows(response.data.rows.map(item=>item.values));setImportToken(response.data.token??'');
    }catch(problem){if(epoch===previewEpoch.current)setError(problem instanceof Error?problem.message:'Unable to read this CSV or Excel file.');}
    finally{if(epoch===previewEpoch.current)setPreviewing(false);}
  }
  async function finishCommit(data:CommitResponse){
    const next=data.created.map(created=>{const raw=rows[created.row-2]??{};return {row:created.row,label:[raw.first_name,raw.last_name].filter(Boolean).join(' ')||raw.name||`Row ${created.row}`,status:'created' as const};});
    setResults(next);setRecoveryRequired(false);
    try{if(await onComplete()===false)setError('The import was committed, but the list could not refresh. Refresh the page to see the imported records; do not import the CSV again.');else setError('');}catch{setError('The import was committed, but the list could not refresh. Refresh the page to see the imported records; do not import the CSV again.');}
  }
  async function reconcileImport(previewedMessage?:string){
    if(!importToken||recovering)return;setRecovering(true);
    try{
      const response=await api.get<StatusResponse>(`/imports/${resource}/operations/${importToken}`);
      if(response.data.outcome==='COMMITTED'){await finishCommit(response.data);return;}
      setRecoveryRequired(false);setError(previewedMessage?`The import was not committed. ${previewedMessage}`:'No committed receipt was found. Retry the same reviewed import; do not create a replacement preview.');
    }catch{setRecoveryRequired(true);setError('The import outcome still cannot be confirmed. Check this same import token again or retry it; do not start a replacement import.');}
    finally{setRecovering(false);}
  }
  async function runImport(){
    if(!allowCommit||!rows.length||!importToken||running)return;setRunning(true);setError('');setResults([]);
    try{
      const response=await api.post<CommitResponse>(`/imports/${resource}/commit`,{token:importToken},{headers:{'Idempotency-Key':importToken}});
      await finishCommit(response.data);
    }catch(problem){const message=problem instanceof Error?problem.message:'The import request failed';setRecoveryRequired(true);setError('The commit response was not received. Checking the same import token before any replacement import…');await reconcileImport(message);}
    finally{setRunning(false);}
  }
  function downloadFailures(){const lines=['row,message',...previewErrors.map(item=>`${item.row},${csvCell(item.message)}`)];const blob=new Blob(['\uFEFF'+lines.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=`${resource}-import-errors.csv`;link.click();URL.revokeObjectURL(url);}
  const successes=results.filter(result=>result.status==='created').length;
  const failures=results.filter(result=>result.status==='failed').length;
  return <><Button variant="outline" onClick={()=>setOpen(true)}>Import CSV or Excel</Button><Dialog open={open} onOpenChange={next=>{if(!running&&!previewing&&!recovering&&!recoveryRequired){setOpen(next);if(!next)reset();}}}><DialogContent className="max-h-[85vh] max-w-3xl overflow-auto"><DialogHeader><DialogTitle>Import {title}</DialogTitle></DialogHeader>
    <div className="space-y-4"><p className="text-sm text-muted-foreground">Upload CSV or XLSX with up to 200 records, then review before importing. Excel workbooks use a worksheet matching this directory name, or the first worksheet. The server checks all rows together. {peopleDirectory?'This creates directory records only. To give someone a login, use Administration → Create user.':'Only the reviewed new records can be added.'}</p>
      <Button type="button" variant="outline" onClick={downloadTemplate}>Download CSV template</Button>
      <Input aria-label={`Choose ${title} CSV or Excel file`} type="file" accept=".csv,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={running||previewing||recovering||recoveryRequired} onChange={event=>void chooseFile(event.target.files?.[0])}/>
      {error&&<p role="alert" className="text-destructive">{error}</p>}
      {recoveryRequired&&<Button type="button" variant="outline" disabled={recovering||running} onClick={()=>void reconcileImport()}>{recovering?'Checking import status…':'Check this import status'}</Button>}
      {!!previewErrors.length&&<div className="space-y-2"><ul className="list-disc pl-5 text-sm text-destructive">{previewErrors.map((item,index)=><li key={`${item.row}-${index}`}>Row {item.row}: {item.message}</li>)}</ul><Button type="button" variant="outline" onClick={downloadFailures}>Download failure report</Button></div>}
      {!!rows.length&&<div className="space-y-2"><p><strong>{rows.length}</strong> record{rows.length===1?'':'s'} ready. Sensitive account values are never displayed in this preview.</p><div className="max-h-52 overflow-auto rounded-md border"><table className="w-full text-sm"><thead><tr><th className="p-2 text-left">Row</th><th className="p-2 text-left">Record</th><th className="p-2 text-left">Reference</th></tr></thead><tbody>{rows.slice(0,25).map((row,index)=><tr className="border-t" key={index}><td className="p-2">{index+2}</td><td className="p-2">{[row.first_name,row.last_name].filter(Boolean).join(' ')||row.name||'—'}</td><td className="p-2">{row.email||row.grade||row.grade_applying||row.code||'—'}</td></tr>)}</tbody></table></div>{rows.length>25&&<p className="text-sm text-muted-foreground">Showing the first 25 rows.</p>}</div>}
      {!!results.length&&<div aria-live="polite" className="space-y-2"><p>{successes} created; {failures} failed.</p>{failures>0&&<ul className="list-disc pl-5 text-sm text-destructive">{results.filter(result=>result.status==='failed').map(result=><li key={result.row}>Row {result.row} ({result.label}): {result.message}</li>)}</ul>}</div>}
      {allowCommit?<Button type="button" disabled={!rows.length||!importToken||running||previewing||recovering||results.length===rows.length} onClick={()=>void runImport()}>{previewing?'Validating CSV…':running?'Committing import…':recoveryRequired?'Retry same import token':'Import reviewed records'}</Button>:<p className="text-sm font-medium">Preview only. You can check this file here. Importing records requires an authorised school account.</p>}
    </div></DialogContent></Dialog></>;
}
