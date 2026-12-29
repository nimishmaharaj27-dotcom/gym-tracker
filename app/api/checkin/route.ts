import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { nzToday } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Used by the iPhone Shortcuts "Arrive at gym" automation.
// POST /api/checkin  with header  Authorization: Bearer <your key>
async function handle(req: Request) {
  const url = new URL(req.url);
  let key = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || url.searchParams.get("key") || "";
  if (!key && req.method === "POST") {
    try { key = String((await req.json()).key ?? ""); } catch { /* no body */ }
  }
  if (!key) return NextResponse.json({ error: "Missing key" }, { status: 401 });
  const sql = await db();
  const [u] = await sql`select id, name from users where api_key = ${key}`;
  if (!u) return NextResponse.json({ error: "Invalid key" }, { status: 401 });
  const day = nzToday();
  const r = await sql`insert into checkins (user_id, day, source) values (${u.id}, ${day}, 'shortcut') on conflict do nothing returning day`;
  const [{ n }] = await sql`select count(*)::int as n from checkins where user_id = ${u.id} and date_trunc('month', day) = date_trunc('month', ${day}::date)`;
  return NextResponse.json({
    ok: true,
    day,
    new: r.length > 0,
    message: r.length ? `Checked in, ${u.name}! Gym day ${n} this month.` : `Already checked in today. ${n} gym days this month.`,
  });
}

export const POST = handle;
export const GET = handle;
