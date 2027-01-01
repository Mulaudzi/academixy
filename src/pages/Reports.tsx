import { CoreReportView } from '@/components/core/CoreReportView';

import {useAuth} from '@/contexts/AuthContext';

export default function Reports() {
  const {user}=useAuth();
  return <CoreReportView title={user?.role==='teacher'?'My assigned classes':'School Reports'} />;
}
