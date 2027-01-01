import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { DeleteConfirmationModal } from '@/components/modals';

type Role = 'master' | 'admin' | 'teacher' | 'staff';
type Category = 'people' | 'academics' | 'operations' | 'communications' | 'finance' | 'settings' | 'deletion_requests';
type GovernanceConfig = {
  deletion_approver_role: 'owner' | 'master' | 'admin';
  permissions_reviewed_at: string | null;
  role_permissions: Record<Role, Record<Category, boolean>>;
};
type OnboardingState = {
  complete: boolean;
  completed_count: number;
  required_count: number;
  items: {id:string;label:string;complete:boolean;href:string}[];
  config: GovernanceConfig;
  can_edit: boolean;
};
type DeletionRequest = {
  id:string;can_decide:boolean;can_execute:boolean;status:'pending'|'approved'|'rejected'|'executed';resource_path:string;
  resource_label:string;requester_role:string;requested_at:string;approver_role:string;
};
type DeletionState = {can_review:boolean;requests:DeletionRequest[]};

const roles: {id:Role;label:string}[] = [
  {id:'master',label:'Master'}, {id:'admin',label:'Admin'},
  {id:'teacher',label:'Teacher'}, {id:'staff',label:'Staff'},
];
const categories: {id:Category;label:string}[] = [
  {id:'people',label:'People'}, {id:'academics',label:'Academics'},
  {id:'operations',label:'Operations'}, {id:'communications',label:'Communications'},
  {id:'finance',label:'Finance'}, {id:'settings',label:'Settings'},
  {id:'deletion_requests',label:'Request deletions'},
];

