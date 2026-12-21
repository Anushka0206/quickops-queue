export const SKILLS = ["api", "ui", "data", "security"] as const;
export type Skill = (typeof SKILLS)[number];
export type Reason = "no_matching_skill" | "no_capacity";
export interface Agent { id: string; name: string; skills: Skill[]; capacityPoints: number }
export interface Request {
  id: string; title: string; priority: number; createdAt: string; skill: Skill;
  effortPoints: number; agentId: string | null; reason: Reason | null;
}
export type NewRequest = Pick<Request, "title" | "priority" | "skill" | "effortPoints">;

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Pure and deterministic: returns updated copies, never moves an existing assignment. */
export function assign(agents: Agent[], requests: Request[]): Request[] {
  const result = requests.map((r) => ({ ...r }));
  const left = new Map(agents.map((a) => [a.id, a.capacityPoints]));
  for (const r of result) if (r.agentId) left.set(r.agentId, left.get(r.agentId)! - r.effortPoints);

  const queue = result.filter((r) => !r.agentId).sort((a, b) =>
    a.priority - b.priority || Date.parse(a.createdAt) - Date.parse(b.createdAt) || cmp(a.id, b.id));

  for (const r of queue) {
    const skilled = agents.filter((a) => a.skills.includes(r.skill));
    const [best] = skilled
      .filter((a) => left.get(a.id)! >= r.effortPoints)
      .sort((a, b) => left.get(b.id)! - left.get(a.id)! || cmp(a.id, b.id));
    if (best) {
      r.agentId = best.id;
      r.reason = null;
      left.set(best.id, left.get(best.id)! - r.effortPoints);
    } else r.reason = skilled.length ? "no_capacity" : "no_matching_skill";
  }
  return result;
}

export function validate(body: unknown): { value: NewRequest } | { errors: Record<string, string> } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { errors: { body: "Send a JSON object." } };
  const { title, priority, skill, effortPoints } = body as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const t = typeof title === "string" ? title.trim() : "";
  const int = (v: unknown, max: number) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= max;
  if (t.length < 3 || t.length > 120) errors.title = "Title must be 3 to 120 characters.";
  if (!int(priority, 3)) errors.priority = "Priority must be 1, 2 or 3.";
  if (!SKILLS.includes(skill as Skill)) errors.skill = `Skill must be one of: ${SKILLS.join(", ")}.`;
  if (!int(effortPoints, 5)) errors.effortPoints = "Effort must be a whole number from 1 to 5.";
  return Object.keys(errors).length
    ? { errors }
    : { value: { title: t, priority, skill, effortPoints } as NewRequest };
}
