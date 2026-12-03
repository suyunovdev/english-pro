"use client";

import { useEffect, useMemo, useState } from "react";
import { Done, Shell, TaskHead, useApp } from "@/lib/app";
import { Choice, SayButton } from "@/components/Quiz";
import { XP, addXp, fetchUserWords, fetchWords, gloss, shuffle, type UserWord, type Word } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import raw from "@/content/texts.json";

type Q = { q: string; a: string[] };
type Gloss = { ru: string; uz: string };
type Text = { id: string; title: string; series?: string; ch?: number; body: string; forms: Record<string, string>; gl: Record<string, Gloss>; q: Q[] };
type Tip = { word: string; text: string | null; entry: Word | null; saved: boolean };

const TEXTS = raw as unknown as Text[];
const BENNETT = TEXTS.filter((x) => x.series).sort((a, b) => (a.ch ?? 0) - (b.ch ?? 0));
const OTHER = TEXTS.filter((x) => !x.series);

/** So‘zni normallashtirish: tinish belgilari olib tashlanadi, ’ → '. */
function clean(w: string) {
  return w.replace(/’/g, "'").replace(/[^\p{L}']/gu, "").toLowerCase();
}

function Reading() {
  const { session, lang, t } = useApp();
  const uid = session!.user.id;
  const [byWord, setByWord] = useState<Map<string, Word> | null>(null);
  const [mine, setMine] = useState<Map<number, UserWord>>(new Map());
  const [best, setBest] = useState<Map<string, string>>(new Map());
  const [err, setErr] = useState("");
  const [cur, setCur] = useState<Text | null>(null);
  const [phase, setPhase] = useState<"read" | "q" | "done">("read");
  const [k, setK] = useState(0);
  const [score, setScore] = useState(0);
  const [opts, setOpts] = useState<string[][]>([]);
  const [tip, setTip] = useState<Tip | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const [all, um, rs] = await Promise.all([
        fetchWords(),
        fetchUserWords(uid),
        supabase.from("reading_results").select("text_id,score,total").eq("user_id", uid),
      ]);
      if (rs.error) throw new Error(rs.error.message);
      setByWord(new Map(all.map((w) => [w.word, w])));
      setMine(um);
      setBest(bestMap((rs.data ?? []) as { text_id: string; score: number; total: number }[]));
    })().catch((e) => setErr(String(e.message ?? e)));
  }, [uid]);

  function bestMap(rows: { text_id: string; score: number; total: number }[]) {
    const b = new Map<string, { score: number; total: number }>();
    for (const r of rows) {
      const c = b.get(r.text_id);
      if (!c || r.score / r.total > c.score / c.total) b.set(r.text_id, r);
    }
    return new Map([...b].map(([id, v]) => [id, `${v.score} / ${v.total}`]));
  }

  function open(tx: Text) {
    stopSpeech();
    setCur(tx);
    setPhase("read");
    setK(0);
    setScore(0);
    setTip(null);
  }

  function close() {
    stopSpeech();
    setCur(null);
  }

  function stopSpeech() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  function startQuestions() {
    if (!cur) return;
    setOpts(cur.q.map((q) => shuffle(q.a)));
    setK(0);
    setScore(0);
    setPhase("q");
  }

  /** So‘zni bosilganda: asosiy lug‘atdagi bo‘lsa — uning tarjimasi, bo‘lmasa matn lug‘ati. */
  function lookup(rawTok: string) {
    if (!cur || !byWord) return;
    const w = clean(rawTok);
    if (!w) return;
    const key = cur.forms[w] ?? w;
    const entry = byWord.get(key) ?? byWord.get(w) ?? null;
    const g = cur.gl[key] ?? cur.gl[w];
    const text = entry ? gloss(entry, lang) : g ? (lang === "uz" ? g.uz : g.ru) : null;
    setTip({ word: rawTok.replace(/[^\p{L}'’-]/gu, ""), text, entry, saved: !!entry && mine.has(entry.id) });
  }

  /** Lug‘atdagi so‘zni takrorlash navbatiga qo‘shadi (darhol takrorlanadi). */
  async function addToLearn() {
    if (!tip?.entry || busy) return;
    const id = tip.entry.id;
    setBusy(true);
    try {
      if (!mine.has(id)) {
        const now = new Date().toISOString();
        const row: UserWord = { word_id: id, stage: 1, due: now, correct: 0, wrong: 0 };
        const { error } = await supabase.from("user_words").upsert({ user_id: uid, ...row, updated_at: now });
        if (error) throw new Error(error.message);
        setMine(new Map(mine).set(id, row));
      }
      setTip({ ...tip, saved: true });
    } catch (e) {
      setErr(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  }

  async function finish(s: number) {
    if (!cur) return;
    setPhase("done");
    const r = await supabase.from("reading_results").insert({ user_id: uid, text_id: cur.id, score: s, total: cur.q.length });
    if (r.error) return setErr(r.error.message);
    const prev = best.get(cur.id);
    const prevRatio = prev ? Number(prev.split(" / ")[0]) / Number(prev.split(" / ")[1]) : -1;
    if (s / cur.q.length > prevRatio) setBest(new Map(best).set(cur.id, `${s} / ${cur.q.length}`));
    await addXp(uid, XP.readText, "reading").catch((e) => setErr(String(e.message ?? e)));
  }

  if (err) return <p className="card text-[var(--bad)]">{t("error")}: {err}</p>;
  if (!byWord) return <p className="muted p-10 text-center">{t("loading")}</p>;

  if (!cur) {
    const Group = ({ title, items }: { title: string; items: Text[] }) => (
      <section className="card">
        <h2 className="mb-3 text-lg font-bold">{title}</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {items.map((tx) => (
            <button key={tx.id} onClick={() => open(tx)} className="opt">
              <span className="flex-1">
                <span className="block font-semibold">{tx.title}</span>
                <span className="muted block text-sm">
                  {t("read_q_count").replace("{n}", String(tx.q.length))}
                  {best.has(tx.id) && ` · ${t("read_best")}: ${best.get(tx.id)}`}
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>
    );
    return (
      <div className="mx-auto grid max-w-2xl gap-4">
        <h1 className="text-xl font-bold">{t("read_pick")}</h1>
        <Group title={t("read_series")} items={BENNETT} />
        <Group title={t("read_other")} items={OTHER} />
      </div>
    );
  }

  if (phase === "read") {
    const plain = cur.body.replace(/\n+/g, " ");
    return (
      <div className="mx-auto max-w-2xl">
        <button className="muted mb-3 text-sm underline" onClick={close}>{t("read_back")}</button>
        <article className="card">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="mb-1 font-serif text-3xl font-bold">{cur.title}</h1>
              {cur.series && <div className="tag mb-1 block w-fit">{t("read_series")}</div>}
            </div>
            <SayButton text={plain} />
          </div>
          <p className="muted mb-4 text-sm">{t("read_tap")}</p>
          <div className="grid gap-4 font-serif text-lg leading-relaxed">
            {cur.body.split("\n").map((p, i) => (
              <p key={i}>
                {p.split(/(\s+)/).map((tok, j) =>
                  /^\s+$/.test(tok) || !clean(tok) ? (
                    tok
                  ) : (
                    <button key={j} type="button" className="rounded px-0.5 hover:bg-[var(--bg)]" onClick={() => lookup(tok)}>
                      {tok}
                    </button>
                  ),
                )}
              </p>
            ))}
          </div>
          {tip && (
            <div className="mt-4 grid gap-2 rounded-xl bg-[var(--bg)] p-3">
              <div className="flex items-center justify-between gap-3">
                <span>
                  <b className="font-serif">{tip.word}</b> — {tip.text ?? t("read_no_gloss")}
                </span>
                <SayButton text={tip.word} />
              </div>
              {tip.entry ? (
                tip.saved ? (
                  <span className="text-sm text-[var(--muted)]">{t("read_added")}</span>
                ) : (
                  <button className="btn w-fit" disabled={busy} onClick={addToLearn}>{t("read_add")}</button>
                )
              ) : (
                <span className="text-sm text-[var(--muted)]">{t("read_not_in_list")}</span>
              )}
            </div>
          )}
        </article>
        <button className="btn mt-4 w-full" disabled={!cur.q.length} onClick={startQuestions}>{t("read_to_questions")}</button>
      </div>
    );
  }

  if (phase === "done") {
    return (
      <>
        <Done xp={XP.readText} score={score} total={cur.q.length} />
        <p className="mt-3 text-center">
          <button className="muted underline" onClick={close}>{t("read_back")}</button>
        </p>
      </>
    );
  }

  const q = cur.q[k];
  const options = opts[k] ?? q.a;
  return (
    <>
      <TaskHead title={cur.title} step={k + 1} total={cur.q.length} />
      <div className="mx-auto max-w-2xl">
        <Choice
          key={`${cur.id}-${k}`}
          prompt={q.q}
          body={<></>}
          options={options}
          correct={options.indexOf(q.a[0])}
          onDone={(ok) => {
            const s = score + (ok ? 1 : 0);
            setScore(s);
            if (k + 1 >= cur.q.length) void finish(s);
            else setK(k + 1);
          }}
        />
      </div>
    </>
  );
}

export default function Page() {
  return (
    <Shell>
      <Reading />
    </Shell>
  );
}
