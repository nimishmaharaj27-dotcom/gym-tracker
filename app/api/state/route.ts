import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sessionUser } from "@/lib/auth";
import type { State } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sql = await db();
    const me = await sessionUser();
    const [users, exercises, settings, templates, workouts, sets, checkins, bodyweight, cardio, challenges, reactions] = await Promise.all([
      sql`select id, name, color, overload_on, weekly_goal, (pin_hash is not null) as has_pin from users order by id`,
      sql`select id, name, muscle, equipment from exercises order by name`,
      sql`select user_id, exercise_id, rep_min, rep_max, increment::float8 as increment, overload_on, goal_1rm::float8 as goal_1rm, rest_sec from exercise_settings`,
      sql`select id, user_id, name, items, options from templates order by id`,
      sql`select id, user_id, name, to_char(day, 'YYYY-MM-DD') as day, started_at, duration_min, notes, energy from workouts order by day, started_at`,
      sql`select workout_id, exercise_id, position, set_index, kind, kg::float8 as kg, reps from sets order by workout_id, position, set_index`,
      sql`select user_id, to_char(day, 'YYYY-MM-DD') as day, source from checkins order by day`,
      sql`select user_id, to_char(day, 'YYYY-MM-DD') as day, kg::float8 as kg from bodyweight order by day`,
      sql`select id, user_id, to_char(day, 'YYYY-MM-DD') as day, kind, minutes::float8 as minutes, km::float8 as km, calories from cardio order by day`,
      sql`select id, name, metric, to_char(start_day, 'YYYY-MM-DD') as start_day, to_char(end_day, 'YYYY-MM-DD') as end_day, target::float8 as target from challenges order by start_day desc`,
      sql`select user_id, workout_id from reactions`,
    ]);
    const byWorkout = new Map<number, unknown[]>();
    for (const s of sets) {
      const { workout_id, ...rest } = s;
      if (!byWorkout.has(workout_id)) byWorkout.set(workout_id, []);
      byWorkout.get(workout_id)!.push(rest);
    }
    let apiKey: string | null = null;
    if (me) {
      const [u] = await sql`select api_key from users where id = ${me}`;
      apiKey = u?.api_key ?? null;
    }
    const state = {
      me: users.some((u) => u.id === me) ? me : null,
      apiKey,
      users,
      exercises,
      settings,
      templates,
      workouts: workouts.map((w) => ({ ...w, sets: byWorkout.get(w.id) ?? [] })),
      checkins,
      bodyweight,
      cardio,
      challenges,
      reactions,
    } as unknown as State;
    return NextResponse.json(state, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
