"use client";
import { useEffect, useState } from "react";
import { useApp } from "./App";
import { Btn, Card, Field, H, inputCls } from "./ui";
import { fmtDay, today } from "@/lib/stats";

const CARDIO = ["Run", "Walk", "Bike", "Rowing", "Elliptical", "Stairs", "Swim", "Other"];
const COLORS = ["#3ba7ff", "#ff7a45", "#3ddc84", "#b18cff", "#ffc53d", "#ff5d9e", "#46d4d4"];

export default function Me({ onLogin }: { onLogin: () => void }) {
  const { state, act, toast } = useApp();
  const me = state.users.find((u) => u.id === state.me);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  const [name, setName] = useState(me?.name ?? "");
  useEffect(() => setName(me?.name ?? ""), [me?.name]);
  const [bw, setBw] = useState("");
  const [cardio, setCardio] = useState({ kind: "Run", minutes: "", km: "", calories: "" });
  const [pin, setPin] = useState({ old: "", pin: "" });
  const [person, setPerson] = useState("");
  const [importing, setImporting] = useState(false);

  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { await fn(); if (ok) toast(ok); } catch (e) { toast((e as Error).message); } };
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); toast("Copied"); } catch { toast("Couldn't copy, select it manually"); } };

  if (!me) return (
    <div className="mt-6 text-center">
      <p className="text-muted">You&apos;re viewing as a guest. Log in to log workouts, set goals and set up auto check-in.</p>
      <Btn className="mt-4" onClick={onLogin}>Log in</Btn>
      <InstallTip />
    </div>
  );

  const myBw = state.bodyweight.filter((b) => b.user_id === me.id).slice().reverse();
  const myCardio = state.cardio.filter((c) => c.user_id === me.id).slice().reverse();
  const url = `${origin}/api/checkin`;

  return (
    <div>
      <H>Profile</H>
      <Card className="grid gap-3">
        <Field label="Name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name !== me.name && run(() => act("profile", { name }), "Saved")} /></Field>
        <div>
          <div className="mb-1 text-xs text-muted">Colour (used in all charts)</div>
          <div className="flex gap-2">{COLORS.map((c) => (
            <button key={c} onClick={() => run(() => act("profile", { color: c }))} className={`h-9 w-9 rounded-full ${me.color === c ? "ring-2 ring-white ring-offset-2 ring-offset-card" : ""}`} style={{ background: c }} />
          ))}</div>
        </div>
        <label className="flex items-center justify-between">
          <span><b>Auto progressive overload</b><br /><span className="text-xs text-muted">Pre-fills suggested weight and reps. Override per exercise with ⚙︎.</span></span>
          <input type="checkbox" className="h-6 w-6 accent-[#2f9bff]" checked={me.overload_on} onChange={(e) => run(() => act("profile", { overload_on: e.target.checked }), e.target.checked ? "Overload suggestions on" : "Overload suggestions off")} />
        </label>
      </Card>

      <H>Bodyweight</H>
      <Card>
        <div className="flex gap-2">
          <input inputMode="decimal" placeholder="kg" className={inputCls} value={bw} onChange={(e) => setBw(e.target.value)} />
          <Btn onClick={() => run(async () => { await act("bodyweight", { kg: bw, day: today() }); setBw(""); }, "Logged")}>Log today</Btn>
        </div>
        {myBw.slice(0, 5).map((b) => (
          <div key={b.day} className="mt-2 flex justify-between text-sm"><span className="text-muted">{fmtDay(b.day)}</span><span>{b.kg} kg <button className="ml-2 text-muted" onClick={() => run(() => act("deleteBodyweight", { day: b.day }))}>✕</button></span></div>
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
        <Btn onClick={() => run(async () => { await act("cardio", { ...cardio, day: today() }); setCardio({ kind: cardio.kind, minutes: "", km: "", calories: "" }); }, "Cardio logged")}>Log cardio</Btn>
        {myCardio.slice(0, 5).map((c) => (
          <div key={c.id} className="flex justify-between text-sm"><span className="text-muted">{fmtDay(c.day)} · {c.kind}</span>
            <span>{[c.minutes && `${c.minutes} min`, c.km && `${c.km} km`].filter(Boolean).join(" · ")} <button className="ml-2 text-muted" onClick={() => run(() => act("deleteCardio", { id: c.id }))}>✕</button></span></div>
        ))}
      </Card>

      <H>Auto check-in (iPhone Shortcut)</H>
      <Card className="grid gap-3 text-sm">
        <p className="text-muted">Add this to your &quot;Arrive at gym&quot; automation in Shortcuts so every visit counts by itself.</p>
        <ol className="grid list-decimal gap-1.5 pl-5">
          <li>Shortcuts → Automation → your gym &quot;Arrive&quot; automation (or make one: <b>+</b> → Arrive → pick the gym → Run Immediately).</li>
          <li>Add action <b>Get Contents of URL</b>.</li>
          <li>URL: paste the URL below.</li>
          <li>Tap <b>Show More</b>: Method <b>POST</b>. Add Header: key <b>Authorization</b>, value below.</li>
          <li>Optional: add <b>Show Notification</b> after it to see the reply.</li>
        </ol>
        <div className="grid gap-1.5">
          <div className="text-xs text-muted">URL</div>
          <button onClick={() => copy(url)} className="break-all rounded-lg bg-card2 p-2.5 text-left font-mono text-xs">{url} <span className="text-accent">⧉</span></button>
          <div className="text-xs text-muted">Authorization header value (keep this private)</div>
          <button onClick={() => copy(`Bearer ${state.apiKey}`)} className="break-all rounded-lg bg-card2 p-2.5 text-left font-mono text-xs">Bearer {state.apiKey} <span className="text-accent">⧉</span></button>
        </div>
        <div className="flex gap-2">
          <Btn kind="ghost" className="flex-1 py-2 text-sm" onClick={() => run(async () => {
            const r = await fetch("/api/checkin", { method: "POST", headers: { Authorization: `Bearer ${state.apiKey}` } });
            const j = await r.json(); toast(j.message ?? j.error);
          })}>Test it</Btn>
          <Btn kind="ghost" className="flex-1 py-2 text-sm" onClick={() => confirm("Make a new key? The old one in your Shortcut will stop working.") && run(() => act("regenKey"), "New key made. Update your Shortcut.")}>New key</Btn>
        </div>
      </Card>

      <H>Import & export</H>
      <Card className="grid gap-3 text-sm">
        <p className="text-muted">In Strong: Profile → ⚙︎ Settings → <b>Export Strong Data</b>, save the CSV to Files, then pick it here. Duplicates (same day and workout name) are skipped.</p>
        <label className={`block rounded-xl bg-accent py-3 text-center font-semibold ${importing ? "opacity-50" : ""}`}>
          {importing ? "Importing…" : "Import Strong CSV"}
          <input type="file" accept=".csv,text/csv,text/plain" className="hidden" disabled={importing} onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return;
            setImporting(true);
            await run(async () => { const r = await act("importStrong", { csv: await f.text() }); toast(`Imported ${r.added} workouts${r.skipped ? `, skipped ${r.skipped} duplicates` : ""}`); });
            setImporting(false); e.target.value = "";
          }} />
        </label>
        <a href="/api/export" className="block rounded-xl bg-card2 py-3 text-center font-semibold">Export my data (CSV)</a>
      </Card>

      <H>Security</H>
      <Card className="grid gap-2">
        <div className="grid grid-cols-2 gap-2">
          <input type="password" inputMode="numeric" placeholder="Current PIN" className={inputCls} value={pin.old} onChange={(e) => setPin({ ...pin, old: e.target.value.replace(/\D/g, "") })} />
          <input type="password" inputMode="numeric" placeholder="New PIN" className={inputCls} value={pin.pin} onChange={(e) => setPin({ ...pin, pin: e.target.value.replace(/\D/g, "") })} />
        </div>
        <Btn kind="ghost" onClick={() => run(async () => { await act("changePin", pin); setPin({ old: "", pin: "" }); }, "PIN changed")}>Change PIN</Btn>
      </Card>

      <H>People</H>
      <Card className="grid gap-2">
        <p className="text-sm text-muted">Rename your brother by having him log in and change his name in Profile. Add more people to the competition here.</p>
        <div className="flex gap-2">
          <input placeholder="Name" className={inputCls} value={person} onChange={(e) => setPerson(e.target.value)} />
          <Btn onClick={() => run(async () => { await act("addUser", { name: person, color: COLORS[state.users.length % COLORS.length] }); setPerson(""); }, "Added. They set their PIN on first login.")}>Add</Btn>
        </div>
      </Card>

      <InstallTip />
      <Btn kind="danger" className="mt-6 w-full" onClick={() => run(() => act("logout"), "Logged out")}>Log out</Btn>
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
