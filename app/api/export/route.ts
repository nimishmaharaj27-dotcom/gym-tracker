import { db } from "@/lib/db";
import { sessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const q = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// Strong-style CSV so it can be re-imported here or opened in Excel.
export async function GET() {
  const me = await sessionUser();
  if (!me) return new Response("Log in first", { status: 401 });
  const sql = await db();
  const rows = await sql`
    select to_char(w.day, 'YYYY-MM-DD') as day, w.name as workout, w.duration_min, e.name as exercise,
      s.kind, s.set_index, s.kg::float8 as kg, s.reps, w.notes
    from sets s join workouts w on w.id = s.workout_id join exercises e on e.id = s.exercise_id
    where w.user_id = ${me} order by w.day, w.id, s.position, s.set_index`;
  const out = ["Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Workout Notes"];
  const counters = new Map<string, number>();
  for (const r of rows) {
    const k = `${r.day}|${r.workout}|${r.exercise}`;
    let order: string = r.kind;
    if (r.kind === "N") { const n = (counters.get(k) ?? 0) + 1; counters.set(k, n); order = String(n); }
    out.push([r.day, r.workout, r.duration_min ? `${r.duration_min}m` : "", r.exercise, order, r.kg, r.reps, r.notes].map(q).join(","));
  }
  const [bw, cardio] = await Promise.all([
    sql`select to_char(day, 'YYYY-MM-DD') as day, kg::float8 as kg from bodyweight where user_id = ${me} order by day`,
    sql`select to_char(day, 'YYYY-MM-DD') as day, kind, minutes::float8 as minutes, km::float8 as km from cardio where user_id = ${me} order by day`,
  ]);
  if (bw.length) { out.push("", "Bodyweight Date,kg"); for (const b of bw) out.push(`${b.day},${b.kg}`); }
  if (cardio.length) { out.push("", "Cardio Date,Type,Minutes,km"); for (const c of cardio) out.push([c.day, c.kind, c.minutes, c.km].map(q).join(",")); }
  return new Response(out.join("\n"), {
    headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="gym-tracker-export.csv"` },
  });
}
