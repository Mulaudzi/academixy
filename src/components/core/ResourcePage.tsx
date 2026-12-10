import { useConfirmAction } from "@/components/ui/confirm-action";
import { useCallback, useEffect, useRef, useState } from 'react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import api from '@/lib/api';
import { canAct, canOpen } from '@/config/navigationAccess';
import { useRequestLease } from '@/hooks/useRequestLease';
import { collectReferenceChoices, referenceId } from '@/lib/referenceChoices';
import { BulkImportDialog } from '@/components/core/BulkImportDialog';
import { rowsFrom, type Row } from '@/components/core/resourceRows';
import { useSuggestionShortcut } from '@/hooks/useSuggestionShortcut';
import { focusedFieldHint } from '@/lib/pageHelp';

export type Field = { key: string; label: string; type?: 'text' | 'number' | 'date' | 'time' | 'email' | 'password' | 'textarea'; required?: boolean; step?: string; createOnly?: boolean; importOnly?: boolean; importable?: boolean; importKey?: string; options?: string[]; optionsFor?: (row: Row|null) => string[]; multiple?: boolean; reference?: string; default?: string };
const referenceCreatePaths: Record<string,string> = {
  '/classes': '/dashboard/classes',
  '/teachers': '/dashboard/teachers',
  '/parents': '/dashboard/parents',
  '/students': '/dashboard/students',
  '/subjects': '/dashboard/subjects',
  '/transport/routes': '/dashboard/transport',
};
const addReferenceValue = '__academixy_add_reference__';
type MutationKind = 'save'|'delete';
type ResourcePageProps = { title: string; endpoint: string; fields: Field[]; columns: {key:string;label:string}[]; actions?: (row: Row, reload: () => Promise<void>) => React.ReactNode; query?: string; headerExtra?: React.ReactNode; importable?: boolean };
export function ResourcePage(props: ResourcePageProps) {
  const {user,currentSchoolId,isLoading} = useAuth();
  const [mutation,setMutation] = useState<MutationKind|null>(null);
  const pendingMutation = useRef<{owner:symbol;kind:MutationKind}|null>(null);
  const mounted = useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  // The HTTP write outlives a modal lease and keyed resource/authority remounts.
  // Only its owner can release this component's gate after the request settles.
  const claimMutation = useCallback((kind:MutationKind)=>{
    if(!mounted.current||pendingMutation.current)return null;
    const owner=Symbol('resource-mutation');pendingMutation.current={owner,kind};setMutation(kind);
    return()=>{if(pendingMutation.current?.owner!==owner)return;pendingMutation.current=null;if(mounted.current)setMutation(null);};
  },[]);
  const currentMutation = useCallback(()=>pendingMutation.current?.kind??null,[]);
  const token = api.getToken();
  const school = currentSchoolId ?? user?.school_id;
  // A new authority/resource must not render the previous rows, choices or draft even once.
  const scope = JSON.stringify([user?.id ?? null,currentSchoolId ?? user?.school_id ?? null,user?.role ?? '',token,props.endpoint,props.query ?? '',props.fields]);
  return user && token && !isLoading ? <ScopedResourcePage key={scope} {...props} scope={scope} token={token} school={school} mutation={mutation} claimMutation={claimMutation} currentMutation={currentMutation}/> : null;
}
function ScopedResourcePage({ title, endpoint, fields, columns, actions, query = '', headerExtra, importable = false, scope, token, school, mutation, claimMutation, currentMutation }: ResourcePageProps & {scope:string;token:string;school:number|undefined;mutation:MutationKind|null;claimMutation:(kind:MutationKind)=>null|(()=>void);currentMutation:()=>MutationKind|null}) {
  const confirmAction = useConfirmAction();
  const { user } = useAuth();
  const canCreate = canAct(user, 'create:' + endpoint);
  const canEdit = canAct(user, 'update:' + endpoint);
  const canDelete = canAct(user, 'delete:' + endpoint);
  const readOnly = !canCreate && !canEdit;
  const isEditableRecord = (row: Row) => endpoint !== '/schools' || Number(row.id) === Number(school);
  const singularTitle=title==='Classes'?'Class':title.replace(/s$/,'');
  const [rows,setRows] = useState<Row[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [search,setSearch] = useState('');
  const [open,setOpen] = useState(false);
  const [selected,setSelected] = useState<Row | null>(null);
  const [values,setValues] = useState<Record<string,string>>({});
  const [references,setReferences] = useState<Record<string,Row[]>>({});
  const [page,setPage] = useState(1);
  const [hasNext,setHasNext] = useState(false);
  const [formError,setFormError] = useState('');
  const [choicesLoading,setChoicesLoading] = useState(false);
  const [choicesError,setChoicesError] = useState(false);
  const beginRead = useRequestLease(`${scope}:page:${page}`);
  const beginForm = useRequestLease(scope);
  const formLease = useRef<ReturnType<typeof beginForm> | null>(null);
  const choicesReady = useRef(false);
  const saveLease = useRef<ReturnType<typeof beginForm>|null>(null);
  const saving = mutation==='save';
  const mutating = mutation!==null;
  const ownSaving = saving&&saveLease.current===formLease.current;
  const ownSavePending = ()=>currentMutation()==='save'&&saveLease.current===formLease.current;
  const suggestionResource=endpoint.replace(/^\//,'').replace(/[^a-z_-]/g,''),suggestionsEnabled=['tasks','events','opportunities','assignments','subjects','transportroutes'].includes(suggestionResource);
  const applySuggestion = useCallback((field:string,value:string)=>{
    if(currentMutation())return;
    setValues(previous=>({...previous,[field]:value}));
  },[currentMutation]);
  const suggestion = useSuggestionShortcut(suggestionResource,values,applySuggestion,open&&!readOnly&&!mutating&&suggestionsEnabled);
  function changeValue(key:string,value:string){
    if(ownSavePending())return;
    setValues(previous=>({...previous,[key]:value}));
  }
  function toggleOption(field:Field,option:string,checked:boolean){
    if(ownSavePending())return;
    const current=(values[field.key]??'').split(',').map(value=>value.trim()).filter(Boolean);
    const next=checked?[...new Set([...current,option])]:current.filter(value=>value!==option);
    changeValue(field.key,next.join(','));
  }
  const reload = useCallback(async () => {
    const lease = beginRead();
    if (!lease.current() || api.getToken() !== token) return false;
    setRows([]);setHasNext(false);setLoading(true);setError('');
    try { const response=await api.get(`${endpoint}?limit=50&page=${page}${query ? '&'+query : ''}`,{signal:lease.signal});if (!lease.current() || api.getToken() !== token) return false;const items=rowsFrom(response);setRows(items);setHasNext(items.length===50);return true; }
    catch(e) { if (lease.current() && api.getToken() === token) {setRows([]);setHasNext(false);setError(e instanceof Error ? e.message : 'Unable to load records');}return false; }
    finally { if (lease.current() && api.getToken() === token) setLoading(false);lease.finish(); }
  },[endpoint,page,query,beginRead,token]);
  useEffect(()=>{ void reload(); },[reload]);
  function closeForm() {
    formLease.current?.cancel();formLease.current=null;
    choicesReady.current=false;
    setOpen(false);setChoicesLoading(false);setReferences({});setFormError('');setChoicesError(false);
  }
  async function loadChoices(lease: ReturnType<typeof beginForm>, row: Row | null) {
    const current = () => lease.current() && api.getToken() === token;
    if (!current()) return;
    choicesReady.current=false;setReferences({});setChoicesLoading(true);setChoicesError(false);setFormError('');
    const loaded: Record<string,Row[]> = {}, collections = new Map<string,Row[]>();
    try {
      for (const field of fields.filter(f=>!f.importOnly&&(!row||!f.createOnly))) if (field.reference) {
        if (!current()) return;
        let choices=collections.get(field.reference);
        if (!choices) {
          choices=await collectReferenceChoices(field.reference,(path,signal)=>api.get(path,{signal}),{signal:lease.signal,current,schoolId:school});
          if (!current()) return;
          collections.set(field.reference,choices);
        }
        loaded[field.key]=choices;
      }
      if (!current()) return;
      setReferences(loaded);choicesReady.current=true;
    } catch(e) {
      if (current()) {setReferences({});setChoicesError(true);setFormError(e instanceof Error?e.message:'Unable to load complete choices');}
    } finally {if(current())setChoicesLoading(false);}
  }
  async function showForm(row:Row|null) {
    if(row ? (!canEdit || !isEditableRecord(row) || currentMutation()==='delete') : !canCreate)return;
    const lease=beginForm();if(!lease.current()||api.getToken()!==token)return;
    formLease.current=lease;choicesReady.current=false;
    setReferences({});setChoicesError(false);
    setSelected(row);setFormError('');setValues(Object.fromEntries(fields.map(f=>[f.key,String(row?.[f.key]??f.default??'')])));setOpen(true);
    await loadChoices(lease,row);
  }
  async function retryChoices() {
    if(ownSavePending())return;
    const lease=beginForm();if(!lease.current()||api.getToken()!==token)return;
    formLease.current=lease;await loadChoices(lease,selected);
  }
  function changeSelect(field:Field,value:string) {
    if(value!==addReferenceValue){changeValue(field.key,value);return;}
    const path=field.reference&&referenceCreatePaths[field.reference];
    if(!path)return;
    window.open(path,'_blank','noopener,noreferrer');
  }
  const activeFields=fields.filter(f=>!f.importOnly&&(!selected||!f.createOnly));
  const unavailable=activeFields.filter(field=>field.reference && values[field.key] && !references[field.key]?.some(row=>referenceId(row.id)===referenceId(values[field.key])));
  const optionLabel=(row:Row)=>String(row.name??row.title??row.route_name??row.vehicle_number??`${row.first_name??''} ${row.last_name??''}`).trim()||`Record #${row.id}`;
  const labelCounts=new Map<string,Map<string,number>>();
  function choiceLabel(field:Field,row:Row) {
    let counts=labelCounts.get(field.key);
    if(!counts){counts=new Map();for(const choice of references[field.key]??[]){const label=optionLabel(choice);counts.set(label,(counts.get(label)??0)+1);}labelCounts.set(field.key,counts);}
    const label=optionLabel(row);
    return counts.get(label)===1?label:`${label} (#${row.id})`;
  }
  async function save(event:React.FormEvent) {
    event.preventDefault();
    if(selected ? !canEdit : !canCreate)return;
    const lease=formLease.current;
    if (!lease?.current() || api.getToken()!==token || !choicesReady.current || currentMutation()) return;
    if(unavailable.length){setFormError('Choose an available '+unavailable[0].label+' before saving.');return;}
    const payload:Row={};
    for(const field of activeFields){const value=values[field.key]??'';if(value!=='')payload[field.key]=field.type==='number'||field.reference?Number(value):value;else if(field.required){setFormError(field.label+' is required');return;} }
    const release=claimMutation('save');if(!release)return;
    saveLease.current=lease;setFormError('');
    // Closing a dialog discards its UI result; it cannot roll back an accepted server write.
    let saved=false;
    try { if(selected)await api.put(`${endpoint}/${selected.id}`,payload);else await api.post(endpoint,payload);saved=true; }
    catch(e) { if (lease.current() && api.getToken()===token) setFormError(e instanceof Error ? e.message : 'Unable to save'); }
    finally { release(); }
    if(saved&&lease.current()&&api.getToken()===token){closeForm();await reload();}
  }
  async function remove(row:Row){
    if(!canDelete || !isEditableRecord(row))return;
    if(currentMutation()||formLease.current?.current()||api.getToken()!==token)return;
    if(!await confirmAction({ title: 'Delete record?', description: 'Linked records may prevent deletion.', action: 'Delete record', destructive: true }))return;
    if(currentMutation()||formLease.current?.current()||api.getToken()!==token)return;
    const lease=beginRead('delete');
    if(!lease.current()||api.getToken()!==token){lease.finish();return;}
    const release=claimMutation('delete');
    if(!release){lease.finish();return;}
    let refresh=false;
    try{
      setError('');
      await api.delete(`${endpoint}/${row.id}`);
      refresh=lease.current()&&api.getToken()===token;
    }catch(e){
      if(lease.current()&&api.getToken()===token)setError(e instanceof Error?e.message:'Unable to delete');
    }finally{release();lease.finish();}
    if(refresh)await reload();
  }
  const visible=rows.filter(row=>Object.values(row).some(value=>String(value??'').toLowerCase().includes(search.toLowerCase())));
  return <DashboardLayout><div className="space-y-6">
    <div data-tour="resource-tools" className="flex flex-wrap justify-between gap-4"><h1 className="text-3xl font-bold">{title}</h1><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>void reload()}>Refresh</Button>{importable&&canCreate&&<BulkImportDialog title={title} endpoint={endpoint} fields={fields} onComplete={reload}/>} {canCreate&&<Button onClick={()=>void showForm(null)}>Add {singularTitle}</Button>}</div></div>
    <Input aria-label="Search records" placeholder="Search this page…" value={search} onChange={e=>setSearch(e.target.value)}/>
    {headerExtra}
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    {loading?<p role="status">Loading…</p>:error&&!rows.length?null:<div data-tour="resource-list" className="overflow-auto border rounded-lg"><table className="w-full text-sm"><thead><tr>{columns.map(c=><th key={c.key} className="p-3 text-left">{c.label}</th>)}<th className="p-3 text-left">Actions</th></tr></thead><tbody>{visible.map(row=><tr key={String(row.id)} className="border-t">{columns.map(c=><td key={c.key} className="p-3">{String(row[c.key]??'—')}</td>)}<td className="p-3"><div className="flex flex-wrap gap-2">{canEdit&&isEditableRecord(row)&&<Button size="sm" variant="outline" disabled={mutation==='delete'} onClick={()=>void showForm(row)}>Edit</Button>}{canDelete&&isEditableRecord(row)&&<Button size="sm" variant="outline" disabled={mutating||open} onClick={()=>void remove(row)}>Delete</Button>}{actions?.(row,async()=>{await reload();})}</div></td></tr>)}</tbody></table>{!visible.length&&<p className="p-4">No records found.</p>}</div>}
    <div className="flex gap-3 items-center"><Button variant="outline" disabled={page===1||loading} onClick={()=>setPage(p=>p-1)}>Previous</Button><span>Page {page}</span><Button variant="outline" disabled={!hasNext||loading} onClick={()=>setPage(p=>p+1)}>Next</Button></div>
    <Dialog open={open} onOpenChange={next=>{if(!next)closeForm();}}><DialogContent className="max-h-[85vh] overflow-auto"><DialogHeader><DialogTitle>{readOnly?'Preview':selected?'Edit':'Add'} {singularTitle}</DialogTitle><DialogDescription>{readOnly
      ? 'You can try the form here. Exit the school test role to save a record.'
      : 'Complete the fields below, then save the record.'}</DialogDescription></DialogHeader><form onSubmit={save} onKeyDown={suggestion.onKeyDown} className="space-y-4"> {!readOnly&&suggestionsEnabled&&<p className="text-xs text-muted-foreground">Press Ctrl+Space in a descriptive field for a writing suggestion. Review the suggestion before saving.</p>}<fieldset disabled={ownSaving} className="space-y-4">{activeFields.map(field=>{const options=field.optionsFor?.(selected)??field.options;const hint=focusedFieldHint(field),hintId=hint?'core-'+field.key+'-hint':undefined;const canAddReference=!readOnly&&!!field.reference&&!!referenceCreatePaths[field.reference]&&canOpen(user,referenceCreatePaths[field.reference])&&canAct(user,'create:'+field.reference);return <div key={field.key}><Label hint={false} id={'core-'+field.key+'-label'} htmlFor={field.multiple?undefined:'core-'+field.key}>{field.label}</Label>{hint&&<p id={hintId} className="mb-1 text-sm text-muted-foreground">{hint}</p>}{options&&field.multiple?<div id={'core-'+field.key} aria-describedby={hintId} role="group" aria-labelledby={'core-'+field.key+'-label'} className="grid gap-2 rounded-md border p-3 sm:grid-cols-2">{options.map(option=>{const selectedOptions=(values[field.key]??'').split(',').map(value=>value.trim());return <label key={option} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selectedOptions.includes(option)} onChange={event=>toggleOption(field,option,event.target.checked)}/><span>{option.replace(/_/g,' ')}</span></label>;})}</div>:field.reference||options?<><select disabled={!!field.reference&&(choicesLoading||choicesError)} id={'core-'+field.key} aria-describedby={hintId} required={field.required} className="w-full border rounded-md p-2 bg-background" value={values[field.key]??''} onChange={e=>changeSelect(field,e.target.value)}><option value="">Select…</option>{field.reference&&!choicesLoading&&!choicesError&&values[field.key]&&unavailable.some(f=>f.key===field.key)&&<option value={values[field.key]} disabled>Unavailable selection — choose another</option>}{options?.map(v=><option key={v} value={v}>{v.replace(/_/g,' ')}</option>)}{references[field.key]?.map(row=><option key={String(row.id)} value={String(row.id)}>{choiceLabel(field,row)}</option>)}{canAddReference&&<option value={addReferenceValue}>＋ Add new {field.label.toLowerCase()}…</option>}</select>{canAddReference&&<Button type="button" variant="ghost" size="sm" className="mt-1" disabled={choicesLoading||ownSaving} onClick={()=>void retryChoices()}>Refresh {field.label.toLowerCase()} list</Button>}</>:field.type==='textarea'?<textarea id={'core-'+field.key} aria-describedby={hintId} data-suggestion-field={field.key} required={field.required} className="w-full border rounded-md p-2 bg-background" value={values[field.key]??''} onChange={e=>changeValue(field.key,e.target.value)}/>:<Input id={'core-'+field.key} aria-describedby={hintId} data-suggestion-field={field.key} type={field.type??'text'} step={field.step} required={field.required} value={values[field.key]??''} onChange={e=>changeValue(field.key,e.target.value)}/>}</div>;})}</fieldset>{choicesLoading&&<p role="status">Loading complete choices…</p>}{!choicesLoading&&!choicesError&&unavailable.length>0&&<p role="alert">Choose an available {unavailable[0].label} before saving.</p>}{suggestion.message&&<p role="status" className="text-sm text-muted-foreground">{suggestion.message}</p>}{formError&&<p role="alert" className="text-destructive">{formError}</p>}{choicesError&&<Button type="button" variant="outline" onClick={()=>void retryChoices()}>Retry choices</Button>}{mutating&&!ownSaving&&<p role="status">{saving?'A previous save':'A deletion'} is still pending. This draft can be saved when it finishes.</p>} {readOnly
      ? <Button type="button" variant="outline" onClick={closeForm}>Close preview</Button>
      : <Button type="submit" disabled={mutating || suggestion.busy || choicesLoading || choicesError || unavailable.length>0}>{ownSaving?'Saving…':suggestion.busy?'Preparing suggestion…':'Save'}</Button>}</form></DialogContent></Dialog>
  </div></DashboardLayout>;
}
