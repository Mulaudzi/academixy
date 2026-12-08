import { useEffect, useRef, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import api from "@/lib/api";

const endpoint = "/v1/onboarding/import";
const fields = {
  external_id: "Learner source ID", first_name: "First name", last_name: "Surname",
  middle_name: "Middle name", grade: "Grade", class_name: "Class name", class_external_id: "Class source ID",
  date_of_birth: "Date of birth", gender: "Gender", home_language: "Home language", status: "Learner status",
  lurits_number: "LURITS number", cemis_number: "CEMIS number", sa_id: "South African ID",
  guardian_id: "Guardian source ID", guardian_first_name: "Guardian first name", guardian_last_name: "Guardian surname",
  guardian_phone: "Guardian phone", guardian_email: "Guardian email", guardian_address: "Guardian address",
  relationship: "Relationship", primary_contact: "Primary contact",
} as const;

type Agreement = { version: string; sha256: string; text: string; accepted: boolean };
type Mapping = Record<string, number>;
type Headers = { mapping_required: true; headers: string[]; suggested: Mapping };
type Preview = {
  ticket: string | null;
  counts: Record<string, number>;
  errors: { section: string; row: number; reason: string }[];
};
type Receipt = { committed: boolean; counts: Record<string, number> };

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = api.getToken();
  if (!token) throw new Error("Sign in to continue.");
  const headers = new Headers(options.headers);
  headers.set("Authorization", "Bearer " + token);
  if (!headers.has("Content-Type") && options.body) headers.set("Content-Type", "application/json");
  const response = await fetch(api.getBaseUrl() + endpoint + path, { ...options, headers, cache: "no-store" });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || "Roster request failed.");
  return result.data as T;
}

