import postgres from "postgres";
import { randomBytes } from "crypto";
import { QUICK_TEMPLATES, SEED_EXERCISES, SEED_TEMPLATES } from "./seed";

declare global {
  // eslint-disable-next-line no-var
  var __sql: ReturnType<typeof postgres> | undefined;
  // eslint-disable-next-line no-var
  var __schemaReady: Promise<void> | undefined;
}

function client() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  if (!global.__sql) {
    global.__sql = postgres(process.env.DATABASE_URL, {
      prepare: false, // required for Supabase transaction pooler
      max: 3,
      idle_timeout: 20,
      ssl: process.env.DATABASE_URL.includes("localhost") ? false : "require",
    });
  }
  return global.__sql;
}

export async function db() {
  const sql = client();
  if (!global.__schemaReady) global.__schemaReady = ensureSchema(sql).catch((e) => {
    global.__schemaReady = undefined;
    throw e;
  });
  await global.__schemaReady;
  return sql;
}

const SCHEMA = `
create table if not exists users (
  id serial primary key,
  name text not null,
  color text not null,
  pin_hash text,
  api_key text not null,
  overload_on boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists exercises (
  id serial primary key,
  name text not null unique,
  muscle text not null default 'Other',
  equipment text not null default 'Other'
);
create table if not exists exercise_settings (
  user_id int not null references users(id) on delete cascade,
  exercise_id int not null references exercises(id) on delete cascade,
  rep_min int not null default 8,
  rep_max int not null default 12,
  increment numeric,
  overload_on boolean not null default true,
  goal_1rm numeric,
  rest_sec int not null default 120,
  primary key (user_id, exercise_id)
);
create table if not exists templates (
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  name text not null,
  items jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create table if not exists workouts (
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  name text not null,
  day date not null,
  started_at timestamptz not null default now(),
  duration_min int,
  notes text,
  energy int
);
create table if not exists sets (
  id serial primary key,
  workout_id int not null references workouts(id) on delete cascade,
  exercise_id int not null references exercises(id),
  position int not null,
  set_index int not null,
  kind text not null default 'N',
  kg numeric not null default 0,
  reps int not null default 0
);
create index if not exists sets_workout on sets(workout_id);
create table if not exists checkins (
  user_id int not null references users(id) on delete cascade,
  day date not null,
  source text not null default 'manual',
  primary key (user_id, day)
);
create table if not exists bodyweight (
  user_id int not null references users(id) on delete cascade,
  day date not null,
  kg numeric not null,
  primary key (user_id, day)
);
create table if not exists cardio (
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  day date not null,
  kind text not null,
  minutes numeric,
  km numeric,
  calories int
);
create table if not exists challenges (
  id serial primary key,
  name text not null,
  metric text not null,
  start_day date not null,
  end_day date not null,
  target numeric
);
create table if not exists reactions (
  user_id int not null references users(id) on delete cascade,
  workout_id int not null references workouts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, workout_id)
);
alter table templates add column if not exists options jsonb not null default '{}';
alter table users add column if not exists weekly_goal int not null default 3;
create table if not exists migrations (name text primary key, ran_at timestamptz not null default now());
-- Lock tables to the server: the app talks to Postgres directly, never through Supabase's public API.
alter table users enable row level security;
alter table exercises enable row level security;
alter table exercise_settings enable row level security;
alter table templates enable row level security;
alter table workouts enable row level security;
alter table sets enable row level security;
alter table checkins enable row level security;
alter table bodyweight enable row level security;
alter table cardio enable row level security;
alter table challenges enable row level security;
alter table reactions enable row level security;
alter table migrations enable row level security;
`;

export const newApiKey = () => randomBytes(18).toString("base64url");

