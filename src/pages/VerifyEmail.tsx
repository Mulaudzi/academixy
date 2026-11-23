import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { AcademixyIcon } from '@/components/brand/AcademixyBrand';

type State = { kind: 'loading' | 'success' | 'error'; message: string };

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const started = useRef(false);
  const [state, setState] = useState<State>({ kind: 'loading', message: 'Verifying your email address…' });

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token) {
      setState({ kind: 'error', message: 'This verification link is incomplete.' });
      return;
    }
    const controller = new AbortController();
    api.post('/auth/verify-email', { token }, { signal: controller.signal })
      .then(response => setState({ kind: 'success', message: response.message }))
      .catch(error => {
        if (!controller.signal.aborted) setState({ kind: 'error', message: error instanceof Error ? error.message : 'Email verification failed.' });
      });
    return () => controller.abort();
  }, [token]);

  return (
    <main className="min-h-screen bg-muted/30 flex items-center justify-center p-6">
      <section className="w-full max-w-md rounded-2xl border bg-background p-8 text-center shadow-lg">
        <AcademixyIcon className="mx-auto mb-6 h-16 w-16" decorative />
        {state.kind === 'loading' && <Loader2 className="mx-auto mb-4 h-10 w-10 animate-spin text-primary" />}
        {state.kind === 'success' && <CheckCircle2 className="mx-auto mb-4 h-10 w-10 text-success" />}
        {state.kind === 'error' && <XCircle className="mx-auto mb-4 h-10 w-10 text-destructive" />}
        <h1 className="mb-3 font-display text-2xl font-bold">{state.kind === 'success' ? 'Email verified' : state.kind === 'error' ? 'Verification failed' : 'Verifying email'}</h1>
        <p className="mb-7 text-muted-foreground">{state.message}</p>
        <Button asChild className="w-full"><Link to="/login">Go to login</Link></Button>
      </section>
    </main>
  );
}