function ImportForm() {
  const active = useRef<AbortController>();
  const fileInput = useRef<HTMLInputElement>(null);
  const [agreement, setAgreement] = useState<Agreement>();
  const [authorized, setAuthorized] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [basis, setBasis] = useState("");
  const [file, setFile] = useState<File>();
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [headers, setHeaders] = useState<Headers>();
  const [mapping, setMapping] = useState<Mapping>({});
  const [preview, setPreview] = useState<Preview>();
  const [receipt, setReceipt] = useState<Receipt>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const operation = new AbortController();
    active.current = operation;
    request<Agreement>("/agreement", { signal: operation.signal })
      .then(value => { if (!operation.signal.aborted) setAgreement(value); })
      .catch(problem => { if (!operation.signal.aborted) setError(problem.message); });
    return () => active.current?.abort();
  }, []);

  async function run(operation: (signal: AbortSignal) => Promise<void>) {
    if (busy) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    try { await operation(controller.signal); }
    catch (problem) {
      if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : "Roster request failed.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function chooseFile(next?: File) {
    setFile(next);
    setHeaders(undefined);
    setMapping({});
    setPreview(undefined);
    setReceipt(undefined);
    setError("");
  }

  async function acceptAgreement(signal: AbortSignal) {
    if (!agreement) return;
    const result = await request<{ accepted: boolean }>("/agreement", {
      method: "POST", signal,
      body: JSON.stringify({ version: agreement.version, sha256: agreement.sha256, lawful_basis: basis, authorized, accepted }),
    });
    if (!signal.aborted) setAgreement({ ...agreement, accepted: result.accepted });
  }

  async function review(signal: AbortSignal) {
    if (!file) return;
    const format = file.name.split(".").at(-1)?.toLowerCase() || "";
    if (!["csv", "xlsx", "xml", "mdb", "zip"].includes(format) || file.size < 1 || file.size > 12 * 1024 * 1024) {
      throw new Error("Choose a CSV, XLSX, XML, MDB or ZIP file up to 12 MB.");
    }
    setPreview(undefined);
    setReceipt(undefined);
    const result = await request<Headers | Preview>("?" + new URLSearchParams({ format, year }), {
      method: "POST", signal, body: file,
      headers: { "Content-Type": "application/octet-stream", "X-Roster-Mapping": JSON.stringify(mapping) },
    });
    if (signal.aborted) return;
    if ("mapping_required" in result) {
      setHeaders(result);
      setMapping(result.suggested);
      return;
    }
    setHeaders(undefined);
    setMapping({});
    setPreview(result);
    setFile(undefined);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function commit(signal: AbortSignal) {
    if (!preview?.ticket) return;
    const result = await request<Receipt>("/commit", {
      method: "POST", signal, body: JSON.stringify({ ticket: preview.ticket }),
    });
    if (!signal.aborted) {
      setReceipt(result);
      setPreview(undefined);
    }
  }

  const summary = receipt?.counts ?? preview?.counts;

  return <div className="mx-auto max-w-4xl space-y-6">
    <div>
      <h1 className="text-3xl font-bold">Import school roster</h1>
      <p className="text-muted-foreground">Bring learners, guardians and classes from your current school system.</p>
    </div>
    {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-destructive">{error}</p>}
    {!agreement && !error && <p role="status">Checking school import access…</p>}

    {agreement && !agreement.accepted && <section className="space-y-4 rounded-xl border bg-card p-5">
      <h2 className="text-xl font-semibold">Operator data processing agreement</h2>
      <div tabIndex={0} aria-label="Data processing agreement" className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg border p-4 text-sm">{agreement.text}</div>
      <label className="block space-y-1">Lawful basis for sharing learner records
        <select className="block w-full rounded-md border bg-background p-2" value={basis} onChange={event => setBasis(event.target.value)} disabled={busy}>
          <option value="">Select basis</option>
          <option value="competent_person_consent">Prior consent from a competent person</option>
          <option value="legal_authority">A documented right or obligation in law</option>
        </select>
      </label>
      <label className="flex items-start gap-2"><input type="checkbox" checked={authorized} onChange={event => setAuthorized(event.target.checked)} disabled={busy} />I am authorized to accept this agreement for the school, and the school has documented this lawful basis.</label>
      <label className="flex items-start gap-2"><input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} disabled={busy} />I accept the operator data processing agreement for this school.</label>
      <Button disabled={busy || !basis || !authorized || !accepted} onClick={() => void run(acceptAgreement)}>Accept agreement</Button>
    </section>}

    {agreement?.accepted && !preview && <section className="space-y-4 rounded-xl border bg-card p-5">
      <h2 className="text-xl font-semibold">Upload roster</h2>
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <label className="space-y-1">Academic year<Input type="number" inputMode="numeric" value={year} onChange={event => setYear(event.target.value)} disabled={busy} /></label>
        <label className="space-y-1">Roster file<Input ref={fileInput} type="file" accept=".csv,.xlsx,.xml,.mdb,.zip"
          onChange={event => chooseFile(event.target.files?.[0])} disabled={busy} /></label>
      </div>
      <p className="text-sm text-muted-foreground">CSV, XLSX, XML, MDB or a ZIP containing one roster file. Maximum 12 MB.</p>

      {headers && <fieldset className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2" disabled={busy}>
        <legend className="px-1 font-semibold">Match spreadsheet columns</legend>
        <p className="text-sm text-muted-foreground sm:col-span-2">Map a learner identifier, first name, surname and grade. Leave unused columns unassigned.</p>
        {Object.entries(fields).map(([key, label]) => <label className="space-y-1" key={key}>{label}
          <select className="block w-full rounded-md border bg-background p-2" value={mapping[key] ?? ""} onChange={event => {
            const choice = event.target.value;
            setMapping(current => {
              const next = { ...current };
              if (choice === "") delete next[key];
              else next[key] = Number(choice);
              return next;
            });
          }}>
            <option value="">Unassigned</option>
            {headers.headers.map((column, index) => <option key={index} value={index}>{index + 1}. {column || "Unnamed column"}</option>)}
          </select>
        </label>)}
      </fieldset>}
      <Button disabled={busy || !file} onClick={() => void run(review)}>{busy ? "Reading roster…" : headers ? "Preview with this mapping" : "Preview roster"}</Button>
    </section>}

    {summary && <section className="space-y-4 rounded-xl border bg-card p-5">
      <h2 className="text-xl font-semibold">{receipt ? "Roster imported" : "Review roster changes"}</h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Object.entries(summary).map(([label, count]) => <div className="rounded-lg border p-3" key={label}><dt className="capitalize text-muted-foreground">{label}</dt><dd className="text-xl font-semibold tabular-nums">{count}</dd></div>)}
      </dl>
      {preview?.errors.length ? <ul aria-label="Rows needing attention" className="max-h-64 list-disc space-y-1 overflow-auto pl-5 text-sm">
        {preview.errors.map((item, index) => <li key={index}>{item.section}, row {item.row}. {item.reason}</li>)}
      </ul> : null}
      {preview && <div className="flex flex-wrap gap-3">
        <Button disabled={busy || !preview.ticket} onClick={() => void run(commit)}>{busy ? "Saving roster…" : "Import reviewed records"}</Button>
        <Button variant="outline" disabled={busy} onClick={() => setPreview(undefined)}>Back to upload</Button>
      </div>}
    </section>}
  </div>;
}

export default function RosterOnboarding() {
  const { user, currentSchoolId } = useAuth();
  return <DashboardLayout><ImportForm key={String(user?.id ?? "") + ":" + currentSchoolId} /></DashboardLayout>;
}
