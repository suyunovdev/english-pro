"use client";

import { useEffect, useRef, useState } from "react";
import { Done, Shell, TaskHead, useApp } from "@/lib/app";
import { XP, addXp, canSpeak, fetchUserWords, fetchWords, gloss, shuffle, speak, type Word } from "@/lib/data";

const SIZE = 8;

function Listening() {
  const { session, lang, t } = useApp();
  const uid = session!.user.id;
  const [queue, setQueue] = useState<Word[] | null>(null);
  const [step, setStep] = useState(0);
  const [score, setScore] = useState(0);
  const [value, setValue] = useState("");
  const [result, setResult] = useState<boolean | null>(null);
  const [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (async () => {
      const [words, mine] = await Promise.all([fetchWords(), fetchUserWords(uid)]);
      // Faqat o‘rganilgan so‘zlar va bitta so‘zdan iboratlari (yozib tekshirish uchun).
      setQueue(shuffle(words.filter((w) => (mine.get(w.id)?.stage ?? 0) >= 1 && /^[a-z]+$/i.test(w.word))).slice(0, SIZE));
    })().catch((e) => setErr(String(e.message ?? e)));
  }, [uid]);

  const cur = queue && step < queue.length ? queue[step] : null;

  useEffect(() => {
    if (cur) {
      speak(cur.word);
      input.current?.focus();
    }
  }, [cur]);

  async function next() {
    if (!queue) return;
    if (step + 1 === queue.length) await addXp(uid, queue.length * XP.listeningWord, "listening").catch((e) => setErr(String(e.message ?? e)));
    setValue("");
    setResult(null);
    setStep(step + 1);
  }

  function check(e: React.FormEvent) {
    e.preventDefault();
    if (!cur) return;
    if (result !== null) return void next();
    const ok = value.trim().toLowerCase() === cur.word.toLowerCase();
    setResult(ok);
    if (ok) setScore(score + 1);
  }

  if (err) return <p className="card text-[var(--bad)]">{t("error")}: {err}</p>;
  if (!canSpeak()) return <p className="card">{t("listening_nosound")}</p>;
  if (!queue) return <p className="muted p-10 text-center">{t("loading")}</p>;
  if (queue.length < 4) return <p className="card">{t("listening_need")}</p>;
  if (!cur) return <Done xp={queue.length * XP.listeningWord} score={score} total={queue.length} />;

  return (
    <>
      <TaskHead title={t("listening_title")} step={step + 1} total={queue.length} />
      <form onSubmit={check} className="mx-auto max-w-2xl">
        <p className="muted mb-2 text-sm font-semibold">{t("listening_prompt")}</p>
        <div className="card flex flex-col items-center gap-4">
          <button type="button" className="btn btn-ghost text-3xl" onClick={() => speak(cur.word)} aria-label={t("play_again")} title={t("play_again")}>
            🔊
          </button>
          <input
            ref={input}
            className="input text-center font-serif text-2xl"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            readOnly={result !== null}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        </div>
        {result !== null && (
          <p className={`mt-3 font-bold ${result ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}>
            {result ? t("correct") : `${t("right_answer")}: ${cur.word}`} <span className="muted font-normal">— {gloss(cur, lang)}</span>
          </p>
        )}
        <button className="btn mt-4 w-full" disabled={result === null && !value.trim()}>
          {result === null ? t("check") : t("next")}
        </button>
      </form>
    </>
  );
}

export default function ListeningPage() {
  return (
    <Shell>
      <Listening />
    </Shell>
  );
}
