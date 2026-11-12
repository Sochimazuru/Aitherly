/**
 * Buyer-panel persona dealing, adapted from founder-consumer/panel.py (`_quota`, `deal`),
 * Founder-AI repository, MIT licence, Copyright (c) 2026 Jake Schincariol.
 *
 * The source shuffles with CPython's Mersenne Twister, which a TypeScript port cannot
 * reproduce bit-for-bit. This port keeps the method (largest-remainder quotas per segment
 * and behaviour, shuffled assignment, seeded) and is tested on its PROPERTIES: exact
 * quotas, unique names up to the name pool size, determinism per seed, value ranges.
 * Simulated buyers are not customers: results are an upper bound on real demand.
 */
export class PanelError extends Error {}

export const FIRST_NAMES = [
  "Maya", "Jordan", "Priya", "Marcus", "Sofia", "Ethan", "Aisha", "Liam", "Chloe", "Daniel", "Nadia", "Owen",
  "Grace", "Ravi", "Emma", "Kenji", "Zoe", "Luca", "Hana", "Noah", "Fatima", "Caleb", "Isla", "Mateo", "Leah",
  "Omar", "Ava", "Theo", "Mei", "Jonah", "Sara", "Diego", "Ruby", "Kofi", "Nora", "Felix", "Amara", "Ben", "Lina",
  "Sam", "Aria", "Julian", "Keisha", "Marco", "Ines", "Tariq", "Elena", "Hugo", "Yara", "Callum", "Rosa", "Idris",
  "Freya", "Andre", "Leila", "Mason", "Talia", "Rohan", "Esme", "Victor", "Anya", "Kai", "Beatriz", "Declan",
  "Sana", "Jasper", "Min", "Gabriel", "Olivia", "Arjun", "Clara", "Malik", "Iris", "Wes", "Noor", "Rafael", "Ivy",
  "Dev", "Maeve", "Tomas", "Celine", "Adrian", "Lucia", "Hamza", "Poppy", "Ezra", "Sienna", "Darius", "Quinn",
  "Selin", "Rhys", "Nia", "Oscar", "Tess", "Bilal", "Jade", "Luis", "Harper", "Emil", "Kira", "Pablo", "Alma",
  "Seth", "Zara", "Nico", "Farah", "Levi", "June", "Eli", "Ana", "Yusuf", "Lena", "Cole", "Mira", "Raj", "Elle",
  "Finn", "Dana", "Sol", "Ada",
];
export const REASONS = ["price", "habit", "need", "trust", "quality", "convenience", "timing", "values", "other"] as const;

export interface Segment { name: string; share?: number; income: [number, number] }
export interface Behaviour { name: string; share?: number; how?: string }
export interface CustomerProfile {
  business: string; target: string; age?: [number, number];
  segments: Segment[]; behaviours: Behaviour[]; objections: string[]; habits?: string[];
}
export interface PersonaCard {
  id: string; name: string; age: number; segment: string; income: number; behaviour: string; behaviour_how: string; objection: string; habit: string;
}

/** Split n across items by share, exactly (largest remainder). */
export function quota(items: { share?: number }[], n: number): number[] {
  const total = items.reduce((s, it) => s + Number(it.share ?? 1), 0) || 1.0;
  const raw = items.map((it) => (n * Number(it.share ?? 1)) / total);
  const counts = raw.map((r) => Math.floor(r));
  const order = raw.map((_, i) => i).sort((a, b) => (raw[b] - counts[b]) - (raw[a] - counts[a]));
  for (const i of order.slice(0, n - counts.reduce((s, c) => s + c, 0))) counts[i] += 1;
  return counts;
}

/** mulberry32: small, fast, seedable PRNG (deterministic per seed). */
export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    random: next,
    randint: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)),
    uniform: (lo: number, hi: number) => lo + (hi - lo) * next(),
    randrange: (n: number) => Math.floor(next() * n),
    shuffle<T>(arr: T[]) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; },
  };
}

