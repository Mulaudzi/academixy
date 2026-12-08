import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AcademixyLogo } from "@/components/brand/AcademixyBrand";
import { Button } from "@/components/ui/button";

const centralSignIn = "/api/auth/ieosuia/start";

export default function Login() {
  const [search] = useSearchParams();
  const failed = search.has("sso");
  const signedOut = search.get("signed_out") === "1";
  const invitationFailure = search.get("reason")?.startsWith("invitation_");

  useEffect(() => {
    if (!failed && !signedOut) window.location.replace(centralSignIn);
  }, [failed, signedOut]);

  return (
    <main className="grid min-h-screen place-items-center bg-background px-5">
      <section className="w-full max-w-sm space-y-5 rounded-xl border bg-card p-7 text-center">
        <AcademixyLogo className="mx-auto h-16 w-auto" />
        <h1 className="font-display text-2xl font-bold">{signedOut ? "You’re signed out" : failed ? "Sign-in didn’t complete" : "Sign in to Academixy"}</h1>
        <p className="text-sm text-muted-foreground">
          {signedOut ? "Sign in with IEOSUIA when you’re ready to return." : invitationFailure
            ? "The invitation could not be accepted. Reopen the school email and sign in with the address it was sent to. If the link has expired or your school access needs review, ask your school administrator."
            : failed ? "Try again with the IEOSUIA account linked to your school." : "Opening IEOSUIA sign-in…"}
        </p>
        <Button asChild className="w-full"><a href={centralSignIn}>{failed ? "Try again with IEOSUIA" : "Continue with IEOSUIA"}</a></Button>
        <Link to="/" className="inline-block text-sm text-muted-foreground underline">Back to Academixy</Link>
      </section>
    </main>
  );
}
