import { useEffect } from "react";
import { AcademixyIcon } from "@/components/brand/AcademixyBrand";
import api from "@/lib/api";

export default function CentralAuthCallback() {
  useEffect(() => {
    const values = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const token = values.get("token");
    const refresh = values.get("refresh_token");
    history.replaceState(null, "", window.location.pathname);
    if (!token || !refresh) {
      window.location.replace("/login?sso=invalid_response");
      return;
    }
    api.setToken(token);
    localStorage.setItem("refresh_token", refresh);
    window.location.replace("/dashboard");
  }, []);

  return <main className="grid min-h-screen place-items-center bg-slate-950 text-white" aria-live="polite">
    <div className="space-y-5 text-center">
      <AcademixyIcon className="mx-auto h-16 w-16" decorative />
      <p className="text-sm text-slate-300">Completing secure IEOSUIA sign-in…</p>
    </div>
  </main>;
}
