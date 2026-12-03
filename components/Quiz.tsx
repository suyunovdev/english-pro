"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/lib/app";
import { canSpeak, speak } from "@/lib/data";

/** "He lost *control* of the car." → ajratilgan so‘z bilan gap. */
export function Sentence({ text, className = "" }: { text: string; className?: string }) {
  const parts = text.split("*");
  return (
    <span className={className}>
      {parts.map((p, i) => (i % 2 ? <mark key={i} className="hl">{p}</mark> : <span key={i}>{p}</span>))}
    </span>
  );
}

export function SayButton({ text }: { text: string }) {
  const { t } = useApp();
  if (!canSpeak()) return null;
  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={() => speak(text)} aria-label={t("listen")} title={t("listen")}>
      🔊
    </button>
  );
}

type Props = {
  prompt: string;
  body: React.ReactNode;
  say?: string;
  options: string[];
  correct: number;
  explain?: string;
  allowUnknown?: boolean;
  /** true bo‘lsa, javobdan keyin to‘g‘ri/noto‘g‘ri ko‘rsatilmaydi (test rejimi). */
  silent?: boolean;
  onDone: (ok: boolean) => void;
};

/** Variantli savol: 1–9 klavishlari bilan ham javob berish mumkin. */
export function Choice({ prompt, body, say, options, correct, explain, allowUnknown = true, silent = false, onDone }: Props) {
  const { t } = useApp();
  const [picked, setPicked] = useState<number | null>(null); // -1 = "bilmayman"
  const answered = picked !== null;

  const pick = (i: number) => {
    if (answered) return;
    if (silent) return onDone(i === correct);
    setPicked(i);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (answered) return; // "Davom etish" tugmasi fokusda — Enter uni o‘zi bosadi
      const n = Number(e.key);
      if (n >= 1 && n <= options.length) pick(n - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const ok = picked === correct;
  return (
    <div className="mx-auto max-w-2xl">
      <p className="muted mb-2 text-sm font-semibold">{prompt}</p>
      <div className="card mb-3 flex items-start justify-between gap-3">
        <div className="font-serif text-2xl leading-snug">{body}</div>
        {say && <SayButton text={say} />}
      </div>
      <div className="grid gap-2">
        {options.map((o, i) => (
          <button
            key={i}
            disabled={answered}
            onClick={() => pick(i)}
            className={`opt ${answered && i === correct ? "right" : ""} ${answered && i === picked && !ok ? "wrong" : ""}`}
          >
            <span className="num">{i + 1}</span>
            {o}
          </button>
        ))}
      </div>
      {!answered && allowUnknown && (
        <button className="btn btn-ghost btn-sm mt-3" onClick={() => pick(-1)}>
          {t("dont_know")}
        </button>
      )}
      {answered && (
        <div className="mt-4">
          <p className={`font-bold ${ok ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}>{ok ? t("correct") : t("wrong")}</p>
          {explain && <p className="muted mt-1 text-sm">{explain}</p>}
          <button className="btn mt-3 w-full" autoFocus onClick={() => onDone(ok)}>
            {t("next")}
          </button>
        </div>
      )}
    </div>
  );
}
