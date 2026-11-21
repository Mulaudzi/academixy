import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import api from '@/lib/api';
import type { Field, Row } from './ResourcePage';

type ImportResult = { row: number; label: string; status: 'created'|'failed'; message?: string };

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { cell += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') {
      if (cell !== '') throw new Error('A quoted value must begin at the start of a cell.');
      quoted = true;
    } else if (char === ',') { row.push(cell); cell = ''; }
    else if (char === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += char;
  }
  if (quoted) throw new Error('The CSV contains an unclosed quoted value.');
  if (cell !== '' || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
  return rows.filter(values => values.some(value => value.trim() !== ''));
}

function csvCell(value: string) { return `"${value.replace(/"/g, '""')}"`; }

export function BulkImportDialog({ title, endpoint, fields, onComplete }: { title:string;endpoint:string;fields:Field[];onComplete:()=>Promise<void> }) {
  const [open,setOpen]=useState(false);
  const [rows,setRows]=useState<Record<string,string>[]>([]);
  const [error,setError]=useState('');
  const [running,setRunning]=useState(false);
  const [results,setResults]=useState<ImportResult[]>([]);
  const importFields=useMemo(()=>fields.filter(field=>!field.reference),[fields]);
  const headers=useMemo(()=>importFields.map(field=>field.key),[importFields]);
  const required=useMemo(()=>new Set(importFields.filter(field=>field.required).map(field=>field.key)),[importFields]);

  function reset(){setRows([]);setError('');setResults([]);setRunning(false);}
  function downloadTemplate(){
    const example=importFields.map(field=>field.required?`Example ${field.label}`:'');
    const blob=new Blob(['\uFEFF'+headers.map(csvCell).join(',')+'\r\n'+example.map(csvCell).join(',')+'\r\n'],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=`${endpoint.replace(/^\//,'')}-import-template.csv`;link.click();URL.revokeObjectURL(url);
  }
  async function chooseFile(file:File|undefined){
    reset();if(!file)return;
    if(file.size>1024*1024){setError('The CSV must be 1 MB or smaller.');return;}
    try{
      const parsed=parseCsv((await file.text()).replace(/^\uFEFF/,''));
      if(parsed.length<2)throw new Error('The CSV needs a header and at least one data row.');
      const incoming=parsed[0].map(value=>value.trim());
      if(new Set(incoming).size!==incoming.length)throw new Error('CSV headers must be unique.');
      const unknown=incoming.filter(value=>!headers.includes(value));
      if(unknown.length)throw new Error(`Unknown column${unknown.length===1?'':'s'}: ${unknown.join(', ')}`);
      const missing=[...required].filter(value=>!incoming.includes(value));
      if(missing.length)throw new Error(`Missing required column${missing.length===1?'':'s'}: ${missing.join(', ')}`);
      if(parsed.length-1>200)throw new Error('A single import is limited to 200 records.');
      const mapped=parsed.slice(1).map((values,rowIndex)=>{
        if(values.length!==incoming.length)throw new Error(`Row ${rowIndex+2} has ${values.length} cells; expected ${incoming.length}.`);
        return Object.fromEntries(incoming.map((key,index)=>[key,values[index].trim()]));
      });
      const invalid=mapped.findIndex(row=>[...required].some(key=>!row[key]));
      if(invalid>=0)throw new Error(`Row ${invalid+2} is missing a required value.`);
      setRows(mapped);
    }catch(problem){setError(problem instanceof Error?problem.message:'Unable to read this CSV.');}
  }
  async function runImport(){
    if(!rows.length||running)return;setRunning(true);setError('');setResults([]);
    const next:ImportResult[]=[];
    for(let index=0;index<rows.length;index+=1){
      const raw=rows[index];const payload:Row={};
      for(const field of importFields){const value=raw[field.key];if(value!=='')payload[field.key]=field.type==='number'?Number(value):value;}
      const label=[raw.first_name,raw.last_name].filter(Boolean).join(' ')||`Row ${index+2}`;
      try{await api.post(endpoint,payload);next.push({row:index+2,label,status:'created'});}
      catch(problem){next.push({row:index+2,label,status:'failed',message:problem instanceof Error?problem.message:'Unable to create record'});}
      setResults([...next]);
    }
    setRunning(false);if(next.some(result=>result.status==='created'))await onComplete();
  }
  const successes=results.filter(result=>result.status==='created').length;
  const failures=results.filter(result=>result.status==='failed').length;
  return <><Button variant="outline" onClick={()=>setOpen(true)}>Import CSV</Button><Dialog open={open} onOpenChange={next=>{if(!running){setOpen(next);if(!next)reset();}}}><DialogContent className="max-h-[85vh] max-w-3xl overflow-auto"><DialogHeader><DialogTitle>Import {title}</DialogTitle></DialogHeader>
    <div className="space-y-4"><p className="text-sm text-muted-foreground">Download the template, add up to 200 records, then review before importing. Each failed row is reported and can be corrected without retyping successful rows.</p>
      <Button type="button" variant="outline" onClick={downloadTemplate}>Download CSV template</Button>
      <Input aria-label={`Choose ${title} CSV`} type="file" accept=".csv,text/csv" disabled={running} onChange={event=>void chooseFile(event.target.files?.[0])}/>
      {error&&<p role="alert" className="text-destructive">{error}</p>}
      {!!rows.length&&<div className="space-y-2"><p><strong>{rows.length}</strong> record{rows.length===1?'':'s'} ready. Password values are never displayed in this preview.</p><div className="max-h-52 overflow-auto rounded-md border"><table className="w-full text-sm"><thead><tr><th className="p-2 text-left">Row</th><th className="p-2 text-left">Name</th><th className="p-2 text-left">Email</th></tr></thead><tbody>{rows.slice(0,25).map((row,index)=><tr className="border-t" key={index}><td className="p-2">{index+2}</td><td className="p-2">{[row.first_name,row.last_name].filter(Boolean).join(' ')||'—'}</td><td className="p-2">{row.email||'—'}</td></tr>)}</tbody></table></div>{rows.length>25&&<p className="text-sm text-muted-foreground">Showing the first 25 rows.</p>}</div>}
      {!!results.length&&<div aria-live="polite" className="space-y-2"><p>{successes} created; {failures} failed.</p>{failures>0&&<ul className="list-disc pl-5 text-sm text-destructive">{results.filter(result=>result.status==='failed').map(result=><li key={result.row}>Row {result.row} ({result.label}): {result.message}</li>)}</ul>}</div>}
      <Button type="button" disabled={!rows.length||running||results.length===rows.length} onClick={()=>void runImport()}>{running?`Importing ${results.length} of ${rows.length}…`:'Import reviewed records'}</Button>
    </div></DialogContent></Dialog></>;
}
