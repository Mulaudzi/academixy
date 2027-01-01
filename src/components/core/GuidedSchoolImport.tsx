import {useState} from 'react';
import readXlsxFile from 'read-excel-file/browser';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import api from '@/lib/api';
import { duplicateRows, importAdvice, privateColumn, matchImportHeaders, readImportCsv, requiredImportFields, writeReviewedCsv } from '@/lib/guidedImport';
import type { SchoolImportResource } from '@/lib/structuredSchoolDocument';

type Sheet = { name: string; cells: string[][] };
type Issue = { row: number; message: string };
type Preview = { valid: boolean; token?: string; state?: string; errors: Issue[] };
type Receipt = { outcome: string; count: number };
type Props = { allowCommit:boolean; options: { resource: SchoolImportResource; label: string }[]; headers: Record<SchoolImportResource,readonly string[]> };
const label = (key: string) => key.replace(/_/g,' ').replace(/^./,letter=>letter.toUpperCase());
const cell = (value: unknown) => value instanceof Date ? value.toISOString().slice(0,10) : String(value??'');

export function GuidedSchoolImport({options,headers,allowCommit}:Props) {
  const [destination,setDestination] = useState<SchoolImportResource>();
  const [sheets,setSheets] = useState<Sheet[]>([]);
  const [active,setActive] = useState(0);
  const [extra,add]=useState<string[]>([]);
  const [mapping,setMapping] = useState<string[]>([]);
  const [records,setRecords] = useState<Record<string,string>[]>();
  const [issues,setIssues] = useState<Issue[]>([]);
  const [token,setToken] = useState<string>();
  const [uncertain,setUncertain] = useState(false);
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState('');
  const [error,setError] = useState('');
  const sheet=sheets[active];
  const fields=destination ? headers[destination] : [];
  const inputFields=sheet?.cells[0] ?? [];
  const required=destination ? requiredImportFields[destination] : [];
  const visibleFields=fields.filter(field=>required.includes(field) || mapping.includes(field) || extra.includes(field));
  const advice=destination?importAdvice(destination,[...mapping,...extra],records):[];
  const remaining=fields.filter(field=>!visibleFields.includes(field));
  const duplicates=records && destination ? duplicateRows(records,destination) : new Set<number>();

  function resetReview(){
    setRecords(undefined);setIssues([]);setToken(undefined);setError('');setStatus('');
  }

  async function upload(file?: File){
    if(!destination || !file) return;
    resetReview();setSheets([]);setBusy(true);
    try {
      if(file.size===0 || file.size>1024*1024) throw Error('Choose a spreadsheet up to 1 MB.');
      let found:Sheet[];
      if (/\.xlsx$/i.test(file.name)){
        const workbook=await readXlsxFile(file);
        found=workbook.map(tab=>({name:tab.sheet,cells:tab.data.map(row=>row.map(cell)).filter(row=>row.some(value=>value.trim()))}));
      } else if (/\.csv$/i.test(file.name)) found=[{name:file.name,cells:readImportCsv(await file.text())}];
      else throw Error('Choose an Excel (.xlsx) or CSV file.');
      found=found.filter(item=>item.cells.length>1);
      if(!found.length) throw Error('The first row should contain column names, with records underneath.');
      setSheets(found);choose(0,found);
    } catch(problem){
      setError(problem instanceof Error ? problem.message : 'The spreadsheet could not be read.');
    } finally {setBusy(false);}
  }

  function choose(index:number,items=sheets){
    resetReview();setActive(index);add([]);
    setMapping(matchImportHeaders(items[index]?.cells[0]??[],fields));
  }

  function review(){
    if(!sheet) return;
    if(sheet.cells.length>201 || inputFields.length>60 || sheet.cells.some(row=>row.length>60)){
      setError('Use up to 200 records and 60 columns at a time. Split this worksheet and try again.');
      return;
    }
    setError('');setToken(undefined);setStatus('');
    setRecords(sheet.cells.slice(1).map(row=>Object.fromEntries(visibleFields.map(field=>{
      const index=mapping.indexOf(field);
      return [field,index>=0 ? row[index]??'' : ''];
    }))));
  }

  async function validate(){
    if(!destination || !records?.length || duplicates.size) return;
    setBusy(true);setToken(undefined);setIssues([]);setError('');setStatus('');
    try {
      const {data}=await api.post<Preview>(`/imports/${destination}/preview`,{csv:writeReviewedCsv(visibleFields,records)});
      setIssues(data.errors);
      if(data.valid && data.token){
        setToken(data.token);
        setStatus(!allowCommit?'File checked. No records were imported.':data.state==='COMMITTED'?'These rows were already imported. You can retrieve the previous result.':'The rows passed validation. Review them before importing.');
      }else setError('Review the highlighted rows, then check the records again.');
    } catch(problem){setError(problem instanceof Error ? problem.message :'Validation failed.');}
    finally{setBusy(false);}
  }

  async function commit(){
    if(!allowCommit || !destination || !token) return;
    setBusy(true);setError('');
    try {
      let receipt:Receipt;
      try{
        receipt=(await api.post<Receipt>(`/imports/${destination}/commit`,{token},{headers:{'Idempotency-Key':token}})).data;
      }catch{
        receipt=(await api.get<Receipt>(`/imports/${destination}/operations/${token}`)).data;
      }
      if(receipt.outcome!=='COMMITTED') throw Error('Import outcome is pending.');
      setToken(undefined);setRecords(undefined);setSheets([]);setUncertain(false);
      setStatus(`Imported ${receipt.count} records into ${options.find(option=>option.resource===destination)?.label}.`);
    }catch{
      setUncertain(true);
      setError('The import result could not be confirmed. Check or retry this same import before replacing the reviewed file.');
    }finally{setBusy(false);}
  }

  function changeRow(index:number, field:string, value:string){
    setToken(undefined);setIssues([]);setStatus('');setError('');
    setRecords(current=>current?.map((row,rowIndex)=>rowIndex===index?{...row,[field]:value}:row));
  }

  return <section aria-labelledby="guided-import" className="min-w-0 max-w-full space-y-5 rounded-lg border bg-card p-4 sm:p-5">
    <header><h2 id="guided-import" className="text-xl font-semibold">Import a spreadsheet</h2>
      <p className="text-sm text-muted-foreground">Choose where your records belong. Upload your spreadsheet, check the column matches, then edit and review the rows before importing.</p></header>
    <fieldset disabled={busy || uncertain} className="min-w-0 space-y-4">
      <label className="block" htmlFor="guided-import-destination">Where should these records go?</label>
      <select id="guided-import-destination" className="w-full rounded border bg-background p-2" value={destination??''}
        onChange={event=>{setDestination((event.target.value||undefined) as SchoolImportResource|undefined);setSheets([]);resetReview();}}>
        <option value="">Choose a destination</option>
        {options.map(item=><option key={item.resource} value={item.resource}>{item.label}</option>)}
      </select>
      {destination && <label className="block">Excel or CSV file
        <Input type="file" accept=".xlsx,.csv" onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';void upload(file);}} />
      </label>}
      {sheets.length>1 && <label className="block">Worksheet
        <select value={active} className="ml-2 rounded border bg-background p-2" onChange={event=>choose(Number(event.target.value))}>
          {sheets.map((tab,index)=><option key={tab.name} value={index}>{tab.name}</option>)}
        </select>
      </label>}
      {sheet&&<aside className="space-y-1 rounded-xl border border-primary/25 bg-primary/5 p-4 text-sm">
        <h3 className="font-medium">Lufuno’s import guide</h3>
        <p>{mapping.filter(Boolean).length} of {inputFields.length} columns matched. This check runs in your browser. No spreadsheet data goes to an AI provider.</p>
        {inputFields.some(privateColumn)&&<p>Sign-in and secret columns are skipped automatically.</p>}
        {advice.map(note=><p key={note}>{note}</p>)}
        {!!duplicates.size&&<p>{duplicates.size} rows need a duplicate check.</p>}
      </aside>}
      {sheet && !records && <div className="space-y-3">
        <h3 className="font-semibold">Match columns</h3>
        <p className="text-sm text-muted-foreground">Check the suggested matches. Skipped columns won’t be imported. You can fill missing required values in the review table.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {inputFields.map((header,index)=><label key={index} className="text-sm">{header||`Unnamed column ${index+1}`}
            <select className="mt-1 block w-full rounded border bg-background p-2" value={mapping[index]??''}
              disabled={privateColumn(header)}
              onChange={event=>setMapping(current=>current.map((field,position)=>position===index?event.target.value:field===event.target.value?'':field))}>
              <option value="">Skip column</option>
              {fields.map(field=><option key={field} value={field}>{label(field)}</option>)}
            </select>
          </label>)}
        </div>
        <Button type="button" variant="outline" onClick={()=>setMapping(matchImportHeaders(inputFields,fields))}>Restore suggested matches</Button>
        <Button className="ml-2" type="button" onClick={review}>Review rows</Button>
      </div>}
      {records && <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Review {records.length} rows</h3>
          <Button type="button" variant="outline" onClick={resetReview}>Change column matches</Button>
        </div>
        {remaining.length>0&&<label className="block text-sm">Add a column to complete missing details
          <select className="mt-1 block w-full rounded border bg-background p-2" value="" onChange={e=>{
            const key=e.target.value;
            if(!remaining.includes(key))return;
            add([...extra,key]);setToken(undefined);setIssues([]);setStatus('');setError('');
            setRecords(records.map(record=>({...record,[key]:''})));
          }}><option value="">Select a field</option>{remaining.map(key=><option key={key} value={key}>{label(key)}</option>)}</select>
        </label>}
        {duplicates.size>0 && <p role="alert" className="text-destructive">Possible duplicates are highlighted. Correct a row or remove the duplicate before checking the file.</p>}
        <div className="overflow-auto rounded-lg border">
          <table className="w-full text-sm"><thead><tr><th className="p-2 text-left">Row</th>
            {visibleFields.map(field=><th key={field} className="min-w-40 p-2 text-left">{label(field)}{required.includes(field) ? ' *' : ''}</th>)}
            <th className="p-2 text-left">Action</th>
          </tr></thead><tbody>{records.map((row,index)=>{
            const notes=issues.filter(issue=>issue.row===index+2);
            return <tr key={index} className={duplicates.has(index)||notes.length ? 'border-t bg-destructive/10' : 'border-t'}>
              <th scope="row" className="p-2 text-left">{index+1}{duplicates.has(index)&&<small className="block text-destructive">Duplicate</small>}
                {notes.map((issue,i)=><small key={i} className="block text-destructive">{issue.message}</small>)}
              </th>
              {visibleFields.map(field=><td key={field} className="p-1"><Input aria-label={`Row ${index+1} ${label(field)}`} value={row[field]??''}
                onChange={event=>changeRow(index,field,event.target.value)}/></td>)}
              <td className="p-1"><Button type="button" size="sm" variant="outline" aria-label={`Remove row ${index+1}`}
                onClick={()=>{setRecords(records.filter((_,position)=>position!==index));setToken(undefined);setIssues([]);setStatus('');setError('');}}>Remove</Button></td>
            </tr>;
          })}</tbody></table>
        </div>
        <Button type="button" disabled={!records.length||!!duplicates.size||busy} onClick={()=>void validate()}>Check records</Button>
      </div>}
    </fieldset>
    {busy&&<p role="status">Working…</p>}
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    {status&&<p role="status">{status}</p>}
    {token&&allowCommit&&<Button type="button" disabled={busy} onClick={()=>void commit()}>{uncertain ? 'Check or retry this import' : 'Import reviewed records'}</Button>}
  </section>;
}

