export type Kind = "N" | "W" | "F" | "D";
export type User = { id: number; name: string; color: string; overload_on: boolean; has_pin: boolean; weekly_goal: number };
export type Exercise = { id: number; name: string; muscle: string; equipment: string };
export type ExSetting = {
  user_id: number; exercise_id: number; rep_min: number; rep_max: number;
  increment: number | null; overload_on: boolean; goal_1rm: number | null; rest_sec: number;
};
export type TemplateItem = { exerciseId: number; note: string; sets: { kind: Kind; kg: number; reps: number }[]; superset?: number };
export type TemplateOptions = { easyStart?: boolean; restSec?: number };
export type Template = { id: number; user_id: number; name: string; items: TemplateItem[]; options?: TemplateOptions };
export type WSet = { exercise_id: number; position: number; set_index: number; kind: Kind; kg: number; reps: number };
export type Workout = {
  id: number; user_id: number; name: string; day: string; started_at: string;
  duration_min: number | null; notes: string | null; energy: number | null; sets: WSet[];
};
export type Checkin = { user_id: number; day: string; source: string };
export type Bodyweight = { user_id: number; day: string; kg: number };
export type Cardio = { id: number; user_id: number; day: string; kind: string; minutes: number | null; km: number | null; calories: number | null };
export type Challenge = { id: number; name: string; metric: "gym_days" | "volume" | "prs" | "cardio_km"; start_day: string; end_day: string; target: number | null };

export type Reaction = { user_id: number; workout_id: number };

export type State = {
  me: number | null;
  apiKey: string | null;
  users: User[];
  exercises: Exercise[];
  settings: ExSetting[];
  templates: Template[];
  workouts: Workout[];
  checkins: Checkin[];
  bodyweight: Bodyweight[];
  cardio: Cardio[];
  challenges: Challenge[];
  reactions: Reaction[];
};
