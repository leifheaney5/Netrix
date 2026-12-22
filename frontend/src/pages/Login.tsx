import { Activity, ArrowRight, KeyRound, Lock, Network, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";

import { DemoBanner } from "@/app/Layout";
import { Logo } from "@/components/Logo";
import { Button, Field, Input, Notice } from "@/components/ui/primitives";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";

export function LoginPage() {
  const { enterDemo, login, meta } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username, password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function openDemo() {
    setBusy(true);
    setError(null);
    try {
      await enterDemo();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not open the demo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-full flex-col">
      {meta?.demo_mode && <DemoBanner />}
      <div className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-6 py-10 sm:px-10 lg:grid-cols-[1.2fr_1fr] lg:gap-20">
        <section className="min-w-0 lg:border-r lg:border-line lg:pr-16 lg:py-12" aria-label="About Netrix">
          <Logo size={50} />
          <div className="mt-10 max-w-xl border-l-2 border-accent pl-6 sm:pl-8">
            <p className="text-4xl font-semibold leading-[1.12] tracking-[-0.045em] text-ink sm:text-[52px]">Know what your network is doing.</p>
            <p className="mt-5 max-w-md text-sm leading-7 text-muted sm:text-base">Inspect the devices, connections and configuration observations behind your network's activity.</p>
          </div>
          <ul className="mt-9 hidden max-w-lg divide-y divide-line border-y border-line sm:block">
            <li className="flex items-start gap-4 py-4">
              <Activity className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
              <div><p className="text-sm font-semibold">Live telemetry</p><p className="mt-1 text-xs leading-relaxed text-muted">Throughput, latency and packet loss from reporting sources.</p></div>
            </li>
            <li className="flex items-start gap-4 py-4">
              <Network className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
              <div><p className="text-sm font-semibold">Device inventory</p><p className="mt-1 text-xs leading-relaxed text-muted">Identify observed devices and trace where they were seen.</p></div>
            </li>
            <li className="flex items-start gap-4 py-4">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
              <div><p className="text-sm font-semibold">Security findings</p><p className="mt-1 text-xs leading-relaxed text-muted">Review configuration evidence and track verification outcomes.</p></div>
            </li>
          </ul>
        </section>
        <section className="min-w-0 lg:max-w-md">
          <div className="border-t-2 border-accent bg-surface px-6 py-8 ring-1 ring-line sm:px-8 sm:py-10">
            <h1 className="text-[28px] font-semibold tracking-tight text-ink">{meta?.public_demo_mode ? "Explore Netrix" : "Sign in"}</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              {meta?.public_demo_mode
                ? "Explore a synthetic network with read-only guest access. Devices, metrics and findings are generated for this demo."
                : "Network data is private. Sign in to view devices, traffic and findings."}
            </p>
            {!meta?.public_demo_mode && meta?.setup_required && (
              <div className="mt-5">
                <Notice tone="warn" title="No administrator account exists" icon={<KeyRound className="h-4 w-4" />}>
                  {meta.setup_hint}
                </Notice>
              </div>
            )}
            {meta?.public_demo_mode ? (
              <div className="mt-8 space-y-4">
                {error && <Notice tone="warn">{error}</Notice>}
                <Button type="button" variant="primary" className="h-11 w-full justify-between" loading={busy} onClick={() => void openDemo()}>
                  Explore public demo <ArrowRight className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            ) : (
              <form onSubmit={submit} className="mt-7 space-y-5" noValidate>
                <Field label="Username" htmlFor="username">
                  <Input id="username" name="username" autoComplete="username" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} required />
                </Field>
                <Field label="Password" htmlFor="password" error={error}>
                  <Input id="password" name="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </Field>
                <Button type="submit" variant="primary" className="h-11 w-full" loading={busy} disabled={!username || !password}>
                  <Lock className="h-4 w-4" aria-hidden /> Sign in
                </Button>
              </form>
            )}
          </div>
          <p className="mt-5 flex flex-wrap justify-between gap-2 border-b border-line pb-4 font-mono text-[11px] text-faint">
            <span>NETRIX {meta?.version ? `v${meta.version}` : ""}</span>
            <span className="uppercase">{meta?.public_demo_mode ? "Synthetic data" : "There are no default credentials."}</span>
          </p>
        </section>
      </div>
    </div>
  );
}
