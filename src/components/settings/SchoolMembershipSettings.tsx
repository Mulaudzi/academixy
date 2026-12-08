import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import api from '@/lib/api';

const roles = ['teacher', 'staff', 'driver', 'student', 'parent'];

export function SchoolInviteForm() {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('staff');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await api.post<{ captured: boolean }>('/school-invitations', { email, role });
      setEmail('');
      setMessage(result.data.captured ? 'Invitation captured for testing.' : 'Invitation sent.');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Unable to send the invitation.');
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={send} className="max-w-lg space-y-3 rounded-xl border bg-card p-5">
    <h2 className="font-semibold">Invite someone to this school</h2>
    <div>
      <Label htmlFor="invite-email">Email address</Label>
      <Input id="invite-email" type="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} />
    </div>
    <div>
      <Label htmlFor="invite-role">School role</Label>
      <select id="invite-role" className="block w-full rounded-md border bg-background p-2 capitalize" value={role} onChange={event => setRole(event.target.value)}>
        {roles.map(name => <option key={name} value={name}>{name}</option>)}
      </select>
    </div>
    <Button disabled={busy} type="submit">{busy ? 'Sending…' : 'Send invitation'}</Button>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </form>;
}

export function DefaultSchoolSetting({ schoolId, schoolName }: { schoolId: number; schoolName?: string }) {
  const [saved, setSaved] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const request = new AbortController();
    void api.get<{ school_id: number | null }>('/auth/default-school', { signal: request.signal })
      .then(response => setSaved(response.data.school_id))
      .catch(() => { if (!request.signal.aborted) setError('Could not load your default school.'); });
    return () => request.abort();
  }, []);

  async function save() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await api.post<{ school_id: number }>('/auth/default-school', {});
      setSaved(response.data.school_id);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not save your default school.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="space-y-3 rounded-xl border bg-card p-5">
    <h2 className="font-semibold">Default school</h2>
    <p className="text-sm text-muted-foreground">Switch to the school you want to open automatically next time, then set it here.</p>
    <Button variant="outline" disabled={busy || !schoolId || saved === schoolId} onClick={() => void save()}>
      {saved === schoolId ? 'Current school is your default' : `Set ${schoolName || 'current school'} as default`}
    </Button>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}