export function GovernanceOnboarding(){
  const [onboarding,setOnboarding]=useState<OnboardingState|null>(null);
  const [deletions,setDeletions]=useState<DeletionState|null>(null);
  const [draft,setDraft]=useState<GovernanceConfig|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [confirmRequest,setConfirmRequest]=useState<DeletionRequest|null>(null);

  const load=useCallback(async()=>{
    setError('');
    try{
      const [setup,requests]=await Promise.all([
        api.get<OnboardingState>('/governance/onboarding'),
        api.get<DeletionState>('/governance/deletion-requests'),
      ]);
      setOnboarding(setup.data);setDraft(setup.data.config);setDeletions(requests.data);
    }catch(e){setError(e instanceof Error?e.message:'Unable to load school onboarding');}
  },[]);
  useEffect(()=>{void load();},[load]);

  async function save(){
    if(!draft||busy)return;setBusy(true);setError('');
    try{
      const response=await api.put<OnboardingState>('/governance/onboarding',{
        deletion_approver_role:draft.deletion_approver_role,
        role_permissions:draft.role_permissions,
      });
      setOnboarding(response.data);setDraft(response.data.config);toast.success('Onboarding permissions saved');
      await load();
    }catch(e){setError(e instanceof Error?e.message:'Unable to save onboarding');}
    finally{setBusy(false);}
  }
  function toggle(role:Role,category:Category){
    setDraft(current=>current?{...current,role_permissions:{...current.role_permissions,[role]:{...current.role_permissions[role],[category]:!current.role_permissions[role][category]}}}:current);
  }
  async function reject(request:DeletionRequest){
    if(busy)return;setBusy(true);setError('');
    try{await api.post(`/governance/deletion-requests/${request.id}/reject`,{reason:'Rejected by the final deletion approver'});toast.success('Deletion request rejected');await load();}
    catch(e){setError(e instanceof Error?e.message:'Unable to reject deletion');}
    finally{setBusy(false);}
  }
  async function approveAndDelete(){
    const request=confirmRequest;if(!request||busy)return;setBusy(true);setError('');
    try{
      if(request.status==='pending')await api.post(`/governance/deletion-requests/${request.id}/approve`);
      await api.request(request.resource_path,{method:'DELETE',headers:{'X-Deletion-Approval-ID':request.id}});
      toast.success(`Deletion completed for ${request.resource_label}`);setConfirmRequest(null);await load();
    }catch(e){setError(e instanceof Error?e.message:'Unable to complete approved deletion');}
    finally{setBusy(false);}
  }

  if(!onboarding&&!deletions&&!error)return null;
  const activeRequests=deletions?.requests.filter(request=>request.status==='pending'||request.status==='approved')??[];
  
  return <section className="mb-6 space-y-5" aria-label="School onboarding and deletion governance">
    {error&&<p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    {onboarding&&<div className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-sm font-medium text-primary">School onboarding</p><h2 className="text-2xl font-semibold">School permissions and deletion approvals</h2><p className="text-sm text-muted-foreground">{onboarding.completed_count} of {onboarding.required_count} required steps complete.</p></div>
        <span className="rounded-full bg-muted px-3 py-1 text-sm font-medium">{Math.round(onboarding.completed_count/onboarding.required_count*100)}%</span>
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {onboarding.items.map(item=><Link key={item.id} to={item.href} className="flex items-center gap-3 rounded-lg border p-3 hover:bg-muted/50">
          <span aria-hidden className={`flex h-6 w-6 items-center justify-center rounded-full text-sm ${item.complete?'bg-emerald-600 text-white':'border'}`}>{item.complete?'✓':'·'}</span>
          <span className={item.complete?'text-muted-foreground line-through':''}>{item.label}</span>
        </Link>)}
      </div>
      {onboarding.can_edit&&draft&&<div className="mt-6 space-y-5 border-t pt-5">
        <label className="block max-w-sm text-sm font-medium">Final deletion approver
          <select className="mt-2 w-full rounded-md border bg-background p-2" value={draft.deletion_approver_role} onChange={event=>setDraft({...draft,deletion_approver_role:event.target.value as GovernanceConfig['deletion_approver_role']})}>
            <option value="owner">Owner</option><option value="master">Master</option><option value="admin">Admin</option>
          </select>
        </label>
        <div><h3 className="font-semibold">Role permissions</h3><p className="text-sm text-muted-foreground">Each tick keeps the role’s existing access. Clearing a tick blocks that category for everyone in the role.</p>
          <p className="mt-2 text-sm text-muted-foreground">Keep People on for teachers to see assigned learners and their family contacts. For staff, People allows designated HR officers to use employment profiles. Each person still needs the relevant school role or assignment.</p>
          {(!draft.role_permissions.teacher.people || !draft.role_permissions.staff.people || !draft.role_permissions.staff.communications)&&<div role="status" className="mt-3 space-y-1 rounded-xl border border-amber-500/60 p-3 text-sm">
            <strong>Review the effects of these choices</strong>
            {!draft.role_permissions.teacher.people&&<p>Teachers will lose their learner lists and class reports.</p>}
            {!draft.role_permissions.staff.people&&<p>Staff appointed to HR will lose access to employment profiles.</p>}
            {!draft.role_permissions.staff.communications&&<p>Staff will be unable to compose school messages.</p>}
          </div>}
          <div className="mt-3 overflow-auto"><table className="w-full min-w-[720px] text-sm"><thead><tr><th className="p-2 text-left">Role</th>{categories.map(category=><th className="p-2 text-center" key={category.id}>{category.label}</th>)}</tr></thead>
          <tbody>{roles.map(role=><tr className="border-t" key={role.id}><th className="p-2 text-left">{role.label}</th>{categories.map(category=><td className="p-2 text-center" key={category.id}><input aria-label={`${role.label}: ${category.label}`} type="checkbox" checked={draft.role_permissions[role.id][category.id]} onChange={()=>toggle(role.id,category.id)}/></td>)}</tr>)}</tbody></table></div>
        </div>
        <Button onClick={()=>void save()} disabled={busy}>{busy?'Saving…':'Save onboarding governance'}</Button>
      </div>}
    </div>}
    {deletions&&activeRequests.length>0&&<div className="rounded-xl border bg-card p-5 shadow-sm">
      <h2 className="text-xl font-semibold">Deletion approvals</h2>
      <p className="text-sm text-muted-foreground">{deletions.can_review?'Review records waiting for the final deletion officer.':'Your deletion requests awaiting a decision.'}</p>
      <div className="mt-4 space-y-3">{activeRequests.map(request=><div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3" key={request.id}>
        <div><p className="font-medium">{request.resource_label}</p><p className="text-xs text-muted-foreground">Requested by {request.requester_role} · {new Date(request.requested_at).toLocaleString()} · {request.status}</p></div>
        {(request.status==='approved'?request.can_execute:request.can_decide)&&<div className="flex gap-2">{request.status==='pending'&&<Button variant="outline" disabled={busy} onClick={()=>void reject(request)}>Reject</Button>}<Button variant="destructive" disabled={busy} onClick={()=>setConfirmRequest(request)}>{request.status==='approved'?'Complete deletion':'Approve & delete'}</Button></div>}
      </div>)}</div>
    </div>}
    <DeleteConfirmationModal open={confirmRequest!==null} onOpenChange={open=>{if(!open&&!busy)setConfirmRequest(null);}} title="Approve and delete record?" description={`This will approve deletion of ${confirmRequest?.resource_label??'this record'} under the record's retention rules. Linked records may still prevent deletion.`} onConfirm={()=>void approveAndDelete()} isLoading={busy}/>
  </section>;
}
