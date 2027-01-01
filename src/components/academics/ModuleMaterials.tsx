import {Folder as FolderIcon,FolderOpen} from 'lucide-react'
import { LibraryPdfPreview } from '@/components/core/LibraryPdfPreview';
import { EmptyState } from '@/components/ui/EmptyState';
import {useEffect,useState,type ReactNode} from 'react';
import api,{fetchPrivateFile,saveDownload} from '@/lib/api';
import {Button} from '@/components/ui/button';
import {useRequestLease} from '@/hooks/useRequestLease';

type Folder={id:string;name:string;parent:string};
type Material={id:number;title:string;folder:string;live:number;visible_at:string|null;opens?:number;mime:string};
type Listing={folders:Folder[];items:Material[];editable:boolean};
const input='rounded-lg border bg-background px-3 py-2 min-w-0 max-w-full';
export function ModuleMaterials({endpoint,code,children,booksOnly=false}:{endpoint:string;code:string;children?:(preview:boolean)=>ReactNode;booksOnly?:boolean}){
  const [list,setList]=useState<Listing>();
  const [folder,setFolder]=useState(booksOnly?'textbooks':'notes');
  const [preview,setPreview]=useState(false);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [progress,setProgress]=useState('');
  const [remaining,setRemaining]=useState<{files:File[];folder:string;release:string;context:string}>();
  const [receipt,setReceipt]=useState('');
  const [name,setName]=useState('');
  const [previous,setPrevious]=useState<{class_code:string;name:string;academic_year:string}[]>();
  const [source,setSource]=useState('');
  const [past,setPast]=useState<Material[]>([]);
  const [parent,setParent]=useState('');
  const [release,setRelease]=useState('draft');
  const [date,setDate]=useState('');
  const [link,setLink]=useState('');
  const [viewer,setViewer]=useState<{url:string;mime:string;title:string;file:Blob}>();
  const begin=useRequestLease(endpoint+code);
  const url=endpoint+'?subject_code='+encodeURIComponent(code);
  const folders=list?.folders??[];
  const current=folders.find(f=>f.id===folder);
  const editable=list?.editable;
  useEffect(()=>()=>{if(viewer)URL.revokeObjectURL(viewer.url);},[viewer]);
  useEffect(()=>{
    const request=begin('list');
    setList(undefined);setViewer(undefined);setRemaining(undefined);setReceipt('');
    void api.get<Listing>(url+(preview?'&preview=1':''),{signal:request.signal}).then(r=>{
      if(request.current())setList(r.data);
    }).catch(()=>{if(request.current())setError('Materials could not load.');});
    return request.cancel;
  },[begin,url,preview]);
  async function run(task:(signal:AbortSignal)=>Promise<void>,refresh=true){
    const request=begin('task');
    setBusy(true);setError('');
    try{await task(request.signal);}
    catch(e){if(request.current())setError(e instanceof Error?e.message:'Please retry.');}
    finally{
      if(refresh&&request.current()){
        try{const result=await api.get<Listing>(url+(preview?'&preview=1':''),{signal:request.signal});if(request.current())setList(result.data);}
        catch{if(request.current())setError('Refresh to check what was saved.');}
      }
      if(request.current()){setBusy(false);setProgress('');}
    }
  }
  function visibility(){
    if(release!=='scheduled')return release;
    if(!date)throw new Error('Choose a release date and time.');
    return new Date(date).toISOString();
  }
  function action(fields:Record<string,unknown>){
    void run(async signal=>{
      await api.post(endpoint,{...fields,subject_code:code,folder,visibility:fields.action==='release'||fields.action==='link'?visibility():undefined},{signal});
      if(fields.action==='link')setLink('');
    });
  }
  function save(next:Folder[],id:string){
    void run(async signal=>{
      await api.post(endpoint,{action:'folders',subject_code:code,folders:next,previous:folders},{signal});
      setFolder(id);setName('');setParent('');
    });
  }
  function move(offset:number){
    const siblings=folders.filter(x=>x.parent===current?.parent);
    const other=siblings[siblings.findIndex(x=>x.id===folder)+offset];
    if(current&&other)save(folders.map(x=>x===current?other:x===other?current:x),folder);
  }
  function upload(files:File[],retryRelease?:string){
    if(!editable||busy||!current)return;
    void run(async signal=>{
      setReceipt('');
      const when=retryRelease??visibility();
      let repeated=0;
      setRemaining(undefined);
      for(const [i,file] of files.entries()){
        if(signal.aborted)return;
        if(!file.size||file.size>50*1024*1024)throw new Error(file.name+' is empty or exceeds 50 MB. Choose the remaining files again.');
        setProgress('Uploading '+(i+1)+' of '+files.length+' · '+file.name);
        const body=new FormData();
        for(const [key,value] of Object.entries({action:'upload',subject_code:code,folder,title:file.name,visibility:when}))body.set(key,value);
        body.set('file',file);
        try{
          const reply=await api.post<{replayed?:boolean}>(endpoint,body,{signal});
          if(reply.data.replayed)repeated++;
        }catch(e){
          if(!signal.aborted)setRemaining({files:files.slice(i),folder,release:when,context:url});
          throw e;
        }
      }
      if(!signal.aborted)setReceipt(repeated?'Already saved '+repeated+' file(s). Check their existing release dates.':'Saved '+files.length+' file(s).');
    });
  }
  function open(item:Material,download=false){
    void run(async signal=>{
      const path=url+'&open='+item.id;
      if(item.mime==='link'){
        const reply=await api.get<{link:string}>(path,{signal});
        if(!signal.aborted&&reply.data.link.startsWith('https://'))window.location.assign(reply.data.link);
        return;
      }
      const file=await fetchPrivateFile(path,item.mime,signal);
      if(signal.aborted)return;
      if(download)saveDownload(file,item.title);
      else setViewer({url:URL.createObjectURL(file),mime:item.mime,title:item.title,file});
    },false);
  }
  return <section className="space-y-4 rounded-xl border bg-card p-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">{booksOnly?'Class books':'Teaching materials'}</h2>
    {(editable||preview)&&<Button variant="outline" disabled={busy} onClick={()=>{setList(undefined);setViewer(undefined);setRemaining(undefined);setReceipt('');setPast([]);setPreview(!preview);}}>{preview?'Return to editing':'See it as a student'}</Button>}</div>
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    <div className="grid gap-4 md:grid-cols-[12rem_minmax(0,1fr)]">
    <nav aria-label="Module folders" className="flex gap-1 overflow-x-auto md:block md:space-y-1">{folders.filter(f=>!f.parent).flatMap(f=>[f,...folders.filter(x=>x.parent===f.id)]).map(f=>
      <button key={f.id} disabled={busy} aria-pressed={folder===f.id} className={'flex shrink-0 items-center gap-2 rounded-lg p-3 text-left md:w-full '+(f.parent?'pl-7 ':'')+(f.id===folder?'bg-primary text-primary-foreground':'hover:bg-muted')}
        onClick={()=>{setFolder(f.id);setName('');setParent(f.parent);setViewer(undefined);}}>{f.id===folder?<FolderOpen size={18}/>:<FolderIcon size={18}/>}<span className="min-w-0 break-words">{f.name}</span></button>)}</nav>
    <div className="min-w-0 space-y-4">
      {editable&&<fieldset disabled={busy} className="min-w-0 space-y-3">
        <details><summary className="cursor-pointer font-medium">Manage folders</summary>
          <div className="mt-3 flex flex-wrap gap-2">
            <input className={input} placeholder="Folder name" aria-label="Folder name" maxLength={80} value={name} onChange={e=>setName(e.target.value)}/>
            <select className={input} aria-label="Parent folder" value={parent} onChange={e=>setParent(e.target.value)}>
              <option value="">Top level</option>{folders.filter(f=>!f.parent).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <Button disabled={!name.trim()} onClick={()=>{const id='f'+crypto.randomUUID().slice(0,30);save([...folders,{id,name,parent}],id);}}>Add folder</Button>
            {current&&<><Button variant="outline" onClick={()=>save(folders.map(f=>f===current?{...f,parent,name:name.trim()||f.name}:f),folder)}>Rename or move</Button>
            <Button variant="outline" onClick={()=>move(-1)}>Up</Button><Button variant="outline" onClick={()=>move(1)}>Down</Button>
            {folder!=='recordings'&&<Button variant="outline" onClick={()=>save(folders.filter(f=>f!==current),'recordings')}>Delete empty folder</Button>}</>}
          </div>
        </details>
        {current&&<details><summary className="cursor-pointer font-medium" onClick={()=>{
          if(!previous)void run(async signal=>{
            type Course={class_code:string;name:string;academic_year:string;modules:{subject_code:string}[];can_manage:boolean};
            const r=await api.get<Course[]>('/academics/courses',{signal});
            setPrevious(r.data.filter(c=>Number(c.can_manage)&&!endpoint.endsWith('/'+c.class_code+'/materials')&&c.modules.some(m=>m.subject_code===code)));
          },false);
        }}>Copy from last semester</summary>
        {previous?.length===0?<p>No other accessible classes for this module. You can copy existing items as drafts below.</p>:
          <select className={input} aria-label="Source class" value={source} onChange={e=>{
            const id=e.target.value;
            setSource(id);setPast([]);
            if(id)void run(async signal=>{
              const r=await api.get<Listing>('/academics/courses/'+id+'/materials?subject_code='+encodeURIComponent(code),{signal});
              if(r.data.editable)setPast(r.data.items);
            },false);
          }}><option value="">Select a previous class</option>{previous?.map(c=><option key={c.class_code} value={c.class_code}>{c.name} · {c.academic_year}</option>)}</select>}
        {past.map(item=><div key={item.id}>{item.title} <Button variant="outline" onClick={()=>action({action:'copy',source_class:source,id:item.id})}>Copy to {current.name} as draft</Button></div>)}
        </details>}
        {current&&<><div className="flex flex-wrap gap-2"><select className={input} aria-label="Release materials" value={release} onChange={e=>setRelease(e.target.value)}>
          <option value="draft">Draft</option><option value="visible">Visible now</option><option value="scheduled">Visible from</option></select>
          {release==='scheduled'&&<input className={input} aria-label="Release time" type="datetime-local" value={date} onChange={e=>setDate(e.target.value)}/>}</div>
        <label className="block rounded-xl border-2 border-dashed p-4" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();upload(Array.from(e.dataTransfer.files));}}>
          <img src="/online-campus/no-content-backpack.svg" alt="" className="float-left mr-3 h-14 w-14"/>
          <strong className="block break-words">Drop files into {current.name}</strong>
          Released PDF files in Textbooks are also available to linked guardians. Choose files · 50 MB each, 5 GB per school. PDF, Office (DOCX, XLSX, PPTX), images, MP3, WAV or MP4. Retry the same file in this folder to avoid duplicates.
          <input type="file" className="mt-2 block max-w-full" multiple accept=".pdf,.docx,.xlsx,.pptx,.png,.jpg,.jpeg,.webp,.mp3,.wav,.mp4" onChange={e=>{upload(Array.from(e.target.files??[]));e.target.value='';}}/>
        </label>
        <div className="flex flex-wrap gap-2"><input type="url" className={input} aria-label="Material link" placeholder="https://" value={link} onChange={e=>setLink(e.target.value)}/>
          <Button disabled={!link} onClick={()=>action({action:'link',url:link,title:link.slice(0,180)})}>Add link</Button></div></>}
      </fieldset>}
      {remaining&&remaining.folder===folder&&remaining.context===url&&editable&&!busy&&<div className="rounded-lg border p-3 space-y-2">
        <p>Retry {remaining.files.length} file(s) with the original release setting · {remaining.release==='visible'?'Visible now':remaining.release==='draft'?'Draft':new Date(remaining.release).toLocaleString()}</p>
        <Button variant="outline" onClick={()=>upload(remaining.files,remaining.release)}>Retry remaining files</Button>
        <Button variant="ghost" onClick={()=>setRemaining(undefined)}>Dismiss</Button>
      </div>}
      {progress&&<p role="status">{progress}<progress className="block w-full"/></p>}{receipt&&!busy&&<p role="status">{receipt}</p>}
      {current&&<h3 className="break-words text-lg font-semibold">{current.name}</h3>}
      {list&&!current&&<p>Choose a folder.</p>}
      {list && current && folder!=='recordings' && !list.items.some(x=>x.folder===folder) &&
        <EmptyState kind={list.items.length?'folder':'content'} title={current.name} detail="There is no content here yet."
          action="Refresh folder" onAction={()=>void run(async()=>{})}/>}
      {list?.items.filter(x=>x.folder===folder).map(item=><article className="space-y-2 border-t py-3" key={item.id}>
        <h3 className="break-all font-medium">{item.title}</h3>
        {editable&&<p className="text-sm">{Number(item.live)?'Visible':item.visible_at?'Scheduled '+new Date(item.visible_at.replace(' ','T')+'Z').toLocaleString():'Draft'} · {item.opens} students opened</p>}
        <div className="flex flex-wrap gap-2">
        {/^(link|application\/pdf|image\/|audio\/|video\/)/.test(item.mime)&&<Button disabled={busy} onClick={()=>open(item)}>Open</Button>}
        {item.mime!=='link'&&<Button disabled={busy} variant="outline" onClick={()=>open(item,true)}>Download</Button>}
        {editable&&<><Button disabled={busy} variant="outline" onClick={()=>action({action:'release',id:item.id})}>Apply release setting</Button>
          <Button disabled={busy} variant="outline" onClick={()=>action({action:'copy',id:item.id})}>Copy as draft</Button></>}
        </div>
      </article>)}
      {viewer&&<div><Button onClick={()=>setViewer(undefined)}>Close preview</Button>
        {viewer.mime==='application/pdf'?<LibraryPdfPreview file={viewer.file}/>:
          viewer.mime.startsWith('image/')?<img alt={viewer.title} src={viewer.url} className="max-w-full"/>:
          viewer.mime.startsWith('audio/')?<audio controls src={viewer.url}/>:<video controls src={viewer.url} className="w-full"/>}</div>}
      {folder==='recordings'&&children?.(preview)}
    </div></div>
  </section>;
}
