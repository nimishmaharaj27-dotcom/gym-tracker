"use client";
import { useMemo, useState } from "react";
import { useApp } from "./App";
import { Btn, Field, Sheet, inputCls } from "./ui";
import { ConfirmButton, SearchExpand, Switch, TiltSlider, useConfirm } from "./motion";
import { settingFor } from "@/lib/stats";
import type { Exercise } from "@/lib/types";

export const MUSCLES = ["Chest", "Back", "Shoulders", "Arms", "Legs", "Core", "Cardio", "Other"];
export const EQUIPMENT = ["Barbell", "Dumbbell", "Cable", "Machine", "Band", "Bodyweight", "Other"];

export function ExercisePicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (ex: Exercise) => void }) {
  const { state, act, toast } = useApp();
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [nw, setNw] = useState({ name: "", muscle: "Chest", equipment: "Machine" });
  const groups = useMemo(() => {
    const f = state.exercises.filter((e) => e.name.toLowerCase().includes(q.toLowerCase()));
    return MUSCLES.map((m) => [m, f.filter((e) => e.muscle === m)] as const).filter(([, l]) => l.length);
  }, [state.exercises, q]);
  return (
    <Sheet open={open} onClose={onClose} title="Add exercise">
      {!creating ? (
        <>
          <SearchExpand startOpen value={q} onChange={setQ} placeholder="Search exercises" />
          <button onClick={() => { setCreating(true); setNw({ ...nw, name: q }); }} className="mt-2 w-full rounded-xl bg-accent/15 p-3 text-left text-sm font-semibold text-accent">+ Create custom exercise{q && `: "${q}"`}</button>
          {groups.map(([m, list]) => (
            <div key={m} className="mt-3">
              <div className="mb-1 text-xs font-semibold uppercase text-muted">{m}</div>
              {list.map((e) => (
                <button key={e.id} onClick={() => { onPick(e); onClose(); setQ(""); }} className="block min-h-[48px] w-full border-b border-line/50 py-3 text-left active:bg-card">
                  {e.name}
                </button>
              ))}
            </div>
          ))}
        </>
      ) : (
        <div className="grid gap-3">
          <Field label="Name"><input className={inputCls} value={nw.name} placeholder="e.g. Pec Deck (Machine)" onChange={(e) => setNw({ ...nw, name: e.target.value })} /></Field>
          <Field label="Muscle group"><select className={inputCls} value={nw.muscle} onChange={(e) => setNw({ ...nw, muscle: e.target.value })}>{MUSCLES.map((m) => <option key={m}>{m}</option>)}</select></Field>
          <Field label="Equipment"><select className={inputCls} value={nw.equipment} onChange={(e) => setNw({ ...nw, equipment: e.target.value })}>{EQUIPMENT.map((m) => <option key={m}>{m}</option>)}</select></Field>
          <Btn onClick={async () => {
            try {
              const r = await act("addExercise", nw);
              onPick({ id: r.id, ...nw }); setCreating(false); onClose(); setQ("");
            } catch (e) { toast((e as Error).message); }
          }}>Create and add</Btn>
          <Btn kind="ghost" onClick={() => setCreating(false)}>Back</Btn>
        </div>
      )}
    </Sheet>
  );
}

export function ExerciseSettings({ ex, open, onClose }: { ex: Exercise | null; open: boolean; onClose: () => void }) {
  const { state, act, toast } = useApp();
  if (!ex || !state.me) return null;
  return <SettingsForm key={ex.id + ":" + open} ex={ex} open={open} onClose={onClose} initial={settingFor(state, state.me, ex)} act={act} toast={toast} overloadGlobal={!!state.users.find((u) => u.id === state.me)?.overload_on} me={state.me} />;
}

function SettingsForm({ ex, open, onClose, initial, act, toast, overloadGlobal, me }: {
  ex: Exercise; open: boolean; onClose: () => void; initial: ReturnType<typeof settingFor>;
  act: ReturnType<typeof useApp>["act"]; toast: (m: string) => void; overloadGlobal: boolean; me: number;
}) {
  const c = useConfirm(800);
  const [f, setF] = useState({
    rep_min: String(initial.rep_min), rep_max: String(initial.rep_max), increment: String(initial.increment ?? ""),
    rest_sec: String(initial.rest_sec), goal_1rm: initial.goal_1rm ? String(initial.goal_1rm) : "", overload_on: initial.overload_on,
  });
  return (
    <Sheet open={open} onClose={onClose} title={ex.name}>
      <div className="grid gap-3">
        <div className="flex items-center justify-between gap-3 rounded-xl bg-card p-3">
          <span><b>Auto progressive overload</b><br /><span className="text-xs text-muted">{overloadGlobal ? "Suggests weight and reps each session" : "Turned off for all exercises in Me > Settings"}</span></span>
          <Switch on={f.overload_on} onChange={(v) => setF({ ...f, overload_on: v })} label="Auto progressive overload" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Rep range min"><input inputMode="numeric" className={inputCls} value={f.rep_min} onChange={(e) => setF({ ...f, rep_min: e.target.value })} /></Field>
          <Field label="Rep range max"><input inputMode="numeric" className={inputCls} value={f.rep_max} onChange={(e) => setF({ ...f, rep_max: e.target.value })} /></Field>
          <Field label="Weight step (kg)"><input inputMode="decimal" className={inputCls} value={f.increment} onChange={(e) => setF({ ...f, increment: e.target.value })} /></Field>
        </div>
        <div>
          <span className="block text-xs text-muted">Rest timer</span>
          <TiltSlider label="Rest timer" min={30} max={300} step={15} value={+f.rest_sec || 120} onChange={(v) => setF({ ...f, rest_sec: String(v) })}
            format={(v) => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`} />
        </div>
        <Field label="Goal est. 1RM (kg, optional)"><input inputMode="decimal" className={inputCls} value={f.goal_1rm} onChange={(e) => setF({ ...f, goal_1rm: e.target.value })} /></Field>
        <ConfirmButton state={c.state} idle="Save" onClick={async () => {
          const row = { user_id: me, exercise_id: ex.id, rep_min: +f.rep_min || 8, rep_max: +f.rep_max || 12, increment: f.increment === "" ? null : +f.increment, overload_on: f.overload_on, goal_1rm: f.goal_1rm ? +f.goal_1rm : null, rest_sec: +f.rest_sec || 120 };
          try {
            await c.run(() => act("exSetting", { exercise_id: ex.id, ...f }, (s) => ({ ...s, settings: [...s.settings.filter((x) => !(x.user_id === me && x.exercise_id === ex.id)), row] })));
            setTimeout(onClose, 600);
          } catch (e) { toast((e as Error).message); }
        }} />
      </div>
    </Sheet>
  );
}
