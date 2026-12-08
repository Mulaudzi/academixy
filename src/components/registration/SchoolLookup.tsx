import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';

export const dbeProvinces = [
  'Western Cape', 'Eastern Cape', 'Northern Cape', 'Free State', 'KwaZulu-Natal',
  'North West', 'Gauteng', 'Mpumalanga', 'Limpopo',
];

export const provinceForEmis = (emis: string) =>
  /^[1-9][0-9]{8}$/.test(emis) ? dbeProvinces[Number(emis[0]) - 1] : undefined;

export type DbeSchool = {
  nat_emis: string; official_name: string; province: string;
  district: string | null; sector: string | null; phase: string | null;
  street_address: string | null; town_city: string | null; postal_code: string | null; telephone: string | null;
};

export function SchoolLookup({ onSelect }: { onSelect: (school: DbeSchool) => void }) {
  const listId = useId();
  const [query, setQuery] = useState('');
  const [province, setProvince] = useState('');
  const [results, setResults] = useState<DbeSchool[]>([]);
  const [active, setActive] = useState(-1);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [open, setOpen] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [candidate, setCandidate] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    if (query.trim().length < 3 || candidate) return;
    const timer = window.setTimeout(() => {
      setState('loading');
      const search = new URLSearchParams({ q: query.trim(), province });
      void api.get<DbeSchool[]>('/schools/search?' + search, { signal: controller.signal })
        .then(({ data }) => {
          if (controller.signal.aborted) return;
          setResults(data);
          setState('ready');
        })
        .catch(problem => {
          if (controller.signal.aborted) return;
          setError(problem instanceof Error ? problem.message : 'School search is unavailable.');
          setState('error');
        });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, province, candidate]);

  useEffect(() => {
    if (!candidate) return;
    const controller = new AbortController();
    void api.get<DbeSchool>('/schools/validate/' + candidate, { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) onSelect(data); })
      .catch(problem => {
        if (controller.signal.aborted) return;
        setError(problem instanceof Error ? problem.message : 'Could not check this school.');
        setCandidate(undefined);
        setChecking(false);
      });
    return () => controller.abort();
  }, [candidate, onSelect]);

  function resetResults() {
    setResults([]);
    setActive(-1);
    setOpen(true);
    setState('idle');
    setError('');
  }

  function select(emis: string) {
    setError('');
    setOpen(false);
    setChecking(true);
    setCandidate(emis);
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') setOpen(false);
    if (checking || !results.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActive(index => event.key === 'ArrowDown'
        ? (index + 1) % results.length
        : index <= 0 ? results.length - 1 : index - 1);
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (open && active >= 0) select(results[active].nat_emis);
    }
  }

  const show = open && results.length > 0;
  return <div className="space-y-3">
    <label className="block space-y-1 text-sm font-medium">School name or National EMIS number
      <Input role="combobox" aria-autocomplete="list" aria-controls={listId} aria-expanded={show}
        aria-activedescendant={show && active >= 0 ? listId + '-' + active : undefined}
        value={query} disabled={checking} onFocus={() => setOpen(true)} maxLength={100}
        onChange={event => { resetResults(); setQuery(event.target.value); }} onKeyDown={handleKey}
        placeholder="Enter at least 3 characters" />
    </label>
    <label className="block space-y-1 text-sm font-medium">Filter by province
      <select className="block w-full rounded-md border bg-background p-2" value={province} disabled={checking}
        onChange={event => { resetResults(); setProvince(event.target.value); }}>
        <option value="">All provinces</option>
        {[...dbeProvinces].sort().map(name => <option key={name}>{name}</option>)}
      </select>
    </label>
    <ul id={listId} role="listbox" aria-label="Matching schools" hidden={!show} className="max-h-60 overflow-auto rounded-md border">
      {results.map((school, index) => <li key={school.nat_emis} role="option" id={listId + '-' + index} aria-selected={index === active}>
        <Button type="button" variant={index === active ? 'secondary' : 'ghost'}
          onClick={() => select(school.nat_emis)} className="h-auto w-full flex-col items-start whitespace-normal px-3 py-2 text-left">
          <span className="font-semibold">{school.official_name}</span>
          <span className="text-xs text-muted-foreground">
            {[school.nat_emis, school.province, school.district, school.sector, school.phase].filter(Boolean).join(' · ')}
          </span>
        </Button>
      </li>)}
    </ul>
    {(checking || state === 'loading') && <p role="status" className="text-sm">Checking DBE records…</p>}
    {open && state === 'ready' && results.length === 0 && <p role="status" className="text-sm">No open schools matched. Try another name or EMIS number.</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}
