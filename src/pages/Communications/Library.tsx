import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BookOpen, Download, Eye, Heart, Play } from 'lucide-react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { LibraryPdfPreview } from '@/components/core/LibraryPdfPreview';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useRequestLease } from '@/hooks/useRequestLease';
import api, { fetchPrivateFile, saveDownload } from '@/lib/api';

type Class = { class_code: string; name: string; can_manage: boolean };
type Resource = {
  resource_code: string; title: string; video_url: string | null; file_name: string | null;
  created_at: string; liked: number | string | boolean; likes: number | string;
};
type Library = { classes: Class[]; resources: Resource[] };
const fieldStyle = 'block w-full rounded-md border bg-background px-3 py-2';

export default function LibraryPage() {
  const { user, currentSchoolId, currentViewRole } = useAuth();
  const token = api.getToken();
  const scope = JSON.stringify([user?.id, user?.role, currentSchoolId, currentViewRole, token]);
  if (!user || !token) return null;
  return <DashboardLayout><DigitalLibrary key={scope} scope={scope} token={token} readOnly={user.school_access_level === 'view'} /></DashboardLayout>;
}

function DigitalLibrary({ scope, token, readOnly }: { scope: string; token: string; readOnly: boolean }) {
  const [classes, setClasses] = useState<Class[]>([]);
  const [selected, setSelected] = useState('');
  const [resources, setResources] = useState<Resource[]>([]);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<'pdf' | 'video'>('pdf');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<{ id: string; title: string; file: Blob } | null>(null);
  const begin = useRequestLease(scope + ':' + selected);

  const load = useCallback(async () => {
    const lease = begin('list');
    setLoading(true);
    setError('');
    let switchingToFirstClass = false;
    try {
      const query = selected ? '?class_code=' + encodeURIComponent(selected) : '';
      const { data } = await api.get<Library>('/learning/library' + query, { signal: lease.signal });
      if (lease.current() && api.getToken() === token) {
        setClasses(data.classes);
        setResources(data.resources);
        switchingToFirstClass = !selected && data.classes.length > 0;
        if (switchingToFirstClass) setSelected(data.classes[0].class_code);
      }
    } catch (failure) {
      if (lease.current() && api.getToken() === token) {
        setResources([]);
        setError(failure instanceof Error ? failure.message : 'The library could not be loaded.');
      }
    } finally {
      if (lease.current() && !switchingToFirstClass) setLoading(false);
      lease.finish();
    }
  }, [begin, selected, token]);

  useEffect(() => { void load(); }, [load]);

  function changeClass(code: string) {
    setResources([]);
    setPreview(null);
    setBusy(false);
    setLoading(true);
    setSearch('');
    setSelected(code);
  }

  async function action(work: (lease: ReturnType<typeof begin>) => Promise<void>) {
    const lease = begin('action');
    if (!lease.current() || api.getToken() !== token) return;
    setBusy(true);
    setError('');
    try {
      await work(lease);
    } catch (failure) {
      if (lease.current() && api.getToken() === token) {
        setError(failure instanceof Error ? failure.message : 'The library action could not be completed.');
      }
    } finally {
      if (lease.current()) setBusy(false);
      lease.finish();
    }
  }

  function addResource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    body.set('class_code', selected);
    void action(async lease => {
      await api.post('/learning/library', body, { signal: lease.signal });
      if (lease.current() && api.getToken() === token) {
        form.reset();
        await load();
      }
    });
  }

  function openFile(row: Resource, view: boolean) {
    void action(async lease => {
      const file = await fetchPrivateFile(`/learning/library/${encodeURIComponent(row.resource_code)}/download`, 'application/pdf', lease.signal);
      if (!lease.current() || api.getToken() !== token) return;
      if (view) setPreview({ id: row.resource_code, title: row.title, file });
      else saveDownload(file, row.file_name || 'library-resource.pdf');
    });
  }

  function changeLike(row: Resource, liked: boolean) {
    void action(async lease => {
      const { data } = await api.put<{ liked: boolean; likes: number }>(
        `/learning/library/${encodeURIComponent(row.resource_code)}/like`, { liked }, { signal: lease.signal });
      if (lease.current() && api.getToken() === token) {
        setResources(current => current.map(resource => resource.resource_code === row.resource_code ? { ...resource,...data } : resource));
      }
    });
  }

  const matching = resources.filter(row => row.title.toLowerCase().includes(search.trim().toLowerCase()));
  const permittedVideo = /^https:\/\/(?:www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}|youtu\.be\/[A-Za-z0-9_-]{11}|vimeo\.com\/[0-9]{1,16})$/;

  return <div className="space-y-6">
    <header><h1 className="text-3xl font-bold">Digital Library</h1>
      <p className="mt-1 text-muted-foreground">Read, download and like resources shared with your classes.</p>
    </header>
    {classes.length > 0 && <div className="flex flex-wrap items-end gap-4 rounded-xl border bg-card p-4">
      <div className="min-w-52 space-y-1 text-sm font-medium"><label htmlFor="digital-library-class">Class</label>
        <select id="digital-library-class" className={fieldStyle} value={selected} onChange={event => changeClass(event.target.value)}>
          {classes.map(group => <option key={group.class_code} value={group.class_code}>{group.name}</option>)}
        </select>
      </div>
      <label className="min-w-52 flex-1 space-y-1 text-sm font-medium">Search resources
        <Input type="search" placeholder="Search by title" value={search} onChange={event => setSearch(event.target.value)} />
      </label>
    </div>}

    {error && <div role="alert" className="flex items-center justify-between gap-3 rounded-md border border-destructive/40 p-3 text-destructive">
      {error}<Button variant="outline" onClick={() => void load()} disabled={busy || loading}>Reload library</Button>
    </div>}
    {loading && <p role="status" className="text-muted-foreground">Loading your library…</p>}
    {!loading && !error && !matching.length && <div className="rounded-xl border p-6 text-muted-foreground">
      {classes.length === 0 ? 'You don’t have access to any class libraries yet.'
        : search.trim() ? 'No resources match that title.' : 'No resources have been shared with this class yet.'}
    </div>}

    <ul className="space-y-3">{matching.map(row => {
      const liked = row.liked === true || Number(row.liked) === 1;
      return <li key={row.resource_code} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="rounded-md bg-primary/10 p-2 text-primary"><BookOpen aria-hidden="true" className="h-5 w-5" /></span>
          <div><h2 className="font-semibold break-words">{row.title}</h2>
            <p className="text-sm text-muted-foreground">{row.file_name ? 'PDF' : 'Video'} · {row.likes} {Number(row.likes) === 1 ? 'like' : 'likes'}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {row.file_name && <>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => openFile(row,true)} aria-label={`View ${row.title}`}><Eye className="mr-2 h-4 w-4" />View</Button>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => openFile(row,false)} aria-label={`Download ${row.title}`}><Download className="mr-2 h-4 w-4" />Download</Button>
          </>}
          {row.video_url && permittedVideo.test(row.video_url) && <Button variant="outline" size="sm" asChild>
            <a href={row.video_url} rel="noreferrer"><Play className="mr-2 h-4 w-4" />Watch video</a>
          </Button>}
          {!readOnly && <Button variant={liked ? 'secondary' : 'outline'} size="sm" aria-pressed={liked} disabled={busy}
            onClick={() => changeLike(row,!liked)} aria-label={`Like ${row.title}`}>
            <Heart className={liked ? 'mr-2 h-4 w-4 fill-current' : 'mr-2 h-4 w-4'} />{liked ? 'Liked' : 'Like'}
          </Button>}
        </div>
      </li>;
    })}</ul>

    {classes.find(group => group.class_code === selected)?.can_manage && !readOnly && <form onSubmit={addResource} className="space-y-4 rounded-xl border bg-card p-4">
      <h2 className="text-lg font-semibold">Add resource</h2>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1 text-sm font-medium">Resource title<Input required name="title" maxLength={120} /></label>
        <div className="space-y-1 text-sm font-medium"><label htmlFor="digital-library-resource-type">Resource type</label>
          <select id="digital-library-resource-type" className={fieldStyle} value={kind} onChange={event => setKind(event.target.value === 'video' ? 'video' : 'pdf')}>
            <option value="pdf">PDF document</option><option value="video">Video link</option>
          </select>
        </div>
        {kind === 'pdf' ? <label className="space-y-1 text-sm font-medium">PDF up to 5 MB
          <Input type="file" name="document" required accept="application/pdf,.pdf" />
        </label> : <label className="space-y-1 text-sm font-medium">YouTube or Vimeo link<Input type="url" name="video_url" required /></label>}
      </div>
      <Button type="submit" disabled={busy || loading}>Add to class library</Button>
    </form>}

    <Dialog open={preview !== null} onOpenChange={open => { if (!open) setPreview(null); }}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] max-w-3xl grid-rows-[auto_minmax(0,1fr)] p-4 sm:p-6">
        <DialogHeader className="min-w-0 break-words pr-8"><DialogTitle>{preview?.title}</DialogTitle><DialogDescription>Scroll to read all pages.</DialogDescription></DialogHeader>
        {preview && <LibraryPdfPreview key={preview.id} file={preview.file} />}
      </DialogContent>
    </Dialog>
  </div>;
}
