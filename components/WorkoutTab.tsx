"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "./App";
import { Card, Dot, H, Sheet, inputCls } from "./ui";
import { ExercisePicker, ExerciseSettings } from "./ExercisePicker";
import {
  ConfirmButton, DrawCheck, HoldButton, Magnetic, OriginMenu, Reveal, Swap, TiltSlider, useConfirm, useStageFocus,
} from "./motion";
import { allPRs, fmtDay, fmtKg, sessionsFor, settingFor, suggestSets, today, working, workoutVolume } from "@/lib/stats";
import { easyItems, easyStartInfo, estimateMinutes, weekProgress } from "@/lib/plan";
import WeekRing from "./WeekRing";
import type { Exercise, Kind, State, Template, TemplateItem, Workout } from "@/lib/types";

type LSet = { kind: Kind; kg: string; reps: string; done: boolean; reason?: string; changed?: boolean };
type LEx = { exerciseId: number; note: string; sets: LSet[]; superset?: number };
type Active = {
  userId: number; name: string; templateId: number | null; editId: number | null; startedAt: string; day: string; exercises: LEx[];
  restSec?: number; estimate?: number; easy?: { week: number; fullFrom: string };
};

const KEY = "gt_active_workout";
const load = (): Active | null => { try { const v = localStorage.getItem(KEY); return v ? JSON.parse(v) : null; } catch { return null; } };
const save = (a: Active | null) => { try { if (a) localStorage.setItem(KEY, JSON.stringify(a)); else localStorage.removeItem(KEY); } catch { /* private mode */ } };

function buildExercise(state: State, userId: number, ex: Exercise, planned: TemplateItem["sets"], note = "", superset?: number): LEx {
  if (!planned.length) {
    const last = sessionsFor(state, userId, ex.id).pop();
    planned = last ? last.sets.map((s) => ({ kind: s.kind, kg: s.kg, reps: s.reps })) : [{ kind: "N", kg: 0, reps: 10 }, { kind: "N", kg: 0, reps: 10 }, { kind: "N", kg: 0, reps: 10 }];
  }
  const sug = suggestSets(state, userId, ex, planned);
  return { exerciseId: ex.id, note, superset, sets: sug.map((s) => ({ kind: s.kind, kg: s.kg ? String(s.kg) : "", reps: s.reps ? String(s.reps) : "", done: false, reason: s.reason, changed: s.changed })) };
}

function groupSets(w: Workout) {
  const out: { exerciseId: number; sets: Workout["sets"] }[] = [];
  for (const s of [...w.sets].sort((a, b) => a.position - b.position || a.set_index - b.set_index)) {
    let g = out.find((x) => x.exerciseId === s.exercise_id);
    if (!g) { g = { exerciseId: s.exercise_id, sets: [] }; out.push(g); }
    g.sets.push(s);
  }
  return out;
}

