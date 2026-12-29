// Parses the CSV that the Strong app exports (Settings > Export Strong Data).
// Columns seen in the wild: Date, Workout Name, Duration, Exercise Name, Set Order, Weight, Reps, Distance, Seconds, Notes, Workout Notes, RPE
// Older exports use ';' as the separator, newer ones ','. Both are handled.

export type ParsedWorkout = {
  name: string;
  day: string;
  startedAt: string;
  durationMin: number | null;
  notes: string;
  exercises: { name: string; sets: { kind: "N" | "W" | "F" | "D"; kg: number; reps: number }[] }[];
};

function splitRow(line: string, sep: string) {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

function rows(text: string) {
  // join lines that are inside quotes
  const lines: string[] = [];
  let buf = "";
  for (const l of text.replace(/\r/g, "").split("\n")) {
    buf = buf ? buf + "\n" + l : l;
    if ((buf.match(/"/g)?.length ?? 0) % 2 === 0) { lines.push(buf); buf = ""; }
  }
  return lines.filter((l) => l.trim());
}

function minutes(d: string) {
  if (!d) return null;
  let m = 0;
  const h = d.match(/(\d+)\s*h/); if (h) m += +h[1] * 60;
  const mm = d.match(/(\d+)\s*m/); if (mm) m += +mm[1];
  if (!h && !mm && /^\d+$/.test(d)) m = Math.round(+d / 60);
  return m || null;
}

export function parseStrong(text: string): ParsedWorkout[] {
  const lines = rows(text);
  if (lines.length < 2) return [];
  const sep = lines[0].split(";").length > lines[0].split(",").length ? ";" : ",";
  const head = splitRow(lines[0], sep).map((h) => h.toLowerCase());
  const col = (n: string) => head.indexOf(n);
  const iDate = col("date"), iName = col("workout name"), iDur = col("duration"), iEx = col("exercise name"),
    iOrder = col("set order"), iW = col("weight"), iR = col("reps"), iWN = col("workout notes");
  if (iDate < 0 || iEx < 0) throw new Error("This doesn't look like a Strong export (missing Date / Exercise Name columns)");
  const map = new Map<string, ParsedWorkout>();
  for (const line of lines.slice(1)) {
    const r = splitRow(line, sep);
    const date = r[iDate];
    if (!date) continue;
    const key = `${date}|${r[iName]}`;
    if (!map.has(key)) {
      const day = date.slice(0, 10);
      map.set(key, {
        name: r[iName] || "Workout",
        day,
        startedAt: date.length > 10 ? date.replace(" ", "T") + "+13:00" : day + "T17:00:00+13:00",
        durationMin: minutes(r[iDur] ?? ""),
        notes: iWN >= 0 ? r[iWN] ?? "" : "",
        exercises: [],
      });
    }
    const w = map.get(key)!;
    const exName = r[iEx];
    if (!exName) continue;
    const order = (r[iOrder] ?? "").toUpperCase();
    if (order.includes("REST")) continue;
    const kind = order === "W" ? "W" : order === "F" ? "F" : order === "D" ? "D" : "N";
    const kg = parseFloat((r[iW] ?? "0").replace(",", ".")) || 0;
    const reps = parseInt(r[iR] ?? "0") || 0;
    let ex = w.exercises[w.exercises.length - 1];
    if (!ex || ex.name !== exName) {
      ex = w.exercises.find((e) => e.name === exName) ?? { name: exName, sets: [] };
      if (!w.exercises.includes(ex)) w.exercises.push(ex);
    }
    ex.sets.push({ kind, kg, reps });
  }
  return [...map.values()];
}

export function guessMuscle(name: string) {
  const n = name.toLowerCase();
  if (/(squat|leg|lunge|calf|hip|glute|deadlift|thrust|hamstring)/.test(n)) return "Legs";
  if (/(bench|chest|fly|push up|dip|pec)/.test(n)) return "Chest";
  if (/(row|pulldown|pull up|chin|lat|back)/.test(n)) return "Back";
  if (/(shoulder|lateral|overhead|delt|face pull|arnold|shrug)/.test(n)) return "Shoulders";
  if (/(curl|tricep|bicep|skull|pushdown|extension)/.test(n)) return "Arms";
  if (/(crunch|plank|ab|core|sit up|leg raise)/.test(n)) return "Core";
  if (/(run|bike|cycle|row machine|elliptical|walk|treadmill)/.test(n)) return "Cardio";
  return "Other";
}

export function guessEquipment(name: string) {
  const m = name.match(/\(([^)]+)\)\s*$/);
  return m ? m[1] : "Other";
}
