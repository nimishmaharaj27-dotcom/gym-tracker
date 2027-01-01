"use client";
import { ReactNode, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "./App";
import { Card, Field, H, inputCls } from "./ui";
import { ConfirmButton, GlideSeg, HoldButton, Magnetic, ProgressButton, Reveal, Switch, useConfirm } from "./motion";
import { fmtDay, today } from "@/lib/stats";

const CARDIO = ["Run", "Walk", "Bike", "Rowing", "Elliptical", "Stairs", "Swim", "Other"];
const COLORS = ["#3ba7ff", "#ff7a45", "#3ddc84", "#b18cff", "#ffc53d", "#ff5d9e", "#46d4d4"];

/** (9) Fewer choices on screen: settings live in sections that open one at a time. */
function Section({ id, open, setOpen, title, sub, children }: { id: string; open: string | null; setOpen: (v: string | null) => void; title: string; sub: string; children: ReactNode }) {
  const isOpen = open === id;
  return (
    <motion.div layout="position" className="mb-2 overflow-hidden rounded-2xl bg-card">
      <button onClick={() => setOpen(isOpen ? null : id)} className="flex min-h-[64px] w-full items-center justify-between px-4 text-left">
        <span><span className="block font-semibold">{title}</span><span className="block text-xs text-muted">{sub}</span></span>
        <motion.span animate={{ rotate: isOpen ? 90 : 0 }} transition={{ duration: 0.18 }} className="text-xl text-muted">›</motion.span>
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} transition={{ type: "spring", stiffness: 420, damping: 40 }}>
            <Reveal><div className="grid gap-3 px-4 pb-4 text-sm">{children}</div></Reveal>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export default function Me({ onLogin }: { onLogin: () => void }) {
  const { state, act, toast } = useApp();
  const me = state.users.find((u) => u.id === state.me);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const [section, setSection] = useState<string | null>(null);

  const [name, setName] = useState(me?.name ?? "");
  useEffect(() => setName(me?.name ?? ""), [me?.name]);
  const [bw, setBw] = useState("");
  const [cardio, setCardio] = useState({ kind: "Run", minutes: "", km: "", calories: "" });
  const [pin, setPin] = useState({ old: "", pin: "" });
  const [person, setPerson] = useState("");
  const [imp, setImp] = useState<{ phase: "idle" | "working" | "done"; p: number; msg: string }>({ phase: "idle", p: 0, msg: "" });
  const bwC = useConfirm(), cardioC = useConfirm(), pinC = useConfirm(), personC = useConfirm();

  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); toast("Copied"); } catch { toast("Couldn't copy, select it manually"); } };
  const fail = (e: unknown) => toast((e as Error).message);

  if (!me) return (
    <div className="mt-6 text-center">
      <p className="text-muted">You&apos;re viewing as a guest. Log in to log workouts, set goals and set up auto check-in.</p>
      <Magnetic className="mt-4 inline-block"><button className="min-h-[52px] rounded-2xl bg-accent px-8 font-semibold" onClick={onLogin}>Log in</button></Magnetic>
      <InstallTip />
    </div>
  );

  const myBw = state.bodyweight.filter((b) => b.user_id === me.id).slice().reverse();
  const myCardio = state.cardio.filter((c) => c.user_id === me.id).slice().reverse();
  const url = `${origin}/api/checkin`;
  const setUser = (patch: object) => (s: typeof state) => ({ ...s, users: s.users.map((u) => (u.id === me.id ? { ...u, ...patch } : u)) });

  const importFile = async (f: File) => {
    // (B6) the button becomes the progress bar, fills, then becomes the next action
    setImp({ phase: "working", p: 0.08, msg: "" });
    let p = 0.08;
    const tick = setInterval(() => { p = Math.min(0.9, p + (0.9 - p) * 0.18); setImp((x) => ({ ...x, p })); }, 120);
    try {
      const text = await f.text();
      setImp((x) => ({ ...x, p: Math.max(x.p, 0.3) }));
      const r = await act("importStrong", { csv: text });
      clearInterval(tick);
      setImp({ phase: "working", p: 1, msg: "" });
      setTimeout(() => setImp({ phase: "done", p: 1, msg: `Imported ${r.added} workout${r.added === 1 ? "" : "s"}${r.skipped ? ` · ${r.skipped} skipped` : ""}` }), 380);
    } catch (e) {
      clearInterval(tick);
      setImp({ phase: "idle", p: 0, msg: "" });
      fail(e);
    }
  };

  return (
    <div>
      {/* Frequent things first */}
      <H>Bodyweight</H>
      <Card>
        <div className="flex gap-2">
          <input inputMode="decimal" placeholder="kg" className={inputCls} value={bw} onChange={(e) => setBw(e.target.value)} />
          <ConfirmButton className="shrink-0" state={bwC.state} disabled={!bw} idle="Log today" done="Logged" onClick={() => bwC.run(async () => {
            const kg = +bw;
            await act("bodyweight", { kg: bw, day: today() }, (s) => ({ ...s, bodyweight: [...s.bodyweight.filter((b) => !(b.user_id === me.id && b.day === today())), { user_id: me.id, day: today(), kg }] }));
            setBw("");
          }).catch(fail)} />
        </div>
        {myBw.slice(0, 4).map((b) => (
          <div key={b.day} className="mt-1 flex min-h-[40px] items-center justify-between text-sm"><span className="text-muted">{fmtDay(b.day)}</span>
            <span>{b.kg} kg <button aria-label="Delete" className="ml-1 h-10 w-10 text-muted" onClick={() => act("deleteBodyweight", { day: b.day }, (s) => ({ ...s, bodyweight: s.bodyweight.filter((x) => !(x.user_id === me.id && x.day === b.day)) })).catch(fail)}>✕</button></span></div>
        ))}
      </Card>

      <H>Cardio</H>
      <Card className="grid gap-2">
        <select className={inputCls} value={cardio.kind} onChange={(e) => setCardio({ ...cardio, kind: e.target.value })}>{CARDIO.map((c) => <option key={c}>{c}</option>)}</select>
        <div className="grid grid-cols-3 gap-2">
          <input inputMode="decimal" placeholder="min" className={inputCls} value={cardio.minutes} onChange={(e) => setCardio({ ...cardio, minutes: e.target.value })} />
          <input inputMode="decimal" placeholder="km" className={inputCls} value={cardio.km} onChange={(e) => setCardio({ ...cardio, km: e.target.value })} />
          <input inputMode="numeric" placeholder="kcal" className={inputCls} value={cardio.calories} onChange={(e) => setCardio({ ...cardio, calories: e.target.value })} />
        </div>
        <ConfirmButton state={cardioC.state} idle="Log cardio" done="Logged" onClick={() => cardioC.run(async () => {
          const row = { id: -Date.now(), user_id: me.id, day: today(), kind: cardio.kind, minutes: cardio.minutes ? +cardio.minutes : null, km: cardio.km ? +cardio.km : null, calories: cardio.calories ? +cardio.calories : null };
          await act("cardio", { ...cardio, day: today() }, (s) => ({ ...s, cardio: [...s.cardio, row], checkins: [...s.checkins, { user_id: me.id, day: today(), source: "cardio" }] }));
          setCardio({ kind: cardio.kind, minutes: "", km: "", calories: "" });
        }).catch(fail)} />
        {myCardio.slice(0, 4).map((c) => (
          <div key={c.id} className="flex min-h-[40px] items-center justify-between text-sm"><span className="text-muted">{fmtDay(c.day)} · {c.kind}</span>
            <span>{[c.minutes && `${c.minutes} min`, c.km && `${c.km} km`].filter(Boolean).join(" · ")} <button aria-label="Delete" className="ml-1 h-10 w-10 text-muted" onClick={() => act("deleteCardio", { id: c.id }, (s) => ({ ...s, cardio: s.cardio.filter((x) => x.id !== c.id) })).catch(fail)}>✕</button></span></div>
        ))}
      </Card>

      <H>Settings</H>
      <Section id="profile" open={section} setOpen={setSection} title="Profile, goal & overload" sub={`${me.name} · ${me.weekly_goal}x a week · suggestions ${me.overload_on ? "on" : "off"}`}>
        <div>
          <div className="mb-1 text-xs text-muted">Weekly goal (sessions)</div>
          <GlideSeg value={String(me.weekly_goal)} onChange={(v) => act("profile", { weekly_goal: +v }, setUser({ weekly_goal: +v })).catch(fail)}
            options={["2", "3", "4", "5"].map((v) => ({ v, l: `${v}x` }))} />
        </div>
        <Field label="Name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name && name !== me.name && act("profile", { name }, setUser({ name })).catch(fail)} /></Field>
        <div>
          <div className="mb-1 text-xs text-muted">Colour (used in all charts)</div>
          <div className="flex gap-2">{COLORS.map((c) => (
            <motion.button key={c} whileTap={{ scale: 0.85 }} aria-label={`Colour ${c}`} onClick={() => act("profile", { color: c }, setUser({ color: c })).catch(fail)}
              className={`h-10 w-10 rounded-full ${me.color === c ? "ring-2 ring-white ring-offset-2 ring-offset-card" : ""}`} style={{ background: c }} />
          ))}</div>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span><b>Auto progressive overload</b><br /><span className="text-xs text-muted">Pre-fills suggested weight and reps. Override per exercise.</span></span>
          <Switch on={me.overload_on} label="Auto progressive overload" onChange={(v) => act("profile", { overload_on: v }, setUser({ overload_on: v })).catch(fail)} />
        </div>
      </Section>

      <Section id="checkin" open={section} setOpen={setSection} title="Auto check-in" sub="iPhone Shortcut that counts gym visits">
        <ol className="grid list-decimal gap-1.5 pl-5">
          <li>Shortcuts → Automation → your gym &quot;Arrive&quot; automation (or <b>+</b> → Arrive → pick the gym → Run Immediately).</li>
          <li>Add action <b>Get Contents of URL</b> and paste the URL below.</li>
          <li><b>Show More</b>: Method <b>POST</b>. Add Header: key <b>Authorization</b>, value below.</li>
        </ol>
        <div className="text-xs text-muted">URL</div>
        <button onClick={() => copy(url)} className="min-h-[44px] break-all rounded-lg bg-card2 p-2.5 text-left font-mono text-xs">{url} <span className="text-accent">⧉</span></button>
        <div className="text-xs text-muted">Authorization header value (keep this private)</div>
        <button onClick={() => copy(`Bearer ${state.apiKey}`)} className="min-h-[44px] break-all rounded-lg bg-card2 p-2.5 text-left font-mono text-xs">Bearer {state.apiKey} <span className="text-accent">⧉</span></button>
        <div className="grid grid-cols-2 gap-2">
          <button className="min-h-[48px] rounded-xl bg-card2 font-semibold" onClick={async () => {
            const r = await fetch("/api/checkin", { method: "POST", headers: { Authorization: `Bearer ${state.apiKey}` } });
            const j = await r.json(); toast(j.message ?? j.error);
          }}>Test it</button>
          <HoldButton label="Hold for new key" onConfirm={() => act("regenKey").then(() => toast("New key made. Update your Shortcut.")).catch(fail)} />
        </div>
      </Section>

      <Section id="data" open={section} setOpen={setSection} title="Import & export" sub="Bring in Strong history, download a CSV">
        <p className="text-muted">In Strong: Profile → ⚙︎ → <b>Export Strong Data</b>, save to Files, then pick it here. Duplicates are skipped.</p>
        <label className="block">
          <ProgressButton phase={imp.phase} progress={imp.p} idle="Import Strong CSV" done={<span>{imp.msg} · Done</span>}
            onDone={() => setImp({ phase: "idle", p: 0, msg: "" })} />
          {imp.phase === "idle" && <input type="file" accept=".csv,text/csv,text/plain" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ""; }} />}
        </label>
        <a href="/api/export" className="flex min-h-[48px] items-center justify-center rounded-xl bg-card2 font-semibold">Export my data (CSV)</a>
      </Section>

      <Section id="security" open={section} setOpen={setSection} title="PIN" sub="Change your login PIN">
        <div className="grid grid-cols-2 gap-2">
          <input type="password" inputMode="numeric" placeholder="Current PIN" className={inputCls} value={pin.old} onChange={(e) => setPin({ ...pin, old: e.target.value.replace(/\D/g, "") })} />
          <input type="password" inputMode="numeric" placeholder="New PIN" className={inputCls} value={pin.pin} onChange={(e) => setPin({ ...pin, pin: e.target.value.replace(/\D/g, "") })} />
        </div>
        <ConfirmButton state={pinC.state} disabled={pin.old.length < 4 || pin.pin.length < 4} idle="Change PIN" done="PIN changed" onClick={() => pinC.run(async () => { await act("changePin", pin); setPin({ old: "", pin: "" }); }).catch(fail)} />
      </Section>

      <Section id="people" open={section} setOpen={setSection} title="People" sub={`${state.users.length} in the competition`}>
        <p className="text-muted">Your brother renames himself by logging in and changing his name here. Add more people below.</p>
        <div className="flex gap-2">
          <input placeholder="Name" className={inputCls} value={person} onChange={(e) => setPerson(e.target.value)} />
          <ConfirmButton className="shrink-0" state={personC.state} disabled={!person} idle="Add" done="Added" onClick={() => personC.run(async () => { await act("addUser", { name: person, color: COLORS[state.users.length % COLORS.length] }); setPerson(""); }).catch(fail)} />
        </div>
      </Section>

      <InstallTip />
      <button className="mt-6 min-h-[48px] w-full rounded-xl bg-card text-sm font-semibold text-muted" onClick={() => act("logout").catch(fail)}>Log out</button>
    </div>
  );
}

function InstallTip() {
  return (
    <Card className="mt-6 text-sm text-muted">
      <b className="text-white">Install on iPhone:</b> open this site in Safari → Share → <b>Add to Home Screen</b>. It then opens full screen like an app.
    </Card>
  );
}
