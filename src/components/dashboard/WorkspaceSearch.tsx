import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { rowsFrom } from '@/components/core/resourceRows';
import { canOpen, navigationFor } from '@/config/navigationAccess';
import { useAuth } from '@/contexts/AuthContext';
import api from '@/lib/api';
import { menuDestinations, type MenuItem } from '@/config/roleMenuConfig';

export function WorkspaceSearch({ items }: { items: MenuItem[] }) {
  const [query, setQuery] = useState('');
  const [records, setRecords] = useState<{ term: string; items: { href: string; label: string }[] }>();
  const { user } = useAuth();
  const term = query.trim().toLowerCase();
  const destinations = term ? menuDestinations(items).filter(item => item.label.toLowerCase().includes(term)).slice(0, 8) : [];
  const canSearchLearners = !!user && ['teacher','admin','master'].includes(user.role)
    && navigationFor(user)?.pages.includes('/dashboard/students/:id');

  useEffect(() => {
    if (term.length < 2 || !canSearchLearners) return;
    const request = new AbortController();
    const timer = window.setTimeout(() => {
      // Use the directory's school and teacher relationship filters, then
      // verify each profile is available in the current navigation snapshot.
      void api.request('/students', { params: { search: term, limit: 5 }, signal: request.signal })
        .then(response => {
          if (request.signal.aborted) return;
          const profiles = rowsFrom(response).flatMap(record => {
            const href = '/dashboard/students/' + record.id;
            const label = [record.first_name, record.last_name].filter(Boolean).join(' ');
            return canOpen(user, href) && label ? [{ href, label }] : [];
          });
          setRecords({ term, items: profiles });
        }).catch(() => {
          if (!request.signal.aborted) setRecords({ term, items: [] });
        });
    }, 300);
    return () => { window.clearTimeout(timer); request.abort(); };
  }, [term, canSearchLearners, user]);

  const profiles = canSearchLearners && records?.term === term ? records.items : [];
  const matches = [...destinations, ...profiles];
  return <div role="search" className="relative order-last mb-2 w-full md:order-none md:mb-0 md:max-w-md md:flex-1"
    onKeyDown={event => { if (event.key === 'Escape') setQuery(''); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setQuery(''); }}>
    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
    <Input type="search" aria-label="Search workspace" placeholder={canSearchLearners ? 'Search pages or learners' : 'Search workspace pages'}
      value={query} onChange={event => setQuery(event.target.value)} className="border-0 bg-muted/50 pl-10 focus-visible:ring-1" />
    {term && <div className="absolute top-full z-40 mt-1 max-h-[55dvh] overflow-y-auto w-full rounded-md border bg-popover p-1 text-popover-foreground shadow">
      {matches.length ? <ul aria-label="Workspace search results">{matches.map(item =>
        <li key={item.href}><Link to={item.href!} onClick={() => setQuery('')}
          className="block rounded px-3 py-2 text-sm hover:bg-accent focus-visible:bg-accent">{item.label}</Link></li>)}
      </ul> : <p role="status" className="px-3 py-2 text-sm text-muted-foreground">
        {canSearchLearners && term.length >= 2 && records?.term !== term ? 'Searching…' : 'No matching results'}
      </p>}
    </div>}
  </div>;
}