export default function WorkoutTab() {
  const { state, requireLogin, act, toast, viewing, setViewing } = useApp();
  const [active, setActive] = useState<Active | null>(null);
  const [preview, setPreview] = useState<Template | null>(null);
  useEffect(() => { const a = load(); if (a && a.userId === state.me) setActive(a); }, [state.me]);
  const update = (a: Active | null) => { setActive(a); save(a); };
  const exById = useMemo(() => new Map(state.exercises.map((e) => [e.id, e])), [state.exercises]);

  const start = (name: string, items: TemplateItem[], templateId: number | null, editOf?: Workout) => {
    if (!requireLogin()) return;
    const me = state.me!;
    if (active && !confirm("You already have a workout going. Replace it?")) return;
    const exercises: LEx[] = editOf
      ? groupSets(editOf).map((g) => ({ exerciseId: g.exerciseId, note: "", sets: g.sets.map((s) => ({ kind: s.kind, kg: String(s.kg), reps: String(s.reps), done: true })) }))
      : [];
    const tpl = templateId ? state.templates.find((t) => t.id === templateId) ?? null : null;
    const easy = !editOf && tpl?.user_id === me ? easyStartInfo(state, me, tpl) : null;
    const use = easy?.active ? easyItems(items) : items;
    if (!editOf) for (const it of use) { const ex = exById.get(it.exerciseId); if (ex) exercises.push(buildExercise(state, me, ex, it.sets, it.note, it.superset)); }
    const restSec = tpl?.options?.restSec;
    update({
      userId: me, name, templateId, editId: editOf?.id ?? null, startedAt: new Date().toISOString(), day: editOf?.day ?? today(), exercises,
      restSec, estimate: use.length ? estimateMinutes(use, restSec ?? 120) : undefined,
      easy: easy?.active ? { week: easy.week, fullFrom: easy.fullFrom } : undefined,
    });
    setPreview(null);
  };

  if (active && state.me === active.userId) return <Logger active={active} update={update} />;

  const mine = state.templates.filter((t) => t.user_id === state.me);
  const others = state.templates.filter((t) => t.user_id !== state.me);
  const historyUser = state.users.find((u) => u.id === viewing) ?? state.users[0];
  const history = state.workouts.filter((w) => w.user_id === historyUser?.id).slice().reverse();
  const lastMine = state.workouts.filter((w) => w.user_id === state.me).slice(-1)[0];
  const repeat = (w: Workout) => start(w.name, groupSets(w).map((g) => ({ exerciseId: g.exerciseId, note: "", sets: [] })), null);

  return (
    <div>
      {state.me && (() => {
        const wp = weekProgress(state, state.me);
        return (
          <div className="mt-3 flex items-center gap-3 rounded-2xl bg-card p-3">
            <WeekRing done={wp.done} goal={wp.goal} />
            <div className="text-sm"><b>{wp.hit ? "Weekly goal hit 🔥" : `${wp.goal - wp.done} more session${wp.goal - wp.done === 1 ? "" : "s"} this week`}</b>
              <div className="text-xs text-muted">Goal: {wp.goal} a week. Change it in Me.</div></div>
          </div>
        );
      })()}
      {/* (9) two clear choices up top; (8) big, close targets */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="min-h-[56px] rounded-2xl bg-accent font-semibold active:scale-[.97]" onClick={() => start("Workout", [], null)}>Start empty</button>
        <button className="min-h-[56px] rounded-2xl bg-accent/15 font-semibold text-accent active:scale-[.97] disabled:opacity-40" disabled={!lastMine} onClick={() => lastMine && repeat(lastMine)}>↻ Repeat last</button>
      </div>

      <H right={state.me && <button className="min-h-[44px] px-2 text-sm font-semibold text-accent" onClick={() => setPreview({ id: 0, user_id: state.me!, name: "New template", items: [] })}>+ Template</button>}>My templates</H>
      {!state.me && <Card className="text-sm text-muted">Log in to see your templates.</Card>}
      {state.me && !mine.length && <Card className="text-sm text-muted">No templates yet. Finish a workout and save it as a template, or tap + Template.</Card>}
      <div className="grid grid-cols-2 gap-2">
        {mine.map((t) => <TemplateCard key={t.id} t={t} state={state} hidden={preview?.id === t.id} onClick={() => setPreview(t)} />)}
      </div>

      {others.length > 0 && <>
        <H>Others&apos; templates</H>
        <div className="grid grid-cols-2 gap-2">
          {others.map((t) => <TemplateCard key={t.id} t={t} state={state} owner hidden={preview?.id === t.id} onClick={() => setPreview(t)} />)}
        </div>
      </>}

      <H right={
        <select className="min-h-[40px] rounded-lg bg-card px-2 text-sm" value={historyUser?.id} onChange={(e) => setViewing(+e.target.value)}>
          {state.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      }>History</H>
      {!history.length && <Card className="text-sm text-muted">No workouts logged yet.</Card>}
      {history.slice(0, 40).map((w) => <HistoryItem key={w.id} w={w} state={state} onEdit={() => start(w.name, [], null, w)} onRepeat={() => repeat(w)}
        onDelete={() => act("deleteWorkout", { id: w.id }, (s) => ({ ...s, workouts: s.workouts.filter((x) => x.id !== w.id) })).then(() => toast("Workout deleted")).catch((e) => toast(e.message))} />)}

      <AnimatePresence>
        {preview && <TemplateView key={preview.id} t={preview} onClose={() => setPreview(null)} onStart={() => start(preview.name, preview.items, preview.id || null)} />}
      </AnimatePresence>
    </div>
  );
}

function TemplateCard({ t, state, onClick, owner, hidden }: { t: Template; state: State; onClick: () => void; owner?: boolean; hidden?: boolean }) {
  const names = t.items.map((i) => state.exercises.find((e) => e.id === i.exerciseId)?.name ?? "").filter(Boolean);
  const last = state.workouts.filter((w) => w.user_id === t.user_id && w.name === t.name).slice(-1)[0];
  const u = state.users.find((x) => x.id === t.user_id);
  const easy = easyStartInfo(state, t.user_id, t);
  const mins = estimateMinutes(easy?.active ? easyItems(t.items) : t.items, t.options?.restSec ?? 120);
  // While open, the card *is* the overlay (same layoutId), so leave a placeholder in the grid.
  if (hidden) return <div className="min-h-[112px]" />;
  return (
    // (2) this card is the same object that grows into the full template view
    <motion.button layoutId={`tpl-${t.id}`} onClick={onClick} style={{ borderRadius: 16 }}
      transition={{ type: "spring", stiffness: 420, damping: 38 }}
      className="min-h-[112px] border border-line bg-card p-3 text-left active:scale-[.98]">
      <div className="flex items-start justify-between gap-1">
        <motion.div layoutId={`tpl-title-${t.id}`} className="font-semibold">{t.name}</motion.div>
        {t.items.length > 0 && <span className="shrink-0 rounded-full bg-card2 px-2 py-0.5 text-[11px] text-muted">~{mins} min</span>}
      </div>
      {easy?.active && <div className="mt-1 inline-block rounded-full bg-[#3ddc84]/15 px-2 py-0.5 text-[11px] font-semibold text-[#3ddc84]">Easy start · week {easy.week}</div>}
      <div className="mt-1 line-clamp-2 text-xs text-muted">{names.join(", ") || "Empty"}</div>
      <div className="mt-2 flex items-center gap-1 text-[11px] text-muted">
        {owner && u && <><Dot color={u.color} /> {u.name} · </>}
        {last ? `🕘 ${fmtDay(last.day)}` : "Not done yet"}
      </div>
    </motion.button>
  );
}

function TemplateView({ t, onClose, onStart }: { t: Template; onClose: () => void; onStart: () => void }) {
  const { state, act, toast } = useApp();
  useStageFocus(true);
  const own = t.user_id === state.me;
  const [edit, setEdit] = useState(t.id === 0);
  const [name, setName] = useState(t.name);
  const [items, setItems] = useState<TemplateItem[]>(t.items);
  const [picker, setPicker] = useState(false);
  const c = useConfirm(800);
  const ex = (id: number) => state.exercises.find((e) => e.id === id);
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 pb-[calc(env(safe-area-inset-bottom)+12px)]">
      <motion.div className="absolute inset-0 bg-black/55" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div layoutId={`tpl-${t.id}`} style={{ borderRadius: 24 }} transition={{ type: "spring", stiffness: 420, damping: 38 }}
        initial={t.id === 0 ? { opacity: 0, scale: 0.9 } : undefined} animate={{ opacity: 1, scale: 1 }} exit={t.id === 0 ? { opacity: 0, scale: 0.9 } : undefined}
        className="relative max-h-[86dvh] w-full max-w-lg overflow-y-auto border border-line bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          {edit ? <input autoFocus={t.id === 0} className={`${inputCls} font-semibold`} value={name} onChange={(e) => setName(e.target.value)} />
            : <motion.div layoutId={`tpl-title-${t.id}`} className="text-xl font-bold">{t.name}</motion.div>}
          <button onClick={onClose} aria-label="Close" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-card2">✕</button>
        </div>
        {(() => {
          const easy = easyStartInfo(state, t.user_id, t);
          const use = easy?.active ? easyItems(items) : items;
          return items.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span className="rounded-full bg-card2 px-2.5 py-1">⏱ ~{estimateMinutes(use, t.options?.restSec ?? 120)} min</span>
              {t.options?.restSec && <span className="rounded-full bg-card2 px-2.5 py-1">{t.options.restSec}s rest</span>}
              {items.some((x) => x.superset !== undefined) && <span className="rounded-full bg-card2 px-2.5 py-1">Supersets</span>}
              {easy?.active && <span className="rounded-full bg-[#3ddc84]/15 px-2.5 py-1 font-semibold text-[#3ddc84]">Easy start: 1 hard set each until {fmtDay(easy.fullFrom)}</span>}
            </div>
          );
        })()}
        <div className="mt-3 grid gap-2">
          {items.map((it, i) => (
            <Reveal key={`${it.exerciseId}-${i}`} delay={0.06 + i * 0.035}>
              <div className={`flex items-center gap-3 rounded-xl bg-card2 p-3 ${it.superset !== undefined ? "border-l-4" : ""}`} style={it.superset !== undefined ? { borderColor: SS_COLORS[(it.superset - 1) % SS_COLORS.length] } : undefined}>
                <div className="flex-1">
                  {it.superset !== undefined && items.findIndex((x) => x.superset === it.superset) === i && <div className="mb-0.5 text-[10px] font-bold uppercase tracking-wide" style={{ color: SS_COLORS[(it.superset - 1) % SS_COLORS.length] }}>Superset {String.fromCharCode(64 + it.superset)}</div>}
                  <div className="font-semibold">{it.sets.filter((x) => x.kind !== "W").length || 3} × {ex(it.exerciseId)?.name}</div>
                  <div className="text-xs text-muted">{ex(it.exerciseId)?.muscle}{it.note && ` · ${it.note}`}</div>
                </div>
                {edit && <>
                  <button className="grid h-10 w-10 place-items-center text-muted" aria-label="Move up" onClick={() => { const n = [...items]; if (i > 0) [n[i - 1], n[i]] = [n[i], n[i - 1]]; setItems(n); }}>↑</button>
                  <button className="grid h-10 w-10 place-items-center text-bad" aria-label="Remove" onClick={() => setItems(items.filter((_, j) => j !== i))}>✕</button>
                </>}
              </div>
            </Reveal>
          ))}
          {edit && <button className="min-h-[48px] rounded-xl bg-accent/15 font-semibold text-accent" onClick={() => setPicker(true)}>+ Add exercise</button>}
        </div>
        <Reveal delay={0.12}>
          <div className="mt-4 grid gap-2">
            {!edit && <Magnetic strength={0.15}><button className="min-h-[56px] w-full rounded-2xl bg-accent text-lg font-bold active:scale-[.98]" onClick={onStart}>Start workout</button></Magnetic>}
            {edit && <ConfirmButton state={c.state} idle="Save template" onClick={async () => {
              try {
                const r = await c.run(() => act("saveTemplate", { id: t.id || undefined, name, items, options: t.options },
                  (s) => ({ ...s, templates: t.id ? s.templates.map((x) => (x.id === t.id ? { ...x, name, items } : x)) : [...s.templates, { id: -Date.now(), user_id: s.me!, name, items }] })));
                if (r) setTimeout(onClose, 600);
              } catch (e) { toast((e as Error).message); }
            }} />}
            {own && !edit && <button className="min-h-[48px] rounded-xl bg-card2 font-semibold" onClick={() => setEdit(true)}>Edit</button>}
            {!own && state.me && <button className="min-h-[48px] rounded-xl bg-card2 font-semibold" onClick={async () => { await act("copyTemplate", { id: t.id }); toast("Copied to your templates"); onClose(); }}>Copy to my templates</button>}
            {own && t.id > 0 && <HoldButton label="Hold to delete template" onConfirm={() => { onClose(); act("deleteTemplate", { id: t.id }, (s) => ({ ...s, templates: s.templates.filter((x) => x.id !== t.id) })).catch((e) => toast(e.message)); }} />}
          </div>
        </Reveal>
      </motion.div>
      <ExercisePicker open={picker} onClose={() => setPicker(false)} onPick={(e) => setItems([...items, { exerciseId: e.id, note: "", sets: [] }])} />
    </div>,
    document.body,
  );
}

