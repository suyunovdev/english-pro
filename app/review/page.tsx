"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Done, Shell, TaskHead, useApp } from "@/lib/app";
import { Choice, Sentence } from "@/components/Quiz";
import { XP, addXp, fetchUserWords, fetchWords, makeOptions, saveAnswer, type UserWord, type Word } from "@/lib/data";

const REVIEW_SIZE = 10;

function Review() {
  const { session, lang, t } = useApp();
  const uid = session!.user.id;
  const [all, setAll] = useState<Word[]>([]);
  const [queue, setQueue] = useState<{ w: Word; uw: UserWord }[] | null>(null);
  const [step, setStep] = useState(0);
  const [score, setScore] = useState(0);
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const [words, mine] = await Promise.all([fetchWords(), fetchUserWords(uid)]);
      const now = Date.now();
      const due = words
        .map((w) => ({ w, uw: mine.get(w.id) }))
        .filter((x): x is { w: Word; uw: UserWord } => !!x.uw && x.uw.stage >= 1 && new Date(x.uw.due).getTime() <= now)
        .sort((a, b) => new Date(a.uw.due).getTime() - new Date(b.uw.due).getTime())
        .slice(0, REVIEW_SIZE);
      setAll(words);
      setQueue(due);
    })().catch((e) => setErr(String(e.message ?? e)));
  }, [uid]);

  const cur = queue && step < queue.length ? queue[step] : null;
  const q = useMemo(() => (cur ? makeOptions(cur.w, all, lang) : null), [cur, all, lang]);

  async function answer(ok: boolean) {
    if (!cur || !queue) return;
    try {
      await saveAnswer(uid, cur.w.id, cur.uw, ok);
      setScore(score + (ok ? 1 : 0));
      if (step + 1 === queue.length) await addXp(uid, queue.length * XP.reviewWord, "review");
      setStep(step + 1);
    } catch (e) {
      setErr(String((e as Error).message ?? e));
    }
  }

  if (err) return <p className="card mt-6 text-[var(--bad)]">{t("error")}: {err}</p>;
  if (!queue) return <p className="muted p-10 text-center">{t("loading")}</p>;
  if (!queue.length) {
    return (
      <div className="card mx-auto mt-10 max-w-md text-center">
        <p className="mb-4">{t("nothing_due")}</p>
        <Link href="/" className="btn w-full">{t("back_home")}</Link>
      </div>
    );
  }
  if (!cur || !q) return <Done xp={queue.length * XP.reviewWord} score={score} total={queue.length} />;

  return (
    <>
      <TaskHead title={t("plan_review")} step={step + 1} total={queue.length} />
      <Choice
        key={cur.w.id}
        prompt={t("what_means")}
        body={<Sentence text={cur.w.example || `*${cur.w.word}*`} />}
        say={cur.w.example || cur.w.word}
        options={q.options}
        correct={q.correct}
        onDone={answer}
      />
    </>
  );
}

export default function ReviewPage() {
  return (
    <Shell focus>
      <Review />
    </Shell>
  );
}
