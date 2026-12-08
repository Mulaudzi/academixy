import { Navigate, useParams } from 'react-router-dom';
import { CoreReportView } from '@/components/core/CoreReportView';

const reports = {
  revenue: 'Revenue & Plans',
  growth: 'Growth Metrics',
  health: 'Platform Health',
} as const;

export default function Analytics() {
  const { report } = useParams();
  if (report !== 'revenue' && report !== 'growth' && report !== 'health') {
    return <Navigate to="/dashboard/analytics/growth" replace />;
  }
  return <CoreReportView type={report} title={reports[report]} />;
}