export function validateCustomer(c: CustomerProfile) {
  for (const k of ["business", "target", "segments", "behaviours", "objections"] as const) {
    const v = (c as any)[k];
    if (v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0)) throw new PanelError(`customer profile needs '${k}'`);
  }
  for (const s of c.segments) if (!s.name || !s.income || s.income.length !== 2) throw new PanelError("every segment needs a name and an income [low, high]");
  for (const b of c.behaviours) if (!b.name) throw new PanelError("every behaviour needs a name");
}

/** Deal n persona cards. Same profile + n + seed = the same cards, every time. */
export function deal(customer: CustomerProfile, n = 100, seed = 7): PersonaCard[] {
  validateCustomer(customer);
  if (n < 1) throw new PanelError("n must be at least 1");
  const r = rng(seed);
  const age = customer.age ?? [25, 45];
  const segs: Segment[] = [];
  quota(customer.segments, n).forEach((k, i) => { for (let j = 0; j < k; j++) segs.push(customer.segments[i]); });
  const behs: Behaviour[] = [];
  quota(customer.behaviours, n).forEach((k, i) => { for (let j = 0; j < k; j++) behs.push(customer.behaviours[i]); });
  r.shuffle(segs);
  r.shuffle(behs);
  let names = r.shuffle(FIRST_NAMES.slice());
  while (names.length < n) names = names.concat(FIRST_NAMES.map((x) => `${x} ${Math.floor(names.length / FIRST_NAMES.length) + 1}`));
  const habits = customer.habits ?? [];
  const cards: PersonaCard[] = [];
  for (let i = 0; i < n; i++) {
    const s = segs[i], b = behs[i];
    const [lo, hi] = s.income.map(Number);
    cards.push({
      id: `P${String(i + 1).padStart(3, "0")}`,
      name: names[i],
      age: r.randint(Math.trunc(age[0]), Math.trunc(age[1])),
      segment: s.name,
      income: Math.round(r.uniform(lo, hi) / 1000) * 1000,
      behaviour: b.name,
      behaviour_how: b.how ?? "",
      objection: customer.objections[r.randrange(customer.objections.length)],
      habit: habits.length ? habits[r.randrange(habits.length)] : "",
    });
  }
  return cards;
}

export interface PanelAnswer { buys: boolean; reason_code: string; purchases_first_month: number; segment: string; income: number; behaviour: string }

/** Tally simulated answers: buy rate overall and per segment and behaviour, top reasons. */
export function tally(answers: PanelAnswer[]) {
  const rate = (xs: PanelAnswer[]) => (xs.length ? xs.filter((a) => a.buys).length / xs.length : 0);
  const group = (key: "segment" | "behaviour" | "reason_code") => {
    const m = new Map<string, PanelAnswer[]>();
    for (const a of answers) m.set(a[key], [...(m.get(a[key]) ?? []), a]);
    return [...m.entries()].map(([k, v]) => ({ key: k, n: v.length, buy_rate: rate(v) })).sort((a, b) => b.buy_rate - a.buy_rate || b.n - a.n);
  };
  const buys = answers.filter((a) => a.buys).length;
  return {
    answered: answers.length, buys, passes: answers.length - buys, buy_rate: rate(answers),
    purchases_first_month: answers.reduce((s, a) => s + (a.buys ? a.purchases_first_month : 0), 0),
    by_segment: group("segment"), by_behaviour: group("behaviour"),
    reasons_no: group("reason_code").filter((g) => answers.some((a) => !a.buys && a.reason_code === g.key)).map((g) => ({ ...g, n: answers.filter((a) => !a.buys && a.reason_code === g.key).length })).sort((a, b) => b.n - a.n),
    caveat: "Simulated buyers. Treat the buy rate as an upper bound on real demand, not as evidence. Confirm with real customers (a pre-sale, a waitlist, a priced landing page).",
  };
}