function HistoryItem({ w, state, onDelete, onEdit, onRepeat }: { w: Workout; state: State; onDelete: () => void; onEdit: () => void; onRepeat: () => void }) {
  const [open, setOpen] = useState(false);
  const prs = useMemo(() => allPRs(state, w.user_id).filter((p) => p.workoutId === w.id), [state, w]);
  const own = state.me === w.user_id;
  return (
    <motion.div layout="position" className="mb-2 rounded-2xl bg-card">
      <div className="flex items-center">
        <button className="min-h-[64px] flex-1 p-4 text-left" onClick={() => setOpen(!open)}>
          <div className="flex items-center justify-between">
            <span className="font-semibold">{w.name}</span>
            <span className="text-xs text-muted">{fmtDay(w.day)}</span>
          </div>
          <div className="mt-0.5 text-xs text-muted">
            {fmtKg(workoutVolume(w))} · {working(w.sets).length} sets{w.duration_min ? ` · ${w.duration_min} min` : ""}{prs.length ? ` · ⭐ ${prs.length} PR${prs.length > 1 ? "s" : ""}` : ""}
          </div>
        </button>
        {own && <div className="pr-3"><OriginMenu items={[
          { label: "Edit", icon: "✎", onSelect: onEdit },
          { label: "Repeat", icon: "↻", onSelect: onRepeat },
          { label: "Delete", icon: "🗑", hold: true, onSelect: onDelete },
        ]} /></div>}
      </div>
      {open && (
        <Reveal>
          <div className="grid gap-2 px-4 pb-4 text-sm">
            {groupSets(w).map((g) => (
              <div key={g.exerciseId}>
                <div className="font-medium">{state.exercises.find((e) => e.id === g.exerciseId)?.name}</div>
                <div className="text-xs text-muted">{g.sets.map((s) => `${s.kg}×${s.reps}${s.kind !== "N" ? ` (${s.kind})` : ""}`).join(", ")}</div>
              </div>
            ))}
            {w.notes && <div className="text-xs italic text-muted">“{w.notes}”</div>}
          </div>
        </Reveal>
      )}
    </motion.div>
  );
}

