export type SeedSet = { kind: "N" | "W" | "F" | "D"; kg: number; reps: number };
const s = (kg: number, reps: number, kind: SeedSet["kind"] = "N"): SeedSet => ({ kind, kg, reps });

export const SEED_EXERCISES: { name: string; muscle: string; equipment: string }[] = [
  // Nimish's exercises
  { name: "Lat Pulldown - Wide Grip (Cable)", muscle: "Back", equipment: "Cable" },
  { name: "Lat Pulldown - Underhand (Cable)", muscle: "Back", equipment: "Cable" },
  { name: "Seated Row (Cable)", muscle: "Back", equipment: "Cable" },
  { name: "Preacher Curl (Machine)", muscle: "Arms", equipment: "Machine" },
  { name: "Hammer Curl (Dumbbell)", muscle: "Arms", equipment: "Dumbbell" },
  { name: "Bicep Curl (Barbell)", muscle: "Arms", equipment: "Barbell" },
  { name: "Incline Bench Press (Barbell)", muscle: "Chest", equipment: "Barbell" },
  { name: "Lateral Raise (Cable)", muscle: "Shoulders", equipment: "Cable" },
  { name: "Chest Fly (Band)", muscle: "Chest", equipment: "Band" },
  { name: "Shoulder Press (Machine)", muscle: "Shoulders", equipment: "Machine" },
  { name: "Leg Extension (Machine)", muscle: "Legs", equipment: "Machine" },
  { name: "Seated Leg Curl (Machine)", muscle: "Legs", equipment: "Machine" },
  { name: "Hip Adductor (Machine)", muscle: "Legs", equipment: "Machine" },
  { name: "Hip Abductor (Machine)", muscle: "Legs", equipment: "Machine" },
  { name: "Triceps Extension (Machine)", muscle: "Arms", equipment: "Machine" },
  // Library
  { name: "Bench Press (Barbell)", muscle: "Chest", equipment: "Barbell" },
  { name: "Squat (Barbell)", muscle: "Legs", equipment: "Barbell" },
  { name: "Deadlift (Barbell)", muscle: "Back", equipment: "Barbell" },
  { name: "Romanian Deadlift (Barbell)", muscle: "Legs", equipment: "Barbell" },
  { name: "Leg Press (Machine)", muscle: "Legs", equipment: "Machine" },
  { name: "Lunge (Dumbbell)", muscle: "Legs", equipment: "Dumbbell" },
  { name: "Calf Raise (Machine)", muscle: "Legs", equipment: "Machine" },
  { name: "Hip Thrust (Barbell)", muscle: "Legs", equipment: "Barbell" },
  { name: "Incline Bench Press (Dumbbell)", muscle: "Chest", equipment: "Dumbbell" },
  { name: "Bench Press (Dumbbell)", muscle: "Chest", equipment: "Dumbbell" },
  { name: "Chest Press (Machine)", muscle: "Chest", equipment: "Machine" },
  { name: "Cable Crossover (Cable)", muscle: "Chest", equipment: "Cable" },
  { name: "Push Up", muscle: "Chest", equipment: "Bodyweight" },
  { name: "Pull Up", muscle: "Back", equipment: "Bodyweight" },
  { name: "Bent Over Row (Barbell)", muscle: "Back", equipment: "Barbell" },
  { name: "Single Arm Row (Dumbbell)", muscle: "Back", equipment: "Dumbbell" },
  { name: "Face Pull (Cable)", muscle: "Shoulders", equipment: "Cable" },
  { name: "Overhead Press (Barbell)", muscle: "Shoulders", equipment: "Barbell" },
  { name: "Shoulder Press (Dumbbell)", muscle: "Shoulders", equipment: "Dumbbell" },
  { name: "Lateral Raise (Dumbbell)", muscle: "Shoulders", equipment: "Dumbbell" },
  { name: "Rear Delt Fly (Machine)", muscle: "Shoulders", equipment: "Machine" },
  { name: "Triceps Pushdown (Cable)", muscle: "Arms", equipment: "Cable" },
  { name: "Skullcrusher (Barbell)", muscle: "Arms", equipment: "Barbell" },
  { name: "Bicep Curl (Dumbbell)", muscle: "Arms", equipment: "Dumbbell" },
  { name: "Bicep Curl (Cable)", muscle: "Arms", equipment: "Cable" },
  { name: "Plank", muscle: "Core", equipment: "Bodyweight" },
  { name: "Cable Crunch (Cable)", muscle: "Core", equipment: "Cable" },
  { name: "Hanging Leg Raise", muscle: "Core", equipment: "Bodyweight" },
];

type SeedEx = { name: string; note?: string; last: SeedSet[]; target?: SeedSet[] };

