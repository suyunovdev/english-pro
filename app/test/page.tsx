"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Shell, TaskHead, useApp } from "@/lib/app";
import { Choice, Sentence } from "@/components/Quiz";
import { XP, addXp, fetchWords, makeOptions, type Word } from "@/lib/data";
import { TEST_LEN, estimate, nextIndex, type Trial } from "@/lib/placement";
import { supabase } from "@/lib/supabase";

function Test() {
  const { session, profile, lang, t, refreshProfile } = useApp();
  const uid = session!.user.id;
  const [words, setWords] = useState<Word[] | null>(null);
  const [phase, setPhase] = useState<"intro" | "run" | "saving" | "result">(profile?.placement ? "result" : "intro");
  const [trials, setTrials] = useState<Trial[]>([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetchWords().then(setWords).catch((e) => setErr(String(e.message ?? e)));
  }, []);

  const total = words ? Math.min(TEST_LEN, words.length) : TEST_LEN;
  const idx = useMemo(() => (words && phase === "run" ? nextIndex(words.length, trials) : -1), [words, trials, phase]);
  const q = useMemo(() => (words && idx >= 0 ? { w: words[idx], ...makeOptions(words[idx], words, lang) } : null), [words, idx, lang]);

  async function answer(ok: boolean) {
    const next = [...trials, { idx, ok }];
    setTrials(next);
    if (next.length < total || !words) return;
    setPhase("saving");
    try {
      const known = estimate(words.length, next);
      const level = words[Math.min(words.length - 1, Math.max(0, known - 1))].level;
      // Shartli hisob: chegaradan ancha pastdagi so‘zlar "ma’lum" deb olinadi va 16 kundan keyin takrorlashga chiqadi.
      const wrong = new Set(next.filter((x) => !x.ok).map((x) => words[x.idx].id));
      const due = new Date(Date.now() + 16 * 86_400_000).toISOString();
      const rows = words
        .slice(0, Math.floor(known * 0.85))
        .filter((w) => !wrong.has(w.id))
        .map((w) => ({ user_id: uid, word_id: w.id, stage: 4, due }));
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await supabase.from("user_words").upsert(rows.slice(i, i + 500), { ignoreDuplicates: true });
        if (error) throw new Error(error.message);
      }
      const { error } = await supabase
        .from("profiles")
        .update({ placement: { known, total: words.length, level, at: new Date().toISOString() } })
        .eq("id", uid);
      if (error) throw new Error(error.message);
      if (!profile?.placement) await addXp(uid, XP.test, "test");
      await refreshProfile();
      setPhase("result");
    } catch (e) {
      setErr(String((e as Error).message ?? e));
    }
  }

  if (err) return <p className="card mt-6 text-[var(--bad)]">{t("error")}: {err}</p>;
  if (!words || phase === "saving") return <p className="muted p-10 text-center">{t("loading")}</p>;

  if (phase === "intro") {
    return (
      <div className="card mx-auto mt-10 max-w-xl">
        <h1 className="mb-2 text-2xl font-bold">{t("test_title")}</h1>
        <p className="muted mb-5">{t("test_intro")}</p>
        <button className="btn w-full" onClick={() => { setTrials([]); setPhase("run"); }}>
          {t("test_start")}
        </button>
      </div>
    );
  }

  if (phase === "result" && profile?.placement) {
    const p = profile.placement;
    const pct = p.total ? Math.round((p.known / p.total) * 100) : 0;
    return (
      <div className="card mx-auto mt-10 max-w-xl">
        <div className="tag mb-2">{t("test_result")}</div>
        <p className="muted">{t("test_known")}</p>
        <p className="my-1 text-4xl font-extrabold">
          ≈ {p.known} <span className="muted text-xl font-semibold">/ {p.total}</span>
        </p>
        <div className="bar my-3"><i style={{ width: `${pct}%` }} /></div>
        <p>
          {t("test_level")}: <b>{p.level}</b>
        </p>
        <Link href="/" className="btn mt-5 w-full">{t("test_go")}</Link>
        <button className="btn btn-ghost mt-2 w-full" onClick={() => { setTrials([]); setPhase("run"); }}>
          {t("test_retake")}
        </button>
      </div>
    );
  }

  if (!q) return null;
  return (
    <>
      <TaskHead title={t("test_title")} step={trials.length + 1} total={total} />
      <Choice
        key={q.w.id}
        silent
        prompt={t("what_means")}
        body={<Sentence text={q.w.example || `*${q.w.word}*`} />}
        options={q.options}
        correct={q.correct}
        onDone={answer}
      />
    </>
  );
}

export default function TestPage() {
  return (
    <Shell focus skipPlacement>
      <Test />
    </Shell>
  );
}
