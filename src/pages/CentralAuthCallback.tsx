import { useEffect } from "react";
import { AcademixyIcon } from "@/components/brand/AcademixyBrand";

export default function CentralAuthCallback() {
  useEffect(() => {
    history.replaceState(null, "", window.location.pathname);
    window.location.replace("/login?sso=invalid_response");
  }, []);

  return <main className="grid min-h-screen place-items-center bg-slate-950 text-white" aria-live="polite">
    <div className="space-y-5 text-center">
      <AcademixyIcon className="mx-auto h-16 w-16" decorative />
      <p className="text-sm text-slate-300">Opening a fresh sign-in…</p>
    </div>
  </main>;
}
