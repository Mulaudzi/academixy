import { ResourcePage } from '@/components/core/ResourcePage';
export default function ActivityLog(){return <ResourcePage title="Activity log" endpoint="/dashboard/activity" fields={[]} columns={[{key:'created_at',label:'Recorded at'},{key:'user_name',label:'User'},{key:'action_display',label:'Action'},{key:'record_display',label:'Affected record or details'}]}/>;}
