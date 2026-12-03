"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Done, Shell, TaskHead, useApp } from "@/lib/app";
import { Choice, SayButton, Sentence } from "@/components/Quiz";
import { XP, addXp, fetchUserWords, fetchWords, gloss, makeOptions, saveAnswer, shuffle, speak, type Word } from "@/lib/data";

const LESSON_SIZE = 5;

function Lesson() {
  const { session, lang, t } = useApp();
  const uid = session!.user.id;
  const [all, setAll] = useState<Word[]>([]);
  const [batch, setBatch] = useState<Word[] | null>(null);
  const [order, setOrder] = useState<Word[]>([]);
  const [step, setStep] = useState(0); // 0..n-1 kartochkalar, n..2n-1 savollar, 2n — yakun
  const [score, setScore] = useState(0);
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const [words, mine] = await Promise.all([fetchWords(), fetchUserWords(uid)]);
      const fresh = words.filter((w) => !mine.has(w.id)).slice(0, LESSON_SIZE);
      setAll(words);
      setBatch(fresh);
      setOrder(shuffle(fresh));
    })().catch((e) => setErr(String(e.message ?? e)));
  }, [uid]);

  const n = batch?.length ?? 0;
  const card = batch && step < n ? batch[step] : null;
  const quizWord = batch && step >= n && step < 2 * n ? order[step - n] : null;
  const q = useMemo(() => (quizWord ? makeOptions(quizWord, all, lang) : null), [quizWord, all, lang]);

  useEffect(() => {
    if (card) speak(card.word);
  }, [card]);

  async function answer(w: Word, ok: boolean) {
    try {
      await saveAnswer(uid, w.id, undefined, ok);
      const s = score + (ok ? 1 : 0);
      setScore(s);
      if (step + 1 === 2 * n) await addXp(uid, n * XP.lessonWord, "lesson");
      setStep(step + 1);
    } catch (e) {
      setErr(String((e as Error).message ?? e));
    }
  }

  if (err) return <p className="card mt-6 text-[var(--bad)]">{t("error")}: {err}</p>;
  if (!batch) return <p className="muted p-10 text-center">{t("loading")}</p>;
  if (!n) {
    return (
      <div className="card mx-auto mt-10 max-w-md text-center">
        <p className="mb-4">{t("plan_new_none")}</p>
        <Link href="/" className="btn w-full">{t("back_home")}</Link>
      </div>
    );
  }
  if (step >= 2 * n) return <Done xp={n * XP.lessonWord} score={score} total={n} />;

  return (
    <>
      <TaskHead title={t("lesson_title")} step={step + 1} total={2 * n} />
      {card && (
        <div className="mx-auto max-w-2xl">
          <p className="muted mb-2 text-sm font-semibold">{t("lesson_card_hint")}</p>
          <div className="card">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-serif text-4xl font-bold">{card.word}</div>
                <div className="muted mt-1 text-sm">{card.pos} · {card.level}</div>
              </div>
              <SayButton text={card.word} />
            </div>
            <div className="mt-4 text-2xl font-semibold text-[var(--brand)]">{gloss(card, lang)}</div>
            {card.example && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-[var(--bg)] p-3">
                <Sentence text={card.example} className="font-serif text-lg" />
                <SayButton text={card.example} />
              </div>
            )}
            {card.example2 && (
              <div className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-[var(--bg)] p-3">
                <Sentence text={card.example2} className="font-serif text-lg" />
                <SayButton text={card.example2} />
              </div>
            )}
          </div>
          <button className="btn mt-4 w-full" autoFocus onClick={() => setStep(step + 1)}>
            {step + 1 === n ? t("lesson_check") : t("next")}
          </button>
        </div>
      )}
      {quizWord && q && (
        <Choice
          key={quizWord.id}
          prompt={t("what_means")}
          body={<Sentence text={quizWord.example || `*${quizWord.word}*`} />}
          say={quizWord.example || quizWord.word}
          options={q.options}
          correct={q.correct}
          onDone={(ok) => answer(quizWord, ok)}
        />
      )}
    </>
  );
}

export default function LearnPage() {
  return (
    <Shell focus>
      <Lesson />
    </Shell>
  );
}
