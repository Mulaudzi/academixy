import { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useRequestLease } from '@/hooks/useRequestLease';
import api, { fetchPrivateFile, saveDownload } from '@/lib/api';

export type WorkspaceReportType = 'school' | 'plans' | 'customers' | 'revenue' | 'growth' | 'health';
type Format = 'csv' | 'xlsx' | 'pdf';
type Cell = string | number;
type Report = {
  title: string;
  scope: string;
  generated_at: string;
  note: string | null;
  cards: [string, Cell][];
  tables: { title: string; columns: string[]; rows: Cell[][] }[];
  schools: { id: number; name: string }[];
};

const formats = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
  csv: 'text/csv',
};

export function CoreReportView({ title, type = 'school' }: { title: string; type?: WorkspaceReportType }) {
  const { user, currentSchoolId, currentViewRole } = useAuth();
  const token = api.getToken();
  const scope = JSON.stringify([user?.id, user?.role, currentSchoolId, currentViewRole, token, type]);
  if (!user || !token) return null;
  return <ScopedReport key={scope} title={title} type={type} scope={scope} token={token}
    currentSchoolId={currentSchoolId} currentSchoolName={user.school_name} />;
}

function ScopedReport({ title, type, scope, token, currentSchoolId, currentSchoolName }: {
  title: string; type: WorkspaceReportType; scope: string; token: string; currentSchoolId: number; currentSchoolName?: string;
}) {
  const [school, setSchool] = useState(String(currentSchoolId));
  const [schools, setSchools] = useState<Report['schools']>([]);
  const [format, setFormat] = useState<Format>('xlsx');
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [exportError, setExportError] = useState('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const begin = useRequestLease(scope + ':' + school);

  const load = useCallback(async () => {
    const lease = begin();
    if (!lease.current() || api.getToken() !== token) return;
    setData(null);
    setError('');
    setExportError('');
    setLoading(true);
    setExporting(false);
    try {
      const response = await api.get<Report>(`/reports/workspace?type=${type}&school=${school}`, { signal: lease.signal });
      if (!lease.current() || api.getToken() !== token) return;
      setSchools(response.data.schools);
      setData(response.data);
    } catch (failure) {
      if (lease.current() && api.getToken() === token) {
        setError(failure instanceof Error ? failure.message : 'The report could not be loaded.');
      }
    } finally {
      if (lease.current()) setLoading(false);
      lease.finish();
    }
  }, [begin, school, token, type]);

  useEffect(() => { void load(); }, [load]);

  function chooseSchool(next: string) {
    setData(null);
    setLoading(true);
    setSchool(next);
  }

  async function exportReport() {
    const lease = begin('export');
    if (!lease.current() || api.getToken() !== token) return;
    setExporting(true);
    setExportError('');
    try {
      const blob = await fetchPrivateFile(`/reports/workspace?type=${type}&school=${school}&format=${format}`, formats[format], lease.signal);
      if (lease.current() && api.getToken() === token) saveDownload(blob, `academixy-${type}.${format}`);
    } catch (failure) {
      if (lease.current() && api.getToken() === token) {
        setExportError(failure instanceof Error ? failure.message : 'The report could not be exported.');
      }
    } finally {
      if (lease.current()) setExporting(false);
      lease.finish();
    }
  }

  return <DashboardLayout><div className="space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><h1 className="text-3xl font-bold">{title}</h1>
        {data && <p className="mt-1 text-sm text-muted-foreground">{data.scope} · Updated {new Date(data.generated_at).toLocaleString()}</p>}
      </div>
      <Button variant="outline" onClick={() => void load()} disabled={loading || exporting}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
    </header>

    <div data-tour="report-tools" className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
      <div className="min-w-52 space-y-1 text-sm font-medium"><label htmlFor="workspace-report-school">Report school</label>
        <select id="workspace-report-school" className="block w-full rounded-md border bg-background px-3 py-2" value={school}
          onChange={event => chooseSchool(event.target.value)}>
          {schools.length > 0 ? schools.map(option => <option key={option.id} value={option.id}>{option.name}</option>)
            : <option value={String(currentSchoolId)}>{currentSchoolName || 'Current school'}</option>}
          <option value="all">All accessible schools</option>
        </select>
      </div>
      <div className="flex flex-wrap items-end gap-2 sm:ml-auto">
        <div className="space-y-1 text-sm font-medium"><label htmlFor="workspace-report-format">Export format</label>
          <select id="workspace-report-format" className="block rounded-md border bg-background px-3 py-2" value={format}
            disabled={exporting} onChange={event => setFormat(event.target.value as Format)}>
            <option value="xlsx">Excel (.xlsx)</option>
            <option value="pdf">PDF</option>
            <option value="csv">CSV</option>
          </select>
        </div>
        <Button disabled={!data || loading || exporting} onClick={() => void exportReport()}>
          <Download className="mr-2 h-4 w-4" />{exporting ? 'Exporting…' : 'Export report'}
        </Button>
      </div>
    </div>
    {(error || exportError) && <p role="alert" className="rounded-md border border-destructive/40 p-3 text-destructive">{error || exportError}</p>}
    {loading && <p role="status" className="text-muted-foreground">Loading report…</p>}
    {data && <>
      {data.note && <p className="text-sm text-muted-foreground">{data.note}</p>}
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {data.cards.map(([label,value]) => <div key={label} className="rounded-xl border bg-card p-4">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="mt-1 text-xl font-semibold">{typeof value === 'number' ? value.toLocaleString() : value}</dd>
        </div>)}
      </dl>
      {data.tables.map(table => <section key={table.title} className="overflow-hidden rounded-xl border bg-card">
        <h2 className="border-b p-4 text-lg font-semibold">{table.title}</h2>
        {table.rows.length ? <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50"><tr>{table.columns.map(column => <th key={column} scope="col" className="px-4 py-3">{column}</th>)}</tr></thead>
            <tbody>{table.rows.map((row,index) => <tr key={index} className="border-t">
              {row.map((value,column) => <td key={table.columns[column]} className="px-4 py-3">{value}</td>)}
            </tr>)}</tbody>
          </table>
        </div> : <p className="p-4 text-sm text-muted-foreground">No matching records for this scope.</p>}
      </section>)}
    </>}
  </div></DashboardLayout>;
}
