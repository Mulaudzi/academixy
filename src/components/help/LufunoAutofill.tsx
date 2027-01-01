import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useRequestLease } from '@/hooks/useRequestLease';
import api from '@/lib/api';
import './LufunoChat.css';

const fields: Record<string, string[]> = {
  tasks: ['title', 'description'],
  events: ['title', 'description', 'location'],
  opportunities: ['title', 'description', 'eligibility'],
  assignments: ['title', 'description'],
  subjects: ['description'],
};

export function LufunoAutofill({ scope, resource, field, title, onApply }:
  { scope: string; resource: string; field: string; title: string; onApply: (value: string) => void }) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const begin = useRequestLease(scope);
  const supported = fields[resource]?.includes(field);
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!supported) return;
    const lease = begin('availability');
    api.get<{ available: boolean }>('/help/assistant', { signal: lease.signal })
      .then(({ data }) => { if (lease.current()) setAvailable(data.available === true); })
      .catch(() => { if (lease.current()) setAvailable(false); })
      .finally(lease.finish);
    return lease.cancel;
  }, [begin, supported]);
  if (!supported || !available) return null;

  async function prepare() {
    const lease = begin('autofill');
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post<{ field: string; suggestions: string[] }>('/help/assistant/autofill',
        { resource, field, title: Array.from(title).slice(0, 160).join('') }, { signal: lease.signal });
      if (lease.current() && data.field === field) setSuggestions(data.suggestions);
    } catch (problem) {
      if (lease.current()) setError(problem instanceof Error ? problem.message : 'Unable to prepare drafts.');
    } finally {
      if (lease.current()) setBusy(false);
      lease.finish();
    }
  }

  return <div className="lufuno-autofill">
    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void prepare()}>
      {busy ? 'Preparing drafts…' : suggestions.length ? 'Generate alternatives' : 'AI auto-fill'}
    </Button>
    {error && <p role="alert">{error}</p>}
    {suggestions.length > 0 && <div className="lufuno-drafts" aria-label="Review suggested drafts">
      {suggestions.map(value => <div key={value}>
        <p>{value}</p>
        <Button type="button" size="sm" variant="ghost" onClick={() => { onApply(value); setSuggestions([]); }}>Use this draft</Button>
      </div>)}
    </div>}
  </div>;
}

