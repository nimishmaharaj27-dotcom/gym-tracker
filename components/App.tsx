"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { State } from "@/lib/types";
import Home from "./Home";
import WorkoutTab from "./WorkoutTab";
import Progress from "./Progress";
import Me from "./Me";
import { Btn, Dot, Sheet, inputCls } from "./ui";

type Ctx = {
  state: State;
  refresh: () => Promise<void>;
  act: (type: string, data?: object) => Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  toast: (msg: string) => void;
  requireLogin: () => boolean;
  viewing: number; // whose data the tabs show
  setViewing: (id: number) => void;
};
const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => useContext(AppCtx)!;

type Tab = "home" | "workout" | "progress" | "me";

export default function App() {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("home");
  const [msg, setMsg] = useState<string | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [viewing, setViewing] = useState<number>(0);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/state", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Failed to load");
      setState(j);
      setError(null);
      setViewing((v) => v || j.me || j.users[0]?.id || 0);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 30000);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => { clearInterval(t); window.removeEventListener("focus", onFocus); };
  }, [refresh]);

  const toast = useCallback((m: string) => { setMsg(m); setTimeout(() => setMsg(null), 2600); }, []);

  const act = useCallback(async (type: string, data: object = {}) => {
    const r = await fetch("/api/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, ...data }) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && type !== "login") setLoginOpen(true);
    if (!r.ok) throw new Error(j.error || "Something went wrong");
    await refresh();
    return j;
  }, [refresh]);

  if (error && !state) {
    return (
      <div className="mx-auto max-w-lg p-6 pt-20 text-center">
        <div className="text-4xl">🏋️</div>
        <h1 className="mt-3 text-xl font-bold">Can&apos;t reach the database</h1>
        <p className="mt-2 text-sm text-muted">{error}</p>
        <p className="mt-4 text-sm text-muted">Check DATABASE_URL and SESSION_SECRET in your Vercel environment variables, then redeploy.</p>
        <Btn className="mt-6" onClick={refresh}>Try again</Btn>
      </div>
    );
  }
  if (!state) return <div className="flex h-dvh items-center justify-center text-muted">Loading…</div>;

  const me = state.users.find((u) => u.id === state.me);
  const requireLogin = () => { if (state.me) return true; setLoginOpen(true); return false; };

  return (
    <AppCtx.Provider value={{ state, refresh, act, toast, requireLogin, viewing: viewing || state.users[0]?.id, setViewing }}>
      <div className="mx-auto min-h-dvh max-w-lg pb-28 pt-safe">
        <header className="flex items-center justify-between px-4 pb-1 pt-4">
          <h1 className="text-2xl font-extrabold tracking-tight">
            {{ home: "Leaderboard", workout: "Workout", progress: "Progress", me: "Me" }[tab]}
          </h1>
          {me ? (
            <button onClick={() => setTab("me")} className="flex items-center gap-2 rounded-full bg-card px-3 py-1.5 text-sm">
              <Dot color={me.color} /> {me.name}
            </button>
          ) : (
            <button onClick={() => setLoginOpen(true)} className="rounded-full bg-accent px-4 py-1.5 text-sm font-semibold">Log in</button>
          )}
        </header>
        <main className="px-4">
          {tab === "home" && <Home />}
          {tab === "workout" && <WorkoutTab />}
          {tab === "progress" && <Progress />}
          {tab === "me" && <Me onLogin={() => setLoginOpen(true)} />}
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur pb-safe">
        <div className="mx-auto grid max-w-lg grid-cols-4">
          {([["home", "🏆", "Board"], ["workout", "＋", "Workout"], ["progress", "📈", "Progress"], ["me", "👤", "Me"]] as const).map(([t, i, l]) => (
            <button key={t} onClick={() => setTab(t)} className={`flex flex-col items-center gap-0.5 py-2 text-xs ${tab === t ? "text-accent" : "text-muted"}`}>
              <span className="text-xl leading-none">{i}</span>{l}
            </button>
          ))}
        </div>
      </nav>

      {msg && <div className="fadeup fixed inset-x-4 bottom-24 z-[60] mx-auto max-w-sm rounded-xl bg-white px-4 py-3 text-center text-sm font-medium text-black shadow-xl">{msg}</div>}

      <Login open={loginOpen} onClose={() => setLoginOpen(false)} state={state} act={act} toast={toast} />
    </AppCtx.Provider>
  );
}

function Login({ open, onClose, state, act, toast }: { open: boolean; onClose: () => void; state: State; act: Ctx["act"]; toast: Ctx["toast"] }) {
  const [userId, setUserId] = useState<number | null>(null);
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  const u = state.users.find((x) => x.id === userId);
  const submit = async () => {
    setErr("");
    try {
      await act("login", { userId, pin });
      toast(u?.has_pin ? `Welcome back, ${u?.name}` : `PIN set. Welcome, ${u?.name}!`);
      setPin(""); setUserId(null); onClose();
    } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Who's this?">
      {!u ? (
        <div className="grid gap-2">
          {state.users.map((x) => (
            <button key={x.id} onClick={() => setUserId(x.id)} className="flex items-center gap-3 rounded-xl bg-card p-4 text-left text-lg font-semibold">
              <Dot color={x.color} /> {x.name}
              {!x.has_pin && <span className="ml-auto text-xs font-normal text-muted">first time</span>}
            </button>
          ))}
          <p className="mt-2 text-center text-xs text-muted">Anyone with the link can view. Only you can edit your own data.</p>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="grid gap-3">
          <p className="text-sm text-muted">{u.has_pin ? `Enter ${u.name}'s PIN` : `First time, ${u.name}. Choose a 4 to 8 digit PIN. You'll use it to log in on any device.`}</p>
          <input autoFocus inputMode="numeric" pattern="\d*" type="password" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            className={`${inputCls} text-center text-2xl tracking-[.5em]`} placeholder="••••" />
          {err && <p className="text-sm text-bad">{err}</p>}
          <Btn type="submit" disabled={pin.length < 4}>{u.has_pin ? "Log in" : "Set PIN"}</Btn>
          <Btn kind="ghost" onClick={() => { setUserId(null); setPin(""); setErr(""); }}>Back</Btn>
        </form>
      )}
    </Sheet>
  );
}
