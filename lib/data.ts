import { supabase } from "./supabase";
import type { Lang } from "./i18n";

export type Word = { id: number; word: string; rank: number; pos: string; level: string; uz: string; ru: string; example: string; example2: string };
export type UserWord = { word_id: number; stage: number; due: string; correct: number; wrong: number };
export type XpKind = "lesson" | "review" | "grammar" | "listening" | "test" | "reading";

/** XP narxlari: 1 XP ≈ 1 daqiqa diqqatli ish. */
export const XP = { lessonWord: 1, reviewWord: 0.3, grammarQuiz: 3, listeningWord: 0.3, test: 3, readText: 2 };

/** Intervalli takrorlash bosqichlari (kun). 0-bosqich — hali o‘rganilmagan. */
export const INTERVALS = [0, 1, 3, 7, 16, 35, 90];
const DAY = 86_400_000;

let wordsCache: Word[] | null = null;

/** Supabase bir so‘rovda 1000 qatordan ortiq bermaydi — sahifalab o‘qiymiz. */
async function paged<T>(run: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await run(from, from + 999);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

export async function fetchWords(force = false): Promise<Word[]> {
  if (wordsCache && !force) return wordsCache;
  wordsCache = await paged<Word>((a, b) => supabase.from("words").select("*").order("rank").order("id").range(a, b));
  return wordsCache;
}

export async function fetchUserWords(uid: string): Promise<Map<number, UserWord>> {
  const rows = await paged<UserWord>((a, b) =>
    supabase.from("user_words").select("word_id,stage,due,correct,wrong").eq("user_id", uid).order("word_id").range(a, b),
  );
  return new Map(rows.map((r) => [r.word_id, r]));
}

export function nextState(prev: UserWord | undefined, ok: boolean): { stage: number; due: string } {
  const stage = ok ? Math.min((prev?.stage ?? 0) + 1, 6) : 1;
  const wait = ok ? INTERVALS[stage] * DAY : 10 * 60 * 1000; // xato bo‘lsa — 10 daqiqadan keyin qayta
  return { stage, due: new Date(Date.now() + wait).toISOString() };
}

export async function saveAnswer(uid: string, wordId: number, prev: UserWord | undefined, ok: boolean) {
  const s = nextState(prev, ok);
  const { error } = await supabase.from("user_words").upsert({
    user_id: uid,
    word_id: wordId,
    stage: s.stage,
    due: s.due,
    correct: (prev?.correct ?? 0) + (ok ? 1 : 0),
    wrong: (prev?.wrong ?? 0) + (ok ? 0 : 1),
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export async function addXp(uid: string, amount: number, kind: XpKind) {
  const a = Math.round(Math.min(amount, 20) * 100) / 100;
  if (a <= 0) return;
  const { error } = await supabase.from("xp_events").insert({ user_id: uid, amount: a, kind });
  if (error) throw new Error(error.message);
}

export const gloss = (w: Word, lang: Lang) => (lang === "uz" ? w.uz : w.ru);

export function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/** Tarjima variantlari: avval shu turkumdagi va chastotasi yaqin so‘zlardan. */
export function makeOptions(target: Word, pool: Word[], lang: Lang, n = 4): { options: string[]; correct: number } {
  const right = gloss(target, lang);
  const near = (w: Word) => Math.abs(w.rank - target.rank);
  const others = pool.filter((w) => w.id !== target.id && gloss(w, lang) !== right);
  const same = shuffle(others.filter((w) => w.pos === target.pos).sort((a, b) => near(a) - near(b)).slice(0, 12));
  const rest = shuffle(others.filter((w) => w.pos !== target.pos));
  const picked: string[] = [];
  for (const w of [...same, ...rest]) {
    const g = gloss(w, lang);
    if (!picked.includes(g)) picked.push(g);
    if (picked.length === n - 1) break;
  }
  const options = shuffle([right, ...picked]);
  return { options, correct: options.indexOf(right) };
}

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

export function speak(text: string) {
  if (!canSpeak()) return;
  const u = new SpeechSynthesisUtterance(text.replace(/\*/g, ""));
  u.lang = "en-US";
  u.rate = 0.9;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

/** Toshkent vaqti bo‘yicha kun kaliti (YYYY-MM-DD). */
export function dayKey(d: Date | string): string {
  return new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Tashkent" });
}

/** Ketma-ket kunlar: kuniga kamida 5 XP; bugun hali bajarilmagan bo‘lsa, kechagi kundan sanaladi. */
export function streakOf(xpByDay: Map<string, number>, min = 5): number {
  let n = 0;
  const d = new Date();
  if ((xpByDay.get(dayKey(d)) ?? 0) < min) d.setTime(d.getTime() - DAY);
  while ((xpByDay.get(dayKey(d)) ?? 0) >= min) {
    n++;
    d.setTime(d.getTime() - DAY);
  }
  return n;
}
