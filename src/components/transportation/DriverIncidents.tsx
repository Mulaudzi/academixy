import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { useRequestLease } from '@/hooks/useRequestLease';
import api from '@/lib/api';

const types = {
  accident: 'Accident',
  late_arrival: 'Late arrival',
  route_deviation: 'Route deviation',
  missing_student: 'Missing learner',
  student_complaint: 'Learner complaint',
  mechanical_issue: 'Mechanical issue',
  safety_violation: 'Safety violation',
  behavior_issue: 'Behaviour concern',
};

type Incident = {
  id: number | string;
  incident_type: keyof typeof types;
  incident_date: string;
  location: string | null;
  description: string;
  severity: string;
  resolution_status: string | null;
};
type Receipt = { incident: Incident; replayed: boolean };
type Attempt = { key: string; details: Record<string, string | boolean | number> };

export function DriverIncidents({ driverId, scope, canReport }: {
  driverId: number;
  scope: string;
  canReport: boolean;
}) {
  const request = useRequestLease(scope);
  const endpoint = '/drivers/' + driverId + '/incidents';
  const [rows, setRows] = useState<Incident[] | null>(null);
  const [listError, setListError] = useState('');
  const [reload, setReload] = useState(0);
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const saving = useRef(false);
  const attempt = useRef<Attempt | null>(null);

  useEffect(() => {
    const lease = request('list');
    const token = api.getToken();
    setListError('');
    api.get<Incident[]>(endpoint, { signal: lease.signal }).then(response => {
      if (lease.current() && api.getToken() === token) setRows(response.data);
    }).catch(problem => {
      if (lease.current() && api.getToken() === token) {
        setListError(problem instanceof Error ? problem.message : 'Could not load incident reports.');
      }
    }).finally(lease.finish);
    return lease.cancel;
  }, [endpoint, request, reload]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canReport || saving.current) return;
    const data = new FormData(event.currentTarget);
    const currentAttempt = attempt.current ?? {
      key: crypto.randomUUID(),
      details: {
        incident_type: String(data.get('type') ?? ''),
        incident_date: String(data.get('date') ?? ''),
        location: String(data.get('location') ?? ''),
        description: String(data.get('description') ?? ''),
        severity: String(data.get('severity') ?? 'minor'),
        students_involved: Number(data.get('learners') || 0),
        injuries_reported: data.has('injuries'),
        police_involved: data.has('police'),
        police_report_number: String(data.get('policeNumber') ?? ''),
      },
    };
    attempt.current = currentAttempt;
    saving.current = true;
    const lease = request('report');
    const token = api.getToken();
    const isCurrent = () => lease.current() && api.getToken() === token;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const result = await api.post<Receipt>(endpoint, currentAttempt.details, {
        signal: lease.signal,
        headers: { 'Idempotency-Key': currentAttempt.key },
      });
      if (!isCurrent()) return;
      const incident = result.data.incident;
      setRows(previous => [incident, ...(previous ?? []).filter(row => String(row.id) !== String(incident.id))]);
      setReload(value => value + 1);
      setNotice('Incident reported.');
      setUncertain(false);
      attempt.current = null;
      setReporting(false);
    } catch (problem) {
      if (!isCurrent()) return;
      if (problem instanceof Error && 'status' in problem && typeof problem.status === 'number' && [400, 401, 403, 404, 422].includes(problem.status)) {
        attempt.current = null;
        setUncertain(false);
        setError(problem.message);
      } else {
        setUncertain(true);
        setError('We could not confirm the report. Retry this submission to avoid creating a duplicate.');
      }
    } finally {
      saving.current = false;
      if (isCurrent()) setBusy(false);
      lease.finish();
    }
  }

  return <section aria-labelledby="driver-incidents-title" className="space-y-4 rounded-lg border p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="driver-incidents-title" className="text-xl font-semibold">Incidents</h2>
      {canReport && !reporting && <Button onClick={() => { setNotice(''); setError(''); setReporting(true); }}>Report incident</Button>}
    </div>
    {notice && <p role="status">{notice}</p>}
    {canReport && reporting && <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={busy || uncertain} className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1"><label htmlFor="driver-incident-type">Incident type</label>
          <select id="driver-incident-type" className="block w-full rounded-md border bg-background p-2" name="type" required defaultValue="">
            <option value="" disabled>Select type</option>
            {Object.entries(types).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <label className="space-y-1">Incident date
          <input className="block w-full rounded-md border bg-background p-2" name="date" type="date" required />
        </label>
        <div className="space-y-1"><label htmlFor="driver-incident-severity">Severity</label>
          <select id="driver-incident-severity" className="block w-full rounded-md border bg-background p-2" name="severity" defaultValue="minor">
            <option value="minor">Minor</option><option value="major">Major</option><option value="critical">Critical</option>
          </select>
        </div>
        <label className="space-y-1">Location
          <input className="block w-full rounded-md border bg-background p-2" name="location" maxLength={500} />
        </label>
        <label className="space-y-1 sm:col-span-2">Description
          <textarea className="block w-full rounded-md border bg-background p-2" name="description" rows={4} required maxLength={5000} />
        </label>
        <label className="space-y-1">Learners involved
          <input className="block w-full rounded-md border bg-background p-2" name="learners" type="number" min={0} max={1000} defaultValue={0} />
        </label>
        <label className="space-y-1">Police report reference
          <input className="block w-full rounded-md border bg-background p-2" name="policeNumber" maxLength={100} />
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" name="injuries" /> Injuries reported</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="police" /> Police involved</label>
      </fieldset>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {!uncertain && <Button type="button" variant="outline" disabled={busy} onClick={() => setReporting(false)}>Cancel</Button>}
        <Button type="submit" disabled={busy}>{busy ? 'Submitting...' : uncertain ? 'Retry submission' : 'Submit incident'}</Button>
      </div>
    </form>}
    {listError && <div className="flex flex-wrap items-center gap-2"><p role="alert">{listError}</p>
      <Button variant="outline" onClick={() => setReload(value => value + 1)}>Retry incident history</Button></div>}
    {!rows && !listError && <p role="status">Loading incidents...</p>}
    {rows?.length === 0 && <p className="text-muted-foreground">No incidents reported.</p>}
    {rows && rows.length > 0 && <ul aria-label="Incident history" className="divide-y">
      {rows.map(row => <li key={row.id} className="space-y-1 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <strong>{types[row.incident_type] ?? row.incident_type}</strong>
          <span className="text-sm text-muted-foreground">{row.incident_date.slice(0, 10)} / {row.severity} / {row.resolution_status?.replace(/_/g, ' ') ?? 'pending'}</span>
        </div>
        {row.location && <p className="text-sm">{row.location}</p>}
        <p className="break-words whitespace-pre-wrap">{row.description}</p>
      </li>)}
    </ul>}
  </section>;
}