export const SEED_TEMPLATES: { name: string; day: string; exercises: SeedEx[] }[] = [
  {
    name: "Back Bicep",
    day: "2026-12-11",
    exercises: [
      { name: "Lat Pulldown - Wide Grip (Cable)", last: [s(77.5, 11), s(87.5, 6), s(77.5, 8), s(75, 5)] },
      { name: "Lat Pulldown - Underhand (Cable)", note: "Close grip pulldown (two hands)", last: [s(20, 10), s(30, 5), s(20, 10)] },
      { name: "Seated Row (Cable)", last: [s(70, 10), s(70, 8), s(70, 8)] },
      { name: "Preacher Curl (Machine)", last: [s(17, 8), s(35, 10), s(35, 7, "F"), s(20, 6, "F")] },
      { name: "Hammer Curl (Dumbbell)", note: "Two hands combined", last: [s(24, 6), s(24, 8)] },
      { name: "Bicep Curl (Barbell)", last: [s(35, 8), s(35, 8)] },
    ],
  },
  {
    name: "Chest and Triceps",
    day: "2026-12-12",
    exercises: [
      { name: "Incline Bench Press (Barbell)", last: [s(35.5, 22, "W"), s(80.5, 2), s(55.5, 5, "F"), s(45.5, 8, "F")] },
      { name: "Lateral Raise (Cable)", last: [s(30, 7), s(25, 10), s(25, 10)] },
      { name: "Chest Fly (Band)", note: "Weight is band resistance (+kg)", last: [s(50, 8, "W"), s(65, 8), s(65, 6, "F")] },
      { name: "Shoulder Press (Machine)", last: [s(25, 10), s(45, 6), s(40, 8)] },
    ],
  },
  {
    name: "Legs",
    day: "2026-12-09",
    exercises: [
      { name: "Leg Extension (Machine)", last: [s(65, 10), s(80, 10), s(100, 10)] },
      { name: "Seated Leg Curl (Machine)", last: [s(50, 10), s(75, 10), s(75, 10)], target: [s(65, 10), s(65, 10), s(65, 10)] },
      { name: "Hip Adductor (Machine)", last: [s(65, 10), s(75, 10), s(75, 10)] },
      { name: "Hip Abductor (Machine)", last: [s(75, 10), s(85, 10), s(85, 10)] },
      { name: "Triceps Extension (Machine)", last: [s(22.5, 12), s(25, 8), s(25, 7, "F")], target: [s(25, 8), s(25, 8), s(25, 8)] },
    ],
  },
];

/** Quick full-body templates: 2 hard sets per exercise, antagonist supersets, 90 s rest, easy 1-set start for 2 weeks. */
type QuickItem = { name: string; note?: string; superset?: number; sets: SeedSet[] };
export const QUICK_TEMPLATES: { name: string; options: { easyStart: boolean; restSec: number }; items: QuickItem[] }[] = [
  {
    name: "Quick A",
    options: { easyStart: true, restSec: 90 },
    items: [
      { name: "Incline Bench Press (Barbell)", sets: [s(35.5, 12, "W"), s(55.5, 8), s(50, 8)] },
      { name: "Lat Pulldown - Wide Grip (Cable)", sets: [s(77.5, 10), s(77.5, 10)] },
      { name: "Leg Extension (Machine)", superset: 1, sets: [s(80, 10), s(80, 10)] },
      { name: "Seated Leg Curl (Machine)", superset: 1, sets: [s(65, 10), s(65, 10)] },
      { name: "Lateral Raise (Cable)", superset: 2, sets: [s(25, 10), s(25, 10)] },
      { name: "Preacher Curl (Machine)", superset: 2, sets: [s(35, 10), s(35, 10)] },
    ],
  },
  {
    name: "Quick B",
    options: { easyStart: true, restSec: 90 },
    items: [
      { name: "Leg Press (Machine)", note: "New: pick a weight you can do for 10 to 12", sets: [s(40, 10, "W"), s(80, 10), s(80, 10)] },
      { name: "Seated Row (Cable)", superset: 1, sets: [s(70, 10), s(70, 10)] },
      { name: "Shoulder Press (Machine)", superset: 1, sets: [s(40, 8), s(40, 8)] },
      { name: "Chest Fly (Band)", superset: 2, note: "Weight is band resistance (+kg)", sets: [s(65, 8), s(65, 8)] },
      { name: "Triceps Extension (Machine)", superset: 2, sets: [s(25, 8), s(25, 8)] },
      { name: "Hip Adductor (Machine)", superset: 3, sets: [s(75, 10), s(75, 10)] },
      { name: "Hip Abductor (Machine)", superset: 3, sets: [s(85, 10), s(85, 10)] },
    ],
  },
];
