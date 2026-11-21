import { useCallback, useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useRequestLease } from '@/hooks/useRequestLease';
import api from '@/lib/api';

type Summary = {
  counts: Record<string, number>;
  by_grade: { grade: string; students: number }[];
  attendance_by_day: { date: string; present: number; total: number }[];
  average_grade: number | null;
  scope: string;
  generated_at: string;
};

export function CoreReportView({ title }: { title: string }) {
  const { user, currentSchoolId, currentViewRole } = useAuth();
  const token = api.getToken();
  const scope = JSON.stringify([user?.id, user?.role, currentSchoolId, currentViewRole, token, title]);
  // Remount before rendering another authority's report, not after its first paint.
  return user && token ? <ScopedCoreReportView key={scope} title={title} scope={scope} token={token} /> : null;
}

function ScopedCoreReportView({ title, scope, token }: { title: string; scope: string; token: string }) {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const begin = useRequestLease(scope);

  const load = useCallback(async (exportReport = false) => {
    // Reads and exports share a channel: an older response cannot restore a report
    // after a later refresh has refused access or superseded its content.
    const lease = begin();
    if (!lease.current() || api.getToken() !== token) return;
    setData(null);
    setError('');
    setLoading(true);
    setExporting(exportReport);
    try {
      // Export reauthorizes through the server instead of downloading cached data.
      const response = await api.get<Summary>('/reports/core', { signal: lease.signal });
      if (!lease.current() || api.getToken() !== token) return;
      setData(response.data);
      if (exportReport) {
        const url = URL.createObjectURL(new Blob([JSON.stringify(response.data, null, 2)], { type: 'application/json' }));
        try {
          const link = document.createElement('a');
          link.href = url;
          link.download = 'academixy-core-report.json';
          document.body.appendChild(link);
          link.click();
          link.remove();
        } finally {
          URL.revokeObjectURL(url);
        }
      }
    } catch (failure) {
      if (lease.current() && api.getToken() === token) {
        setData(null);
        setError(failure instanceof Error ? failure.message : 'Unable to load reports');
      }
    } finally {
      if (lease.current()) {
        setLoading(false);
        setExporting(false);
      }
      lease.finish();
    }
  }, [begin, token]);

  useEffect(() => { void load(); }, [load]);

  return <DashboardLayout><div className="space-y-6">
    <div className="flex flex-wrap justify-between gap-4">
      <h1 className="text-3xl font-bold">{title}</h1>
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => void load()}>Refresh</Button>
        <Button disabled={!data || loading} onClick={() => void load(true)}>{exporting ? 'Exporting report…' : 'Export report'}</Button>
      </div>
    </div>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {loading && <p role="status">Loading…</p>}
    {data && <>
      <p>{data.scope} · Updated {new Date(data.generated_at).toLocaleString()}</p>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {Object.entries(data.counts).map(([key, value]) => <div key={key} className="p-4 border rounded-lg">
          <p className="capitalize">{key.replace(/_/g, ' ')}</p><strong className="text-2xl">{value}</strong>
        </div>)}
      </div>
      <p>Average recorded grade: {data.average_grade === null ? 'No marks recorded' : data.average_grade + '%'}</p>
      <h2 className="text-xl font-semibold">Active students by grade</h2>
      <table className="w-full"><thead><tr><th className="text-left">Grade</th><th className="text-left">Students</th></tr></thead>
        <tbody>{data.by_grade.map(row => <tr key={row.grade ?? 'none'}><td>{row.grade || 'Unassigned'}</td><td>{row.students}</td></tr>)}</tbody>
      </table>
      <h2 className="text-xl font-semibold">Attendance by date</h2>
      <table className="w-full"><thead><tr><th className="text-left">Date</th><th className="text-left">Present or late</th><th className="text-left">Records</th></tr></thead>
        <tbody>{data.attendance_by_day.map(row => <tr key={row.date}><td>{row.date}</td><td>{row.present}</td><td>{row.total}</td></tr>)}</tbody>
      </table>
    </>}
  </div></DashboardLayout>;
}
