"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import type { State } from "@/lib/types";
import Home from "./Home";
import WorkoutTab from "./WorkoutTab";
import Progress from "./Progress";
import Me from "./Me";
import { Dot, Sheet, inputCls } from "./ui";
import { Magnetic, Swap, useConfirm, ConfirmButton } from "./motion";

type Ctx = {
  state: State;
  refresh: () => Promise<void>;
  /** (10) Doherty: pass `optimistic` to update the screen immediately; it rolls back if the server says no. */
  act: (type: string, data?: object, optimistic?: (s: State) => State) => Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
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

  const stateRef = useRef<State | null>(null);
  stateRef.current = state;
  const pending = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/state", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Failed to load");
      if (pending.current > 0) return; // don't clobber optimistic changes still in flight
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

  const act = useCallback(async (type: string, data: object = {}, optimistic?: (s: State) => State) => {
    const before = stateRef.current;
    if (optimistic && before) setState(optimistic(before));
    pending.current++;
    try {
      const r = await fetch("/api/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, ...data }) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401 && type !== "login") setLoginOpen(true);
      if (!r.ok) throw new Error(j.error || "Something went wrong");
      return j;
    } catch (e) {
      if (optimistic && before) setState(before);
      throw e;
    } finally {
      pending.current--;
      if (pending.current === 0) refresh(); // background sync, never blocks the UI
    }
  }, [refresh]);

  if (error && !state) {
    return (
      <div className="mx-auto max-w-lg p-6 pt-20 text-center">
        <div className="text-4xl">🏋️</div>
        <h1 className="mt-3 text-xl font-bold">Can&apos;t reach the database</h1>
        <p className="mt-2 text-sm text-muted">{error}</p>
        <p className="mt-4 text-sm text-muted">Check DATABASE_URL and SESSION_SECRET in your Vercel environment variables, then redeploy.</p>
        <button className="mt-6 min-h-[48px] rounded-xl bg-accent px-6 font-semibold" onClick={refresh}>Try again</button>
      </div>
    );
  }
  if (!state) return <Skeleton />;

  const me = state.users.find((u) => u.id === state.me);
  const requireLogin = () => { if (state.me) return true; setLoginOpen(true); return false; };

  return (
    <MotionConfig reducedMotion="user">
    <AppCtx.Provider value={{ state, refresh, act, toast, requireLogin, viewing: viewing || state.users[0]?.id, setViewing }}>
      <div id="stage"><div className="mx-auto min-h-dvh max-w-lg pb-28 pt-safe">
        <header className="flex items-center justify-between px-4 pb-1 pt-4">
          <motion.h1 layoutId="title" className="text-2xl font-extrabold tracking-tight">
            {{ home: "Leaderboard", workout: "Workout", progress: "Progress", me: "Me" }[tab]}
          </motion.h1>
          {me ? (
            <button onClick={() => setTab("me")} className="flex min-h-[44px] items-center gap-2 rounded-full bg-card px-4 text-sm">
              <Dot color={me.color} /> {me.name}
            </button>
          ) : (
            <Magnetic><button onClick={() => setLoginOpen(true)} className="min-h-[44px] rounded-full bg-accent px-5 text-sm font-semibold">Log in</button></Magnetic>
          )}
        </header>
        <main className="px-4">
          {tab === "home" && <Home />}
          {tab === "workout" && <WorkoutTab />}
          {tab === "progress" && <Progress />}
          {tab === "me" && <Me onLogin={() => setLoginOpen(true)} />}
        </main>
      </div></div>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur pb-safe">
        <div className="mx-auto grid max-w-lg grid-cols-4">
          {([["home", "🏆", "Board"], ["workout", "＋", "Workout"], ["progress", "📈", "Progress"], ["me", "👤", "Me"]] as const).map(([t, i, l]) => (
            <button key={t} onClick={() => setTab(t)} className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-xs ${tab === t ? "text-accent" : "text-muted"}`}>
              <span className="text-xl leading-none">{i}</span>{l}
            </button>
          ))}
        </div>
      </nav>

      {msg && <motion.div initial={{ y: 16, opacity: 0, filter: "blur(4px)" }} animate={{ y: 0, opacity: 1, filter: "blur(0px)" }} className="fixed inset-x-4 bottom-24 z-[60] mx-auto max-w-sm rounded-xl bg-white px-4 py-3 text-center text-sm font-medium text-black shadow-xl">{msg}</motion.div>}

      <Login open={loginOpen} onClose={() => setLoginOpen(false)} state={state} act={act} toast={toast} />
    </AppCtx.Provider>
    </MotionConfig>
  );
}

function Login({ open, onClose, state, act, toast }: { open: boolean; onClose: () => void; state: State; act: Ctx["act"]; toast: Ctx["toast"] }) {
  const [userId, setUserId] = useState<number | null>(null);
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  const u = state.users.find((x) => x.id === userId);
  const c = useConfirm(900);
  const submit = async () => {
    setErr("");
    try {
      await c.run(() => act("login", { userId, pin }));
      setTimeout(() => { toast(u?.has_pin ? `Welcome back, ${u?.name}` : `PIN set. Welcome, ${u?.name}!`); setPin(""); setUserId(null); onClose(); }, 650);
    } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Who's this?">
      {!u ? (
        <div className="grid gap-2">
          {state.users.map((x) => (
            <button key={x.id} onClick={() => setUserId(x.id)} className="flex min-h-[64px] items-center gap-3 rounded-2xl bg-card p-4 text-left text-lg font-semibold active:scale-[.98]">
              <Dot color={x.color} /> {x.name}
              {!x.has_pin && <span className="ml-auto text-xs font-normal text-muted">first time</span>}
            </button>
          ))}
          <p className="mt-2 text-center text-xs text-muted">Anyone with the link can view. Only you can edit your own data.</p>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="grid gap-3">
          <p className="text-sm text-muted">{u.has_pin ? `Enter ${u.name}'s PIN` : `First time, ${u.name}. Choose a 4 to 8 digit PIN. You'll use it to log in on any device.`}</p>
          <input autoFocus inputMode="numeric" enterKeyHint="go" pattern="\d*" type="password" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            className={`${inputCls} text-center text-2xl tracking-[.5em]`} placeholder="••••" />
          {err && <motion.p initial={{ x: -6 }} animate={{ x: [6, -4, 3, 0] }} className="text-sm text-bad">{err}</motion.p>}
          <ConfirmButton state={c.state} disabled={pin.length < 4} idle={u.has_pin ? "Log in" : "Set PIN"} done={u.has_pin ? "Unlocked" : "PIN set"} onClick={submit} />
          <button type="button" className="min-h-[48px] rounded-xl bg-card2 font-semibold" onClick={() => { setUserId(null); setPin(""); setErr(""); }}>Back</button>
        </form>
      )}
    </Sheet>
  );
}

/** (B5) Skeleton that hands off into the real content: each block shares a layoutId with what replaces it. */
function Skeleton() {
  const shimmer = "relative overflow-hidden before:absolute before:inset-0 before:-translate-x-full before:animate-[shimmer_1.2s_infinite] before:bg-gradient-to-r before:from-transparent before:via-white/5 before:to-transparent";
  return (
    <div id="stage"><div className="mx-auto min-h-dvh max-w-lg px-4 pt-safe">
      <div className="flex items-center justify-between pb-1 pt-4">
        <motion.h1 layoutId="title" className="text-2xl font-extrabold tracking-tight">Leaderboard</motion.h1>
        <div className="h-11 w-24 rounded-full bg-card" />
      </div>
      <motion.div layoutId="hero" className={`mt-3 h-[76px] rounded-2xl bg-card ${shimmer}`} />
      <motion.div layoutId="period" className="mt-4 h-12 rounded-xl bg-card2" />
      <motion.div layoutId="board" className={`mt-3 rounded-2xl bg-card p-4 ${shimmer}`}>
        {[0, 1, 2, 3, 4].map((i) => <div key={i} className="my-3 flex justify-between"><div className="h-3.5 w-24 rounded bg-card2" /><div className="h-3.5 w-20 rounded bg-card2" /></div>)}
      </motion.div>
      <motion.div layoutId="heat" className={`mt-6 h-[150px] rounded-2xl bg-card ${shimmer}`} />
    </div></div>
  );
}
