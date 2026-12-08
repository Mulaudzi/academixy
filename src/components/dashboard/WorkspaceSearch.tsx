import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { menuDestinations, type MenuItem } from '@/config/roleMenuConfig';

export function WorkspaceSearch({ items }: { items: MenuItem[] }) {
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const matches = term ? menuDestinations(items).filter(item => item.label.toLowerCase().includes(term)).slice(0, 8) : [];

  return <div role="search" className="relative hidden max-w-md flex-1 md:block"
    onKeyDown={event => { if (event.key === 'Escape') setQuery(''); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setQuery(''); }}>
    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
    <Input type="search" aria-label="Search workspace pages" placeholder="Search workspace pages"
      value={query} onChange={event => setQuery(event.target.value)} className="border-0 bg-muted/50 pl-10 focus-visible:ring-1" />
    {term && <div className="absolute top-full z-40 mt-1 w-full rounded-md border bg-popover p-1 text-popover-foreground shadow">
      {matches.length ? <ul aria-label="Workspace search results">{matches.map(item =>
        <li key={item.href}><Link to={item.href!} onClick={() => setQuery('')}
          className="block rounded px-3 py-2 text-sm hover:bg-accent focus-visible:bg-accent">{item.label}</Link></li>)}
      </ul> : <p role="status" className="px-3 py-2 text-sm text-muted-foreground">No matching pages</p>}
    </div>}
  </div>;
}
