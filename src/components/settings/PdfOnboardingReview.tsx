import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {readTextPdf} from '@/lib/pdfText';
import {schoolDocumentProposals,type SchoolDocumentProposal as Proposal} from '@/lib/schoolDocumentProposals';

type SchoolDraft=Record<string,string>;
const MAX_BYTES=10*1024*1024,MAX_PAGES=30;
export function PdfOnboardingReview({onApply}:{onApply:(draft:SchoolDraft)=>void}){
 const[busy,setBusy]=useState(false),[error,setError]=useState(''),[proposals,setProposals]=useState<Proposal[]>([]),[selected,setSelected]=useState<string[]>([]),[digest,setDigest]=useState('');
 async function parse(file:File|undefined){setError('');setProposals([]);setSelected([]);setDigest('');if(!file)return;setBusy(true);try{const{text,digest:nextDigest}=await readTextPdf(file,{maxBytes:MAX_BYTES,maxPages:MAX_PAGES});const found=schoolDocumentProposals(text);if(!found.length)throw new Error('No supported school-profile fields were found. You can still enter them manually.');setProposals(found);setSelected(found.map(item=>item.field));setDigest(nextDigest);}catch(problem){setError(problem instanceof Error?problem.message:'The PDF could not be read.');}finally{setBusy(false);}}
 function apply(){onApply(Object.fromEntries(proposals.filter(item=>selected.includes(item.field)).map(item=>[item.field,item.value])));setProposals([]);setSelected([]);}
 return <section className="space-y-3 rounded-lg border p-4"><div><h2 className="font-semibold">Prefill from a school PDF</h2><p className="text-sm text-muted-foreground">The PDF is read in this browser. Suggestions are staged for review and never saved automatically.</p></div><Input aria-label="School information PDF" type="file" accept="application/pdf,.pdf" disabled={busy} onChange={event=>void parse(event.target.files?.[0])}/>{busy&&<p role="status">Reading PDF…</p>}{error&&<p role="alert" className="text-destructive">{error}</p>}{proposals.length>0&&<div className="space-y-2"><p className="text-xs text-muted-foreground">Document fingerprint: {digest.slice(0,16)}…</p>{proposals.map(item=><label key={item.field} className="flex gap-3 rounded border p-3"><input type="checkbox" checked={selected.includes(item.field)} onChange={event=>setSelected(current=>event.target.checked?[...current,item.field]:current.filter(field=>field!==item.field))}/><span><strong>{item.label}:</strong> {item.value}<span className="block text-xs text-muted-foreground">{item.confidence} confidence · {item.source}</span></span></label>)}<Button type="button" disabled={!selected.length} onClick={apply}>Apply selected suggestions to form</Button></div>}</section>;
}
