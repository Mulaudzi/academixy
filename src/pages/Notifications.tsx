import { canAct } from '@/config/navigationAccess';
import { useConfirmAction } from "@/components/ui/confirm-action";
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Bell,Check,Loader2,Trash2} from 'lucide-react';
import {DashboardLayout} from '@/components/dashboard/DashboardLayout';
import {Card,CardContent} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {PageLoadingFallback} from '@/components/errors/PageLoadingFallback';
import {useAuth} from '@/contexts/AuthContext';
import {useRequestLease} from '@/hooks/useRequestLease';
import {toast} from 'sonner';
import api from '@/lib/api';

type NotificationRow={id:number;title:string;message:string;type:string;read:boolean;created_at:string};
type Notification={id:number;title:string;message:string;type:string;read:boolean;timestamp:string};

export default function Notifications(){
 return <DashboardLayout><NotificationContent /></DashboardLayout>;
}

export function NotificationContent(){
 const confirmAction = useConfirmAction();
 const{user,currentSchoolId}=useAuth(),scope=`${user?.id??'anonymous'}:${currentSchoolId}`,scopeRef=useRef(scope),beginLoad=useRequestLease(scope);scopeRef.current=scope;
 const canWrite=canAct(user,'notifications:write');
 const[notifications,setNotifications]=useState<Notification[]>([]),[filter,setFilter]=useState<'all'|'unread'|'read'>('all'),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState<Set<number|string>>(new Set()),pending=useRef(new Set<number|string>());
 const load=useCallback(async()=>{const lease=beginLoad('notifications');setLoading(true);setError('');try{const response=user?.role==='student'?await api.post<NotificationRow[]>('/notifications/sync',{limit:100},{signal:lease.signal}):await api.get<NotificationRow[]>('/notifications?limit=100',{signal:lease.signal});if(!lease.current())return;setNotifications((response.data??[]).map(row=>({id:row.id,title:row.title,message:row.message,type:row.type,read:Boolean(row.read),timestamp:row.created_at})));}catch(problem){if(lease.current())setError(problem instanceof Error?problem.message:'Unable to load notifications');}finally{if(lease.current())setLoading(false);lease.finish();}},[beginLoad,user?.role]);
 useEffect(()=>{pending.current.clear();setBusy(new Set());setNotifications([]);setFilter('all');void load();},[load,scope]);
 const mutate=useCallback(async(key:number|string,operation:()=>Promise<unknown>,apply:()=>void,success?:string)=>{if(!canWrite||pending.current.has(key))return;const submittedScope=scope;pending.current.add(key);setBusy(current=>new Set(current).add(key));try{await operation();if(scopeRef.current!==submittedScope)return;apply();if(success)toast.success(success);}catch(problem){if(scopeRef.current===submittedScope)toast.error(problem instanceof Error?problem.message:'Unable to update notifications');}finally{if(scopeRef.current===submittedScope){pending.current.delete(key);setBusy(current=>{const next=new Set(current);next.delete(key);return next;});}}},[scope,canWrite]);
 const filtered=useMemo(()=>notifications.filter(item=>filter==='all'||(filter==='read'?item.read:!item.read)),[filter,notifications]),unread=notifications.filter(item=>!item.read).length;
 const typeStyle=(type:string)=>type==='alert'?'bg-red-100 text-red-800':type==='message'?'bg-green-100 text-green-800':type==='announcement'||type==='opportunity'?'bg-blue-100 text-blue-800':'bg-gray-100 text-gray-800';
 const markRead=(id:number)=>mutate(id,()=>api.markNotificationRead(id),()=>setNotifications(current=>current.map(item=>item.id===id?{...item,read:true}:item)));
 const markAll=()=>mutate('read-all',()=>api.markAllNotificationsRead(),()=>setNotifications(current=>current.map(item=>({...item,read:true}))),'All notifications marked as read');
 const remove=async(id:number,title:string)=>{if(!await confirmAction({ title: `Delete “${title}”?`, description: 'This cannot be undone.', action: 'Delete notification', destructive: true }))return;void mutate(id,()=>api.deleteNotification(id),()=>setNotifications(current=>current.filter(item=>item.id!==id)),'Notification deleted');};
 const clear=async()=>{if(!await confirmAction({ title: 'Delete all notifications?', description: 'This clears the school’s notifications and cannot be undone.', action: 'Delete all', destructive: true }))return;void mutate('clear-all',()=>api.clearNotifications(),()=>setNotifications([]),'All notifications cleared');};
 if(loading&&notifications.length===0)return <PageLoadingFallback title="Notifications"/>;
 return <div className="space-y-6">
  <div className="flex flex-col items-start justify-between gap-4 sm:flex-row"><div><h1 className="text-3xl font-bold">Notifications</h1><p className="mt-1 text-muted-foreground">{notifications.length?unread?`${unread} unread notification${unread===1?'':'s'}`:'All caught up':'No notifications'}</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={loading} onClick={()=>void load()}>{loading?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:<Bell className="mr-2 h-4 w-4"/>}Refresh</Button>{canWrite&&<><Button variant="outline" disabled={!unread||busy.has('read-all')} onClick={()=>void markAll()}><Check className="mr-2 h-4 w-4"/>Mark all read</Button><Button variant="destructive" disabled={!notifications.length||busy.has('clear-all')} onClick={clear}>Clear all</Button></>}</div></div>
  {error&&<div role="alert" className="flex items-center justify-between gap-4 rounded border border-destructive/40 p-4"><span>{error}</span><Button variant="outline" onClick={()=>void load()}>Retry</Button></div>}
  <div className="flex gap-2 border-b">{(['all','unread','read'] as const).map(value=><button key={value} className={`border-b-2 px-4 py-2 text-sm font-medium ${filter===value?'border-primary text-primary':'border-transparent text-muted-foreground'}`} onClick={()=>setFilter(value)}>{value[0].toUpperCase()+value.slice(1)}{value==='unread'&&unread?` (${unread})`:''}</button>)}</div>
  {!filtered.length?<Card><CardContent className="p-12 text-center"><Bell className="mx-auto mb-4 h-12 w-12 text-muted-foreground"/><p className="text-muted-foreground">{notifications.length?'No notifications in this filter':'No notifications yet'}</p></CardContent></Card>:<div className="space-y-3">{filtered.map(item=><Card key={item.id} className={!item.read?'border-primary bg-primary/5':''}><CardContent className="flex gap-4 p-4"><div className="w-3 shrink-0 pt-2">{!item.read&&<span className="block h-3 w-3 rounded-full bg-primary"/>}</div><div className="min-w-0 flex-1"><div className="mb-1 flex flex-wrap items-center gap-2"><h2 className="font-semibold">{item.title}</h2><Badge variant="outline" className={typeStyle(item.type)}>{item.type}</Badge><span className="ml-auto text-xs text-muted-foreground">{new Date(item.timestamp).toLocaleString()}</span></div><p className="whitespace-pre-wrap text-sm text-muted-foreground">{item.type==='timetable'?item.message.split('\n').map((line,i)=><span className="block" key={i}>{line.startsWith('Was: ')?<del>{line}</del>:line.startsWith('Now: ')?<strong>&rarr; {line}</strong>:line}</span>):item.message}</p>{item.type==='timetable'&&<div className="flex gap-3"><a className="underline" href="/dashboard/timetable">See my week</a>{canWrite&&!item.read&&<Button disabled={busy.has(item.id)} onClick={()=>void markRead(item.id)}>Got it</Button>}</div>}</div><div className="flex shrink-0 gap-2">{canWrite&&!item.read&&<Button size="icon" variant="outline" aria-label={`Mark ${item.title} as read`} disabled={busy.has(item.id)} onClick={()=>void markRead(item.id)}><Check className="h-4 w-4"/></Button>}{canWrite&&<Button size="icon" variant="destructive" aria-label={`Delete ${item.title}`} disabled={busy.has(item.id)} onClick={()=>remove(item.id,item.title)}><Trash2 className="h-4 w-4"/></Button>}</div></CardContent></Card>)}</div>}
 </div>;
}
