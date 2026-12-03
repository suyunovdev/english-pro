"use client";

import { useMemo, useState } from "react";
import { Shell, TaskHead, useApp } from "@/lib/app";
import { Choice } from "@/components/Quiz";
import { shuffle } from "@/lib/data";
import raw from "@/content/texts.json";

type Q = { q: string; a: string[] };
type Gloss = { ru: string; uz: string };
type Text = { id: string; title: string; series?: string; ch?: number; body: string; forms: Record<string, string>; gl: Record<string, Gloss>; q: Q[] };

const TEXTS = raw as unknown as Text[];
const BENNETT = TEXTS.filter((x) => x.series).sort((a, b) => (a.ch ?? 0) - (b.ch ?? 0));
const OTHER = TEXTS.filter((x) => !x.series);

/** So‘zni normallashtirish: tinish belgilari olib tashlanadi, ’ → '. */
function clean(w: string) {
  return w.replace(/’/g, "'").replace(/[^\p{L}']/gu, "").toLowerCase();
}

function Reading() {
  const { lang, t } = useApp();
  const [cur, setCur] = useState<Text | null>(null);
  const [phase, setPhase] = useState<"read" | "q" | "done">("read");
  const [k, setK] = useState(0);
  const [score, setScore] = useState(0);
  const [opts, setOpts] = useState<string[][]>([]);
  const [tip, setTip] = useState<{ word: string; gloss: string | null } | null>(null);

  const paragraphs = useMemo(() => (cur ? cur.body.split("\n") : []), [cur]);

  function open(tx: Text) {
    setCur(tx);
    setPhase("read");
    setK(0);
    setScore(0);
    setTip(null);
  }

  function startQuestions() {
    if (!cur) return;
    setOpts(cur.q.map((q) => shuffle(q.a)));
    setK(0);
    setScore(0);
    setPhase("q");
  }

  function tapWord(raw: string) {
    if (!cur) return;
    const w = clean(raw);
    if (!w) return;
    const lemma = cur.forms[w] ?? w;
    const g = cur.gl[lemma] ?? cur.gl[w];
    setTip({ word: raw.replace(/[^\p{L}'’-]/gu, ""), gloss: g ? (lang === "uz" ? g.uz : g.ru) : null });
  }

  if (!cur) {
    const Group = ({ title, items }: { title: string; items: Text[] }) => (
      <section className="card">
        <h2 className="mb-3 text-lg font-bold">{title}</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {items.map((tx) => (
            <button key={tx.id} onClick={() => open(tx)} className="opt">
              <span className="flex-1">
                <span className="block font-semibold">{tx.title}</span>
                <span className="muted block text-sm">{tx.q.length} ta savol</span>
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
    return (
      <div className="mx-auto max-w-2xl">
        <button className="muted mb-3 text-sm underline" onClick={() => setCur(null)}>{t("read_back")}</button>
        <article className="card">
          <h1 className="mb-1 font-serif text-3xl font-bold">{cur.title}</h1>
          {cur.series && <div className="tag mb-3 block w-fit">{t("read_series")}</div>}
          <p className="muted mb-4 text-sm">{t("read_tap")}</p>
          <div className="grid gap-4 font-serif text-lg leading-relaxed">
            {paragraphs.map((p, i) => (
              <p key={i}>
                {p.split(/(\s+)/).map((tok, j) =>
                  /^\s+$/.test(tok) || !clean(tok) ? (
                    tok
                  ) : (
                    <button key={j} type="button" className="rounded px-0.5 hover:bg-[var(--bg)]" onClick={() => tapWord(tok)}>
                      {tok}
                    </button>
                  ),
                )}
              </p>
            ))}
          </div>
          {tip && (
            <div className="mt-4 rounded-xl bg-[var(--bg)] p-3">
              <b className="font-serif">{tip.word}</b> — {tip.gloss ?? t("read_no_gloss")}
            </div>
          )}
        </article>
        <button className="btn mt-4 w-full" disabled={!cur.q.length} onClick={startQuestions}>{t("read_to_questions")}</button>
      </div>
    );
  }

  if (phase === "done") {
    return (
      <div className="card mx-auto mt-10 max-w-md text-center">
        <div className="mb-2 text-4xl">🎉</div>
        <h2 className="text-2xl font-bold">{t("read_result")}</h2>
        <p className="mt-2 text-lg">{t("score")}: <b>{score}</b> / {cur.q.length}</p>
        <button className="btn mt-5 w-full" onClick={() => setCur(null)}>{t("read_back")}</button>
      </div>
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
            if (k + 1 >= cur.q.length) {
              setScore(s);
              setPhase("done");
            } else setK(k + 1);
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
