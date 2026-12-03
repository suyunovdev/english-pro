"use client";

import { useEffect, useState } from "react";
import { Done, Shell, TaskHead, useApp } from "@/lib/app";
import { Choice } from "@/components/Quiz";
import { XP, addXp } from "@/lib/data";
import { supabase } from "@/lib/supabase";

type Topic = { id: number; ord: number; level: string; title_uz: string; title_ru: string; explain_uz: string; explain_ru: string };
type Question = { id: number; prompt: string; options: string[]; answer: number; explain_uz: string; explain_ru: string };

function Grammar() {
  const { session, lang, t } = useApp();
  const uid = session!.user.id;
  const [topics, setTopics] = useState<Topic[] | null>(null);
  const [best, setBest] = useState<Map<number, string>>(new Map());
  const [topic, setTopic] = useState<Topic | null>(null);
  const [qs, setQs] = useState<Question[] | null>(null);
  const [step, setStep] = useState(-1); // -1 — qoida, 0..n-1 — savollar, n — yakun
  const [score, setScore] = useState(0);
  const [err, setErr] = useState("");

  async function loadList() {
    const [tp, rs] = await Promise.all([
      supabase.from("grammar_topics").select("*").order("ord"),
      supabase.from("grammar_results").select("topic_id,score,total").eq("user_id", uid),
    ]);
    if (tp.error) throw new Error(tp.error.message);
    const b = new Map<number, { score: number; total: number }>();
    for (const r of (rs.data ?? []) as { topic_id: number; score: number; total: number }[]) {
      const cur = b.get(r.topic_id);
      if (!cur || r.score / r.total > cur.score / cur.total) b.set(r.topic_id, r);
    }
    setBest(new Map([...b].map(([k, v]) => [k, `${v.score} / ${v.total}`])));
    setTopics(tp.data as Topic[]);
  }

  useEffect(() => {
    loadList().catch((e) => setErr(String(e.message ?? e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  async function open(tp: Topic) {
    setTopic(tp);
    setQs(null);
    setStep(-1);
    setScore(0);
    const { data, error } = await supabase.from("grammar_questions").select("*").eq("topic_id", tp.id).order("ord");
    if (error) setErr(error.message);
    else setQs(data as Question[]);
  }

  async function answer(ok: boolean) {
    if (!topic || !qs) return;
    const s = score + (ok ? 1 : 0);
    setScore(s);
    if (step + 1 === qs.length) {
      const r = await supabase.from("grammar_results").insert({ user_id: uid, topic_id: topic.id, score: s, total: qs.length });
      if (r.error) return setErr(r.error.message);
      await addXp(uid, XP.grammarQuiz, "grammar").catch((e) => setErr(String(e.message ?? e)));
    }
    setStep(step + 1);
  }

  if (err) return <p className="card text-[var(--bad)]">{t("error")}: {err}</p>;
  if (!topics) return <p className="muted p-10 text-center">{t("loading")}</p>;

  if (!topic) {
    return (
      <section className="card">
        <h1 className="mb-3 text-xl font-bold">{t("grammar_pick")}</h1>
        <div className="grid gap-2 sm:grid-cols-2">
          {topics.map((tp) => (
            <button key={tp.id} onClick={() => open(tp)} className="opt">
              <span className="num">{tp.ord}</span>
              <span className="flex-1">
                <span className="block font-semibold">{lang === "uz" ? tp.title_uz : tp.title_ru}</span>
                <span className="muted block text-sm">
                  {tp.level}{best.has(tp.id) && ` · ${t("best")}: ${best.get(tp.id)}`}
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>
    );
  }

  const title = lang === "uz" ? topic.title_uz : topic.title_ru;
  if (!qs) return <p className="muted p-10 text-center">{t("loading")}</p>;

  if (step === -1) {
    return (
      <section className="card mx-auto max-w-2xl">
        <button className="muted mb-2 text-sm underline" onClick={() => { setTopic(null); void loadList(); }}>← {t("grammar_pick")}</button>
        <div className="tag mb-2 block w-fit">{t("grammar_rule")} · {topic.level}</div>
        <h1 className="mb-3 text-2xl font-bold">{title}</h1>
        <div className="grid gap-2 leading-relaxed">
          {(lang === "uz" ? topic.explain_uz : topic.explain_ru).split("\n").map((p, i) => <p key={i}>{p}</p>)}
        </div>
        <button className="btn mt-5 w-full" disabled={!qs.length} onClick={() => setStep(0)}>{t("grammar_quiz")}</button>
      </section>
    );
  }

  if (step >= qs.length) {
    return (
      <>
        <Done xp={XP.grammarQuiz} score={score} total={qs.length} />
        <p className="mt-3 text-center">
          <button className="muted underline" onClick={() => { setTopic(null); void loadList(); }}>← {t("grammar_pick")}</button>
        </p>
      </>
    );
  }

  const q = qs[step];
  return (
    <>
      <TaskHead title={title} step={step + 1} total={qs.length} />
      <Choice
        key={q.id}
        prompt={title}
        body={q.prompt}
        options={q.options}
        correct={q.answer}
        explain={lang === "uz" ? q.explain_uz : q.explain_ru}
        allowUnknown={false}
        onDone={answer}
      />
    </>
  );
}

export default function GrammarPage() {
  return (
    <Shell>
      <Grammar />
    </Shell>
  );
}
