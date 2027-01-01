import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { canAct } from '@/config/navigationAccess';
import { RestrictedHistory } from './WorkReports';
import { ResourcePage } from '@/components/core/ResourcePage';

const auditColumns = [
  { key: 'created_at', label: 'Recorded at' },
  { key: 'user_name', label: 'Who' },
  { key: 'action_label', label: 'Action' },
  { key: 'entity_label', label: 'Record type' },
  { key: 'record_label', label: 'Record' },
];

export default function ActivityLog() {
  const [params]=useSearchParams();
  const {user}=useAuth();
  const history=canAct(user,'audit:history');
  if(history && params.get('view')==='history')return <RestrictedHistory/>;
  return <ResourcePage headerExtra={history?<Button variant="outline" asChild><Link to="?view=history">Access and activity history</Link></Button>:undefined} title="Activity log" endpoint="/dashboard/activity" fields={[]} columns={auditColumns} />;
}