// ------------------------- live logger -------------------------

export const SS_COLORS = ["#b18cff", "#46d4d4", "#ff9f45", "#ff5d9e"];
const KIND_NEXT: Record<Kind, Kind> = { N: "W", W: "F", F: "D", D: "N" };
const KIND_STYLE: Record<Kind, string> = { N: "bg-card2", W: "bg-warn/20 text-warn", F: "bg-bad/20 text-bad", D: "bg-accent/20 text-accent" };

function Logger({ active, update }: { active: Active; update: (a: Active | null) => void }) {
  const { state } = useApp();
  const [picker, setPicker] = useState(false);
  const [settingsEx, setSettingsEx] = useState<Exercise | null>(null);
  const [rest, setRest] = useState<{ end: number; total: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [finish, setFinish] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const restLeft = rest ? Math.max(0, Math.round((rest.end - now) / 1000)) : 0;
  const beeped = useRef(false);
  useEffect(() => {
    if (rest && restLeft === 0 && !beeped.current) {
      beeped.current = true;
      try { navigator.vibrate?.(300); } catch { /* not supported */ }
      setTimeout(() => setRest(null), 1500);
    }
  }, [rest, restLeft]);

  const me = state.me!;
  const ex = (id: number) => state.exercises.find((e) => e.id === id)!;
  const set = (ei: number, si: number, patch: Partial<LSet>) => {
    const a = structuredClone(active);
    Object.assign(a.exercises[ei].sets[si], patch);
    update(a);
  };
  const move = (ei: number, d: number) => {
    const a = structuredClone(active); const j = ei + d;
    if (j < 0 || j >= a.exercises.length) return;
    [a.exercises[ei], a.exercises[j]] = [a.exercises[j], a.exercises[ei]];
    update(a);
  };
  const elapsed = Math.floor((now - new Date(active.startedAt).getTime()) / 60000);
  // On pace: compare time used with the share of sets ticked off.
  const totalSets = active.exercises.reduce((a, e) => a + e.sets.length, 0);
  const doneSets = active.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
  const pace = !active.editId && active.estimate && elapsed >= 3 ? (() => {
    const behind = Math.round(elapsed - active.estimate * (doneSets / Math.max(1, totalSets)));
    return behind > 4 ? { key: "behind", text: `${behind} min behind plan` } : { key: "on", text: "On pace" };
  })() : null;
  const restFor = (e: Exercise) => {
    const custom = state.settings.some((x) => x.user_id === me && x.exercise_id === e.id);
    return custom ? settingFor(state, me, e).rest_sec : active.restSec ?? settingFor(state, me, e).rest_sec;
  };
  const [nextHint, setNextHint] = useState<string | null>(null);
  const doneCount = active.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);

  return (
    <div className="pb-40">
      <div className="mt-2 flex items-center gap-2">
        <input className="min-w-0 flex-1 bg-transparent text-xl font-bold outline-none" value={active.name} onChange={(e) => update({ ...active, name: e.target.value })} />
        <span className="rounded-lg bg-card px-2 py-1 text-sm tabular-nums text-muted">⏱ {active.editId ? "edit" : `${elapsed}${active.estimate ? `/${active.estimate}` : ""}m`}</span>
        {/* Cancel: instant if nothing's been ticked yet (accidental start), hold to confirm once sets are done */}
        <button onClick={() => (doneCount === 0 ? update(null) : setDiscard(true))}
          className="min-h-[44px] rounded-full bg-bad/15 px-4 text-sm font-semibold text-bad active:scale-[.96]">Cancel</button>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <input type="date" className="min-h-[40px] rounded-lg bg-card px-2 text-sm text-muted" value={active.day} onChange={(e) => update({ ...active, day: e.target.value })} />
        {pace && <Swap k={pace.key}><span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${pace.key === "on" ? "bg-[#3ddc84]/15 text-[#3ddc84]" : "bg-warn/15 text-warn"}`}>{pace.text}</span></Swap>}
      </div>
      {active.easy && (
        <div className="mt-3 rounded-xl bg-[#3ddc84]/10 p-3 text-sm">
          <b className="text-[#3ddc84]">Easy start · week {active.easy.week} of 2.</b> One hard set per exercise, taken close to failure. Full sets from {fmtDay(active.easy.fullFrom)}.
        </div>
      )}

      {active.exercises.map((le, ei) => {
        const e = ex(le.exerciseId);
        if (!e) return null;
        const prev = sessionsFor(state, me, e.id).filter((s) => s.workoutId !== active.editId).pop();
        const prevWarm = prev?.sets.filter((s) => s.kind === "W") ?? [];
        const prevWork = prev ? working(prev.sets) : [];
        const rest = restFor(e);
        const group = le.superset !== undefined ? active.exercises.map((x, j) => ({ x, j })).filter(({ x }) => x.superset === le.superset) : [];
        const firstInGroup = group[0]?.j === ei;
        const partner = group.find(({ j }) => j > ei);
        const ssColor = le.superset !== undefined ? SS_COLORS[(le.superset - 1) % SS_COLORS.length] : undefined;
        return (
          <div key={`${le.exerciseId}-${ei}`} className={le.superset !== undefined ? `border-l-4 pl-3 ${firstInGroup ? "mt-6" : "mt-3"}` : "mt-6"} style={ssColor ? { borderColor: ssColor } : undefined}>
            {le.superset !== undefined && firstInGroup && (
              <div className="mb-1 text-[11px] font-bold uppercase tracking-wide" style={{ color: ssColor }}>
                Superset {String.fromCharCode(64 + le.superset)} · alternate sets, rest after each round
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <button className="min-h-[44px] text-left text-[17px] font-semibold text-accent" onClick={() => setSettingsEx(e)}>{e.name}</button>
              <OriginMenu items={[
                { label: "Settings & rep range", icon: "⚙︎", onSelect: () => setSettingsEx(e) },
                { label: "Move up", icon: "↑", onSelect: () => move(ei, -1) },
                { label: "Move down", icon: "↓", onSelect: () => move(ei, 1) },
                { label: "Remove", icon: "✕", hold: true, onSelect: () => update({ ...active, exercises: active.exercises.filter((_, j) => j !== ei) }) },
              ]} />
            </div>
            {le.note && <div className="mt-1 rounded-lg bg-warn/15 px-3 py-1.5 text-sm text-warn">{le.note}</div>}
            <div className="mt-2 grid grid-cols-[2.6rem_1fr_4.4rem_3.8rem_3rem] items-center gap-1.5 text-xs font-semibold text-muted">
              <span className="text-center">Set</span><span>Previous</span><span className="text-center">kg</span><span className="text-center">Reps</span><span />
            </div>
            {le.sets.map((s, si) => {
              const before = le.sets.slice(0, si);
              const p = s.kind === "W" ? prevWarm[before.filter((x) => x.kind === "W").length] : prevWork[before.filter((x) => x.kind !== "W").length];
              const label = s.kind === "N" ? String(before.filter((x) => x.kind !== "W").length + 1) : s.kind;
              return (
                <div key={si} className={`mt-1.5 grid grid-cols-[2.6rem_1fr_4.4rem_3.8rem_3rem] items-center gap-1.5 rounded-xl transition-colors duration-150 ${s.done ? "bg-[#1f3a2b]" : ""}`}>
                  <button onClick={() => set(ei, si, { kind: KIND_NEXT[s.kind] })} aria-label="Change set type" className={`h-11 rounded-lg text-sm font-bold transition-colors ${KIND_STYLE[s.kind]}`}>
                    <Swap k={label}>{label}</Swap>
                  </button>
                  <span className="truncate text-sm text-muted">{p ? `${p.kg} × ${p.reps}${p.kind === "F" ? " (F)" : ""}` : "—"}</span>
                  <div className="relative">
                    <input inputMode="decimal" className="h-11 w-full rounded-lg bg-card2 text-center font-semibold outline-none focus:ring-2 focus:ring-accent" value={s.kg}
                      onChange={(x) => set(ei, si, { kg: x.target.value.replace(",", "."), changed: false })} />
                    {s.changed && !s.done && <button onClick={() => setWhy(s.reason ?? "")} aria-label="Why this suggestion"
                      className="absolute -right-2 -top-2.5 grid h-6 w-6 place-items-center rounded-full bg-accent text-[11px] font-bold shadow">↑</button>}
                  </div>
                  <input inputMode="numeric" className="h-11 w-full rounded-lg bg-card2 text-center font-semibold outline-none focus:ring-2 focus:ring-accent" value={s.reps}
                    onChange={(x) => set(ei, si, { reps: x.target.value.replace(/\D/g, "") })} />
                  {/* (7) set ticks happen dozens of times a workout: a quick, small confirmation only */}
                  <motion.button aria-label={s.done ? "Mark not done" : "Mark done"}
                    animate={s.done ? { scale: [1, 1.12, 1] } : { scale: 1 }} transition={{ duration: 0.18 }}
                    onClick={() => {
                      const done = !s.done;
                      set(ei, si, { done });
                      if (!done) return;
                      // Superset: go straight to the partner exercise; rest only after the last one in the round.
                      if (partner) {
                        setRest(null);
                        setNextHint(`Now: ${ex(partner.x.exerciseId)?.name} · set ${si + 1}`);
                        setTimeout(() => setNextHint(null), 3500);
                      } else { beeped.current = false; setNextHint(null); setRest({ end: Date.now() + rest * 1000, total: rest }); }
                    }} className={`grid h-11 place-items-center rounded-lg transition-colors duration-100 ${s.done ? "bg-[#2fb36b] text-white" : "bg-card2 text-muted"}`}>
                    {s.done ? <DrawCheck size={20} duration={0.16} /> : <span className="text-lg">✓</span>}
                  </motion.button>
                </div>
              );
            })}
            <div className="mt-2 flex gap-2">
              <button className="min-h-[44px] flex-1 rounded-lg bg-card text-sm font-semibold" onClick={() => {
                const a = structuredClone(active);
                const last = a.exercises[ei].sets.slice(-1)[0];
                a.exercises[ei].sets.push({ kind: "N", kg: last?.kg ?? "", reps: last?.reps ?? "", done: false });
                update(a);
              }}>+ Add set ({Math.floor(rest / 60)}:{String(rest % 60).padStart(2, "0")})</button>
              {le.sets.length > 0 && <button className="min-h-[44px] rounded-lg bg-card px-4 text-sm" onClick={() => {
                const a = structuredClone(active); a.exercises[ei].sets.pop(); update(a);
              }}>− Set</button>}
            </div>
          </div>
        );
      })}

      <button className="mt-6 min-h-[52px] w-full rounded-2xl bg-accent/15 font-semibold text-accent" onClick={() => setPicker(true)}>+ Add exercise</button>

      {/* (8) Finish lives in the thumb zone, always reachable */}
      <div className="fixed inset-x-0 bottom-[64px] z-30 mx-auto max-w-lg px-4 pb-safe">
        <AnimatePresence>
          {nextHint && !rest && (
            <motion.div key="hint" initial={{ y: 12, opacity: 0, filter: "blur(4px)" }} animate={{ y: 0, opacity: 1, filter: "blur(0px)" }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}
              className="mb-2 rounded-2xl bg-card2 p-3 text-center text-sm font-semibold shadow-xl">⚡ {nextHint}</motion.div>
          )}
          {rest && (
            <motion.div key="rest" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }} transition={{ duration: 0.16 }}
              className="mb-2 flex items-center gap-2 rounded-2xl bg-card2 p-2 shadow-xl">
              <button className="min-h-[44px] rounded-xl bg-white/10 px-3 text-sm font-bold" onClick={() => setRest({ ...rest, end: rest.end - 15000 })}>−15</button>
              <div className="relative flex-1 overflow-hidden rounded-xl text-center">
                <motion.div className="absolute inset-y-0 left-0 bg-accent/30" animate={{ width: `${(restLeft / rest.total) * 100}%` }} transition={{ ease: "linear", duration: 1 }} />
                <div className="relative text-xs text-muted">{restLeft === 0 ? "Rest over, go!" : "Rest"}</div>
                <div className="relative text-2xl font-extrabold tabular-nums">{Math.floor(restLeft / 60)}:{String(restLeft % 60).padStart(2, "0")}</div>
              </div>
              <button className="min-h-[44px] rounded-xl bg-white/10 px-3 text-sm font-bold" onClick={() => setRest({ ...rest, end: rest.end + 15000 })}>+15</button>
              <button className="min-h-[44px] rounded-xl bg-white/10 px-3 text-sm font-bold" onClick={() => setRest(null)}>Skip</button>
            </motion.div>
          )}
        </AnimatePresence>
        <Magnetic strength={0.1}>
          <button onClick={() => setFinish(true)} className="flex min-h-[56px] w-full items-center justify-between rounded-2xl bg-accent px-5 text-lg font-bold shadow-xl active:scale-[.98]">
            <span>Finish workout</span><span className="text-sm font-semibold opacity-80"><Swap k={doneCount}>{doneCount}</Swap> sets done</span>
          </button>
        </Magnetic>
      </div>

      <Sheet open={why !== null} onClose={() => setWhy(null)} title="Why this suggestion?">
        <p className="text-sm">{why}</p>
        <p className="mt-3 text-xs text-muted">Turn suggestions off per exercise with ⋯ → Settings, or for everything in Me. Just type over it to use your own numbers.</p>
      </Sheet>
      <Sheet open={discard} onClose={() => setDiscard(false)} title="Cancel this workout?">
        <p className="mb-4 text-sm text-muted">You&apos;ve ticked {doneCount} set{doneCount === 1 ? "" : "s"}. Nothing from this session will be saved.</p>
        <HoldButton className="w-full" label="Hold to cancel workout" onConfirm={() => { setDiscard(false); update(null); }} />
        <button className="mt-2 min-h-[48px] w-full rounded-xl bg-card2 font-semibold" onClick={() => setDiscard(false)}>Keep going</button>
      </Sheet>
      <ExercisePicker open={picker} onClose={() => setPicker(false)} onPick={(e) => update({ ...active, exercises: [...active.exercises, buildExercise(state, me, e, [])] })} />
      <ExerciseSettings ex={settingsEx} open={!!settingsEx} onClose={() => setSettingsEx(null)} />
      <FinishSheet open={finish} active={active} elapsed={elapsed} onClose={() => setFinish(false)} onDone={() => update(null)} />
    </div>
  );
}

const ENERGY = ["😫", "😩", "😕", "😐", "🙂", "😊", "💪", "🔥", "🚀", "🦍"];

function FinishSheet({ open, active, elapsed, onClose, onDone }: { open: boolean; active: Active; elapsed: number; onClose: () => void; onDone: () => void }) {
  const { state, act, toast } = useApp();
  const [notes, setNotes] = useState("");
  const [energy, setEnergy] = useState(6);
  const [saveTpl, setSaveTpl] = useState(false);
  const [result, setResult] = useState<{ prs: string[]; week: ReturnType<typeof weekProgress>; wasHit: boolean } | null>(null);
  const c = useConfirm(5000);
  const anyDone = active.exercises.some((e) => e.sets.some((s) => s.done));
  const rows = active.exercises.flatMap((e, pos) =>
    e.sets.filter((s) => (anyDone ? s.done : true) && s.reps !== "" && +s.reps > 0).map((s, i) => ({ exercise_id: e.exerciseId, position: pos, set_index: i, kind: s.kind, kg: +s.kg || 0, reps: +s.reps })));

  const submit = async () => {
    // (10) Work out the result locally so "Saved" and any PRs show instantly, before the server replies.
    const tempId = active.editId ?? -Date.now();
    const w: Workout = {
      id: tempId, user_id: active.userId, name: active.name, day: active.day, started_at: active.startedAt,
      duration_min: active.editId ? null : elapsed, notes: notes || null, energy, sets: rows,
    };
    const apply = (s: State): State => ({ ...s, workouts: active.editId ? s.workouts.map((x) => (x.id === active.editId ? { ...x, ...w } : x)) : [...s.workouts, w], checkins: [...s.checkins, { user_id: active.userId, day: active.day, source: "workout" }] });
    const before = new Set(allPRs(state, active.userId).map((p) => `${p.exerciseId}|${p.type}|${p.day}`));
    const weekBefore = weekProgress(state, active.userId);
    const weekAfter = weekProgress(apply(state), active.userId);
    const newPrs = allPRs(apply(state), active.userId).filter((p) => p.workoutId === tempId && p.type === "1RM" && !before.has(`${p.exerciseId}|${p.type}|${p.day}`));
    const started = Date.now();
    try {
      await c.run(async () => {
        await act("saveWorkout", { id: active.editId ?? undefined, name: active.name, day: active.day, started_at: active.startedAt, duration_min: active.editId ? undefined : elapsed, notes, energy, sets: rows }, apply);
        if (saveTpl) {
          const items = active.exercises.map((e) => ({ exerciseId: e.exerciseId, note: e.note, superset: e.superset, sets: e.sets.filter((s) => s.reps).map((s) => ({ kind: s.kind, kg: +s.kg || 0, reps: +s.reps })) }));
          const opts = active.templateId ? state.templates.find((t) => t.id === active.templateId)?.options : undefined;
          await act("saveTemplate", { id: active.templateId ?? undefined, name: active.name, items, options: opts });
        }
      });
      const wait = Math.max(0, 750 - (Date.now() - started));
      setTimeout(() => {
        if (active.editId) { toast("Workout updated"); onDone(); return; }
        setResult({ prs: newPrs.map((p) => `${state.exercises.find((e) => e.id === p.exerciseId)?.name}: ${p.value} kg est. 1RM`), week: weekAfter, wasHit: weekBefore.hit });
      }, wait);
    } catch (e) { toast((e as Error).message); }
  };

  if (result) {
    const under = active.estimate ? active.estimate - elapsed : null;
    const goalJustHit = result.week.hit && !result.wasHit;
    return (
      <Sheet open onClose={onDone} title="Workout done">
        <motion.div initial={{ scale: 0.4, rotate: -12, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 14 }} className="text-center text-6xl">{result.prs.length ? "🏆" : "🔥"}</motion.div>
        <Reveal delay={0.1}>
          <div className="mt-2 text-center">
            <div className="text-3xl font-extrabold">Done in {Math.max(1, elapsed)} min</div>
            {under !== null && <div className="mt-1 text-sm text-muted">{under >= 0 ? `${under === 0 ? "Right on" : `${under} min under`} the ~${active.estimate} min plan` : `${-under} min over the ~${active.estimate} min plan`}</div>}
          </div>
        </Reveal>
        <Reveal delay={0.2}>
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-card p-3">
            <WeekRing done={result.week.done} goal={result.week.goal} />
            <div className="text-sm">
              <b>{goalJustHit ? "Weekly goal hit! 🎉" : result.week.hit ? "Bonus session this week 💪" : `${result.week.goal - result.week.done} more to hit this week's goal`}</b>
              <div className="text-xs text-muted">{result.week.done} of {result.week.goal} sessions this week</div>
            </div>
          </div>
        </Reveal>
        {result.prs.length > 0 && <div className="mt-3 grid gap-2">{result.prs.map((p, i) => <Reveal key={p} delay={0.3 + i * 0.12} from="left"><div className="rounded-xl bg-gold/15 p-3 text-center font-semibold text-gold">⭐ New PR · {p}</div></Reveal>)}</div>}
        <button className="mt-4 min-h-[52px] w-full rounded-2xl bg-accent font-semibold" onClick={onDone}>Nice</button>
      </Sheet>
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title="Finish workout">
      <p className="text-sm text-muted">{rows.length} set{rows.length === 1 ? "" : "s"} · {fmtKg(rows.filter((r) => r.kind !== "W").reduce((a, r) => a + r.kg * r.reps, 0))}{!anyDone && " (no sets ticked, so saving every filled set)"}</p>
      <textarea className={`${inputCls} mt-3`} rows={2} placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <div className="mt-3 text-xs text-muted">How did it feel?</div>
      <TiltSlider label="Energy" min={1} max={10} value={energy} onChange={setEnergy} format={(v) => <span className="flex items-center gap-1">{ENERGY[v - 1]} {v}/10</span>} />
      {!active.easy && <label className="mt-3 flex min-h-[52px] items-center gap-3 rounded-xl bg-card p-3 text-sm">
        <input type="checkbox" className="h-5 w-5 accent-[#2f9bff]" checked={saveTpl} onChange={(e) => setSaveTpl(e.target.checked)} />
        {active.templateId ? "Update the template with today's numbers" : "Save as a new template"}
      </label>}
      <ConfirmButton className="mt-4 w-full text-lg" state={c.state} disabled={!rows.length} idle="Save workout" done="Saved" onClick={submit} />
    </Sheet>
  );
}