async function ensureSchema(sql: ReturnType<typeof postgres>) {
  // One transaction with an advisory lock, so two cold starts at once can't both seed.
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(7340021)`;
    await tx.unsafe(SCHEMA);
    await removeDuplicateSeed(tx);
    const [{ n }] = await tx`select count(*)::int as n from users`;
    if (n > 0) { await runMigrations(tx); return; }
    const [nimish] = await tx`insert into users (name, color, api_key) values ('Nimish', '#3ba7ff', ${newApiKey()}) returning id`;
    await tx`insert into users (name, color, api_key) values ('Brother', '#ff7a45', ${newApiKey()})`;
    const ids = new Map<string, number>();
    for (const e of SEED_EXERCISES) {
      const [r] = await tx`insert into exercises (name, muscle, equipment) values (${e.name}, ${e.muscle}, ${e.equipment})
        on conflict (name) do update set muscle = excluded.muscle returning id`;
      ids.set(e.name, r.id);
    }
    for (const t of SEED_TEMPLATES) {
      const items = t.exercises.map((x) => ({
        exerciseId: ids.get(x.name)!,
        note: x.note ?? "",
        sets: (x.target ?? x.last).map((s) => ({ kind: s.kind, kg: s.kg, reps: s.reps })),
      }));
      await tx`insert into templates (user_id, name, items) values (${nimish.id}, ${t.name}, ${tx.json(items)})`;
      const [w] = await tx`insert into workouts (user_id, name, day, started_at) values (${nimish.id}, ${t.name}, ${t.day}, ${t.day + "T17:00:00+13:00"}) returning id`;
      let pos = 0;
      for (const x of t.exercises) {
        let i = 0;
        for (const s of x.last) {
          await tx`insert into sets (workout_id, exercise_id, position, set_index, kind, kg, reps)
            values (${w.id}, ${ids.get(x.name)!}, ${pos}, ${i++}, ${s.kind}, ${s.kg}, ${s.reps})`;
        }
        pos++;
      }
      await tx`insert into checkins (user_id, day, source) values (${nimish.id}, ${t.day}, 'workout') on conflict do nothing`;
    }
    await runMigrations(tx);
  });
}

/**
 * Early versions could seed twice when two requests hit a fresh database together,
 * creating a second "Nimish"/"Brother" pair a moment after the first. Remove the copy
 * that was never logged into (keep the one with a PIN, else the older one).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function removeDuplicateSeed(tx: any) {
  await tx`
    delete from users d using users k
    where d.name = k.name and d.id <> k.id
      and d.name in ('Nimish', 'Brother')
      and abs(extract(epoch from d.created_at - k.created_at)) < 120
      and d.pin_hash is null
      and (k.pin_hash is not null or k.id < d.id)
      and not exists (select 1 from workouts w where w.user_id = d.id and w.started_at > d.created_at + interval '5 minutes')`;
}

/** One-time data changes, each recorded in the migrations table so it only ever runs once. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function runMigrations(tx: any) {
  const done = new Set((await tx`select name from migrations`).map((r: { name: string }) => r.name));
  const run = async (name: string, fn: () => Promise<void>) => {
    if (done.has(name)) return;
    await fn();
    await tx`insert into migrations (name) values (${name}) on conflict do nothing`;
  };
  const [nimish] = await tx`select id from users where name = 'Nimish' order by id limit 1`;

  // The 35.5 kg x 22 bench set on 12 Dec was a warm-up.
  await run("2027-01-bench-warmup", async () => {
    if (!nimish) return;
    const [bench] = await tx`select id from exercises where name = 'Bench Press (Barbell)'`;
    if (!bench) return;
    await tx`update sets set kind = 'W' where exercise_id = ${bench.id} and kind = 'N' and kg = 35.5 and reps = 22
      and workout_id in (select id from workouts where user_id = ${nimish.id} and day = '2026-12-12')`;
    const tpls = await tx`select id, items from templates where user_id = ${nimish.id}`;
    for (const t of tpls) {
      let changed = false;
      const items = (t.items as { exerciseId: number; sets: { kind: string; kg: number; reps: number }[] }[]).map((it) => {
        if (it.exerciseId !== bench.id) return it;
        return { ...it, sets: it.sets.map((s) => (s.kind === "N" && Number(s.kg) === 35.5 && s.reps === 22 ? (changed = true, { ...s, kind: "W" }) : s)) };
      });
      if (changed) await tx`update templates set items = ${tx.json(items)} where id = ${t.id}`;
    }
  });

  // Nimish's bench is always incline: give it its own exercise and move his history, templates and settings onto it.
  await run("2027-01-incline-bench", async () => {
    if (!nimish) return;
    const [flat] = await tx`select id from exercises where name = 'Bench Press (Barbell)'`;
    const [incl] = await tx`insert into exercises (name, muscle, equipment) values ('Incline Bench Press (Barbell)', 'Chest', 'Barbell')
      on conflict (name) do update set name = excluded.name returning id`;
    if (!flat) return;
    await tx`update sets set exercise_id = ${incl.id} where exercise_id = ${flat.id} and workout_id in (select id from workouts where user_id = ${nimish.id})`;
    await tx`insert into exercise_settings (user_id, exercise_id, rep_min, rep_max, increment, overload_on, goal_1rm, rest_sec)
      select user_id, ${incl.id}, rep_min, rep_max, increment, overload_on, goal_1rm, rest_sec from exercise_settings where user_id = ${nimish.id} and exercise_id = ${flat.id}
      on conflict do nothing`;
    await tx`delete from exercise_settings where user_id = ${nimish.id} and exercise_id = ${flat.id}`;
    const tpls = await tx`select id, items from templates where user_id = ${nimish.id}`;
    for (const t of tpls) {
      let changed = false;
      const items = (t.items as { exerciseId: number; note?: string }[]).map((it) => {
        if (it.exerciseId !== flat.id) return it;
        changed = true;
        return { ...it, exerciseId: incl.id, note: (it.note ?? "").trim().toLowerCase() === "incline" ? "" : it.note };
      });
      if (changed) await tx`update templates set items = ${tx.json(items)} where id = ${t.id}`;
    }
  });

  // Quick A / Quick B: short full-body workouts with supersets (about 5 to 8 hard sets per muscle per week).
  await run("2027-01-quick-templates", async () => {
    if (!nimish) return;
    const exRows = await tx`select id, name from exercises`;
    const ids = new Map<string, number>(exRows.map((e: { id: number; name: string }) => [e.name, e.id]));
    for (const q of QUICK_TEMPLATES) {
      const [exists] = await tx`select id from templates where user_id = ${nimish.id} and name = ${q.name}`;
      if (exists) continue;
      const items = q.items.filter((it) => ids.has(it.name)).map((it) => ({ exerciseId: ids.get(it.name)!, note: it.note ?? "", sets: it.sets, superset: it.superset }));
      await tx`insert into templates (user_id, name, items, options) values (${nimish.id}, ${q.name}, ${tx.json(items)}, ${tx.json(q.options)})`;
    }
  });
}
