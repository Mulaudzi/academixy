import { ResourcePage } from '@/components/core/ResourcePage';
export default function ActivityLog(){return <ResourcePage title="Activity log" endpoint="/dashboard/activity" fields={[]} columns={[{key:'created_at',label:'Recorded at'},{key:'user_name',label:'User'},{key:'action',label:'Action'},{key:'entity_type',label:'Record type'},{key:'entity_id',label:'Record'}]}/>;}
