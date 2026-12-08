import { useState } from 'react';
import { AcademixyLogo } from '@/components/brand/AcademixyBrand';
import { Button } from '@/components/ui/button';

export default function JoinSchool() {
  const [invitation] = useState(() => window.location.hash.slice(1));
  const valid = /^[a-f0-9]{64}$/.test(invitation);
  return (
    <main className="grid min-h-screen place-items-center bg-background px-5">
      <section className="w-full max-w-md space-y-5 rounded-xl border bg-card p-7 text-center">
        <AcademixyLogo className="mx-auto h-16 w-auto" />
        <h1 className="text-2xl font-bold">Join your school</h1>
        {valid ? <>
          <p className="text-sm text-muted-foreground">Sign in with the IEOSUIA email address that received this invitation.</p>
          <form className="space-y-3" method="post" action="/api/auth/ieosuia/school-invitation">
            <input type="hidden" name="invitation" value={invitation} />
            <Button type="submit" className="w-full">Sign in and join</Button>
            <Button type="submit" variant="outline" name="signup" value="1" className="w-full">Create an IEOSUIA account</Button>
          </form>
          <p className="text-xs text-muted-foreground">If you create an account, verify your email first. Then reopen the original school invitation and choose Sign in and join.</p>
        </> : <p role="alert">This invitation link is incomplete. Reopen the link in your invitation email or ask your school for a new one.</p>}
      </section>
    </main>
  );
}
