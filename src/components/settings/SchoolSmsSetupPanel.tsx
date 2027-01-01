import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useRequestLease } from '@/hooks/useRequestLease';
import api from '@/lib/api';

type SetupStatus = {
  school_id: number;
  status: 'awaiting_school_billing';
  actions: Record<'connect' | 'purchase_sms_credits' | 'send_sms' | 'send_email', false>;
};

export function SchoolSmsSetupPanel({ schoolId }: { schoolId: number }) {
  const [state, setState] = useState<'loading' | 'pending' | 'unavailable'>('loading');
  const [revision, setRevision] = useState(0);
  const begin = useRequestLease(String(schoolId));

  useEffect(() => {
    const lease = begin();
    const token = api.getToken();
    if (!lease.current()) return;
    void api.get<SetupStatus>(`/integrations/sms/status?school_id=${schoolId}`, {
      signal: lease.signal,
    }).then(({ data }) => {
      if (!lease.current() || api.getToken() !== token) return;
      const actions = data?.actions;
      const matches = data?.school_id === schoolId && data.status === 'awaiting_school_billing'
        && actions?.connect === false && actions.purchase_sms_credits === false
        && actions.send_sms === false && actions.send_email === false;
      setState(matches ? 'pending' : 'unavailable');
    }).catch(() => {
      if (lease.current() && api.getToken() === token) setState('unavailable');
    }).finally(lease.finish);
    return lease.cancel;
  }, [begin, revision, schoolId]);

  return <Card>
    <CardHeader>
      <CardTitle>School SMS credits</CardTitle>
      <CardDescription>Set up a school-owned wallet through IEOSUIA SMS Portal when school billing is available.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-3">
      {state === 'loading' && <p role="status">Checking setup for this school…</p>}
      {state === 'pending' && <>
        <p role="status">School credit purchases are unavailable. SMS Portal must support school billing and record payer consent before a school can connect.</p>
        <p className="text-sm text-muted-foreground">Email delivery requires separate configuration.</p>
      </>}
      {state === 'unavailable' && <>
        <p role="alert">School SMS setup status could not be verified.</p>
        <Button variant="outline" onClick={() => { setState('loading'); setRevision(value => value + 1); }}>Retry</Button>
      </>}
    </CardContent>
  </Card>;
}
