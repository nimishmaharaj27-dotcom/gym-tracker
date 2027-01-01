import { NextResponse } from "next/server";
import { db, newApiKey } from "@/lib/db";
import { checkPin, clearSession, hashPin, nzToday, sessionUser, setSession } from "@/lib/auth";
import { guessEquipment, guessMuscle, parseStrong } from "@/lib/strong";

export const dynamic = "force-dynamic";

type Body = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });
const ok = (data: object = {}) => NextResponse.json({ ok: true, ...data });
const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const KINDS = new Set(["N", "W", "F", "D"]);
const failedLogins = new Map<number, { n: number; until: number }>();

export async function POST(req: Request) {
  let body: Body;
  try { body = await req.json(); } catch { return bad("Invalid JSON"); }
  const sql = await db();
  const type = String(body.type ?? "");

  if (type === "login") {
    const userId = Number(body.userId);
    const pin = String(body.pin ?? "");
    if (!/^\d{4,8}$/.test(pin)) return bad("PIN must be 4 to 8 digits");
    const lock = failedLogins.get(userId);
    if (lock && lock.until > Date.now()) return bad("Too many tries. Wait a minute.", 429);
    const [u] = await sql`select id, pin_hash from users where id = ${userId}`;
    if (!u) return bad("Unknown user", 404);
    if (!u.pin_hash) {
      await sql`update users set pin_hash = ${hashPin(pin)} where id = ${userId}`;
    } else if (!checkPin(pin, u.pin_hash)) {
      const f = failedLogins.get(userId) ?? { n: 0, until: 0 };
      f.n++;
      if (f.n >= 5) { f.until = Date.now() + 60_000; f.n = 0; }
      failedLogins.set(userId, f);
      return bad("Wrong PIN", 401);
    }
    failedLogins.delete(userId);
    await setSession(userId);
    return ok();
  }

  if (type === "logout") { await clearSession(); return ok(); }

  const me = await sessionUser();
  if (!me) return bad("Log in first", 401);
  const [meRow] = await sql`select id from users where id = ${me}`;
  if (!meRow) { await clearSession(); return bad("Log in first", 401); }

  switch (type) {
    case "saveWorkout": {
      const day = isDay(body.day) ? body.day : nzToday();
      const sets = Array.isArray(body.sets) ? body.sets : [];
      const clean = sets
        .filter((s: Body) => Number.isInteger(s.exercise_id) && KINDS.has(s.kind) && (num(s.reps) ?? 0) >= 0)
        .map((s: Body) => ({ exercise_id: s.exercise_id, position: Number(s.position) || 0, set_index: Number(s.set_index) || 0, kind: s.kind, kg: num(s.kg) ?? 0, reps: Math.round(num(s.reps) ?? 0) }));
      if (!clean.length) return bad("Add at least one completed set");
      const id = await sql.begin(async (tx) => {
        let wid: number;
        if (body.id) {
          const [w] = await tx`update workouts set name = ${String(body.name || "Workout")}, day = ${day}, duration_min = ${num(body.duration_min)}, notes = ${body.notes ?? null}, energy = ${num(body.energy)}
            where id = ${Number(body.id)} and user_id = ${me} returning id`;
          if (!w) throw new Error("Workout not found");
          wid = w.id;
          await tx`delete from sets where workout_id = ${wid}`;
        } else {
          const [w] = await tx`insert into workouts (user_id, name, day, started_at, duration_min, notes, energy)
            values (${me}, ${String(body.name || "Workout")}, ${day}, ${body.started_at ?? new Date().toISOString()}, ${num(body.duration_min)}, ${body.notes ?? null}, ${num(body.energy)}) returning id`;
          wid = w.id;
        }
        for (const s of clean) {
          await tx`insert into sets (workout_id, exercise_id, position, set_index, kind, kg, reps) values (${wid}, ${s.exercise_id}, ${s.position}, ${s.set_index}, ${s.kind}, ${s.kg}, ${s.reps})`;
        }
        await tx`insert into checkins (user_id, day, source) values (${me}, ${day}, 'workout') on conflict do nothing`;
        return wid;
      });
      return ok({ id });
    }
    case "deleteWorkout":
      await sql`delete from workouts where id = ${Number(body.id)} and user_id = ${me}`;
      return ok();
    case "checkin": {
      const day = isDay(body.day) ? body.day : nzToday();
      await sql`insert into checkins (user_id, day, source) values (${me}, ${day}, 'manual') on conflict do nothing`;
      return ok({ day });
    }
    case "uncheckin":
      if (!isDay(body.day)) return bad("Bad day");
      await sql`delete from checkins where user_id = ${me} and day = ${body.day}`;
      return ok();
    case "bodyweight": {
      const kg = num(body.kg);
      if (!kg || kg < 20 || kg > 400) return bad("Enter a bodyweight in kg");
      const day = isDay(body.day) ? body.day : nzToday();
      await sql`insert into bodyweight (user_id, day, kg) values (${me}, ${day}, ${kg}) on conflict (user_id, day) do update set kg = excluded.kg`;
      return ok();
    }
    case "deleteBodyweight":
      await sql`delete from bodyweight where user_id = ${me} and day = ${body.day}`;
      return ok();
    case "cardio": {
      const day = isDay(body.day) ? body.day : nzToday();
      if (!body.kind) return bad("Pick a cardio type");
      await sql`insert into cardio (user_id, day, kind, minutes, km, calories) values (${me}, ${day}, ${String(body.kind)}, ${num(body.minutes)}, ${num(body.km)}, ${num(body.calories)})`;
      await sql`insert into checkins (user_id, day, source) values (${me}, ${day}, 'cardio') on conflict do nothing`;
      return ok();
    }
    case "deleteCardio":
      await sql`delete from cardio where id = ${Number(body.id)} and user_id = ${me}`;
      return ok();
    case "saveTemplate": {
      const items = Array.isArray(body.items) ? body.items : [];
      const name = String(body.name || "Template").slice(0, 80);
      const opts = body.options && typeof body.options === "object" ? body.options : null;
      if (body.id) {
        await sql`update templates set name = ${name}, items = ${sql.json(items)}, options = coalesce(${opts ? sql.json(opts) : null}, options) where id = ${Number(body.id)} and user_id = ${me}`;
        return ok({ id: Number(body.id) });
      }
      const [t] = await sql`insert into templates (user_id, name, items, options) values (${me}, ${name}, ${sql.json(items)}, ${sql.json(opts ?? {})}) returning id`;
      return ok({ id: t.id });
    }
    case "deleteTemplate":
      await sql`delete from templates where id = ${Number(body.id)} and user_id = ${me}`;
      return ok();
    case "copyTemplate": {
      const [t] = await sql`select name, items, options from templates where id = ${Number(body.id)}`;
      if (!t) return bad("Template not found", 404);
      await sql`insert into templates (user_id, name, items, options) values (${me}, ${t.name}, ${sql.json(t.items)}, ${sql.json(t.options ?? {})})`;
      return ok();
    }
    case "addExercise": {
      const name = String(body.name ?? "").trim().slice(0, 80);
      if (!name) return bad("Name the exercise");
      const [e] = await sql`insert into exercises (name, muscle, equipment) values (${name}, ${String(body.muscle || "Other")}, ${String(body.equipment || "Other")})
        on conflict (name) do update set name = excluded.name returning id`;
      return ok({ id: e.id });
    }
    case "exSetting": {
      const eid = Number(body.exercise_id);
      const repMin = Math.max(1, Math.round(num(body.rep_min) ?? 8));
      const repMax = Math.max(repMin, Math.round(num(body.rep_max) ?? 12));
      await sql`insert into exercise_settings (user_id, exercise_id, rep_min, rep_max, increment, overload_on, goal_1rm, rest_sec)
        values (${me}, ${eid}, ${repMin}, ${repMax}, ${num(body.increment)}, ${body.overload_on !== false}, ${num(body.goal_1rm)}, ${Math.round(num(body.rest_sec) ?? 120)})
        on conflict (user_id, exercise_id) do update set rep_min = excluded.rep_min, rep_max = excluded.rep_max, increment = excluded.increment,
          overload_on = excluded.overload_on, goal_1rm = excluded.goal_1rm, rest_sec = excluded.rest_sec`;
      return ok();
    }
    case "profile": {
      const name = String(body.name ?? "").trim().slice(0, 40);
      const color = /^#[0-9a-f]{6}$/i.test(body.color) ? body.color : null;
      await sql`update users set name = coalesce(nullif(${name}, ''), name), color = coalesce(${color}, color),
        overload_on = coalesce(${typeof body.overload_on === "boolean" ? body.overload_on : null}, overload_on),
        weekly_goal = coalesce(${Number.isInteger(body.weekly_goal) && body.weekly_goal >= 1 && body.weekly_goal <= 7 ? body.weekly_goal : null}, weekly_goal) where id = ${me}`;
      return ok();
    }
    case "changePin": {
      const [u] = await sql`select pin_hash from users where id = ${me}`;
      if (!checkPin(String(body.old ?? ""), u.pin_hash)) return bad("Current PIN is wrong", 401);
      if (!/^\d{4,8}$/.test(String(body.pin ?? ""))) return bad("New PIN must be 4 to 8 digits");
      await sql`update users set pin_hash = ${hashPin(String(body.pin))} where id = ${me}`;
      return ok();
    }
    case "regenKey":
      await sql`update users set api_key = ${newApiKey()} where id = ${me}`;
      return ok();
    case "addUser": {
      const name = String(body.name ?? "").trim().slice(0, 40);
      if (!name) return bad("Enter a name");
      const color = /^#[0-9a-f]{6}$/i.test(body.color) ? body.color : "#3ddc84";
      await sql`insert into users (name, color, api_key) values (${name}, ${color}, ${newApiKey()})`;
      return ok();
    }
    case "addChallenge": {
      if (!isDay(body.start_day) || !isDay(body.end_day)) return bad("Pick start and end dates");
      if (!["gym_days", "volume", "prs", "cardio_km"].includes(body.metric)) return bad("Pick a metric");
      await sql`insert into challenges (name, metric, start_day, end_day, target) values (${String(body.name || "Challenge").slice(0, 80)}, ${body.metric}, ${body.start_day}, ${body.end_day}, ${num(body.target)})`;
      return ok();
    }
    case "deleteChallenge":
      await sql`delete from challenges where id = ${Number(body.id)}`;
      return ok();
    case "react": {
      const wid = Number(body.workout_id);
      const [w] = await sql`select user_id from workouts where id = ${wid}`;
      if (!w) return bad("Workout not found", 404);
      if (w.user_id === me) return bad("You can't like your own workout");
      if (body.on) await sql`insert into reactions (user_id, workout_id) values (${me}, ${wid}) on conflict do nothing`;
      else await sql`delete from reactions where user_id = ${me} and workout_id = ${wid}`;
      return ok();
    }
    case "importStrong": {
      let parsed;
      try { parsed = parseStrong(String(body.csv ?? "")); } catch (e) { return bad((e as Error).message); }
      if (!parsed.length) return bad("No workouts found in that file");
      const existing = await sql`select to_char(day, 'YYYY-MM-DD') as day, lower(name) as name from workouts where user_id = ${me}`;
      const seen = new Set(existing.map((w) => `${w.day}|${w.name}`));
      const exRows = await sql`select id, name from exercises`;
      const exIds = new Map(exRows.map((e) => [e.name.toLowerCase(), e.id as number]));
      let added = 0, skipped = 0;
      await sql.begin(async (tx) => {
        for (const w of parsed) {
          if (seen.has(`${w.day}|${w.name.toLowerCase()}`)) { skipped++; continue; }
          const [row] = await tx`insert into workouts (user_id, name, day, started_at, duration_min, notes) values (${me}, ${w.name}, ${w.day}, ${w.startedAt}, ${w.durationMin}, ${w.notes || null}) returning id`;
          let pos = 0;
          for (const ex of w.exercises) {
            let eid = exIds.get(ex.name.toLowerCase());
            if (!eid) {
              const [e] = await tx`insert into exercises (name, muscle, equipment) values (${ex.name}, ${guessMuscle(ex.name)}, ${guessEquipment(ex.name)}) on conflict (name) do update set name = excluded.name returning id`;
              eid = e.id as number;
              exIds.set(ex.name.toLowerCase(), eid);
            }
            let i = 0;
            for (const s of ex.sets) await tx`insert into sets (workout_id, exercise_id, position, set_index, kind, kg, reps) values (${row.id}, ${eid}, ${pos}, ${i++}, ${s.kind}, ${s.kg}, ${s.reps})`;
            pos++;
          }
          await tx`insert into checkins (user_id, day, source) values (${me}, ${w.day}, 'import') on conflict do nothing`;
          added++;
        }
      });
      return ok({ added, skipped });
    }
    default:
      return bad("Unknown action");
  }
}
