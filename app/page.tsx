"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Shell, useApp } from "@/lib/app";
import { dayKey, fetchUserWords, fetchWords, streakOf } from "@/lib/data";
import { supabase } from "@/lib/supabase";

type BoardRow = { user_id: string; full_name: string; xp_week: number; words_learned: number; is_me: boolean };
type Stats = { due: number; fresh: number; learned: number; total: number; today: number; totalXp: number; streak: number; days: Map<string, number> };

const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString("ru-RU");

function PlanRow({ n, icon, title, sub, href, off }: { n: number; icon: string; title: string; sub: string; href: string; off?: boolean }) {
  const inner = (
    <div className={`flex items-center gap-3 rounded-2xl border border-[var(--line)] p-3 ${off ? "opacity-50" : "hover:border-[var(--brand)]"}`}>
      <span className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--brand-soft)] text-sm font-bold text-[var(--brand)]">{n}</span>
      <span className="text-2xl">{icon}</span>
      <span className="flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="muted block text-sm">{sub}</span>
      </span>
      {!off && <span className="text-[var(--brand)]">→</span>}
    </div>
  );
  return off ? inner : <Link href={href}>{inner}</Link>;
}

function Home() {
  const { session, profile, t, refreshProfile } = useApp();
  const uid = session!.user.id;
  const [s, setS] = useState<Stats | null>(null);
  const [board, setBoard] = useState<BoardRow[]>([]);
  const [code, setCode] = useState("");
  const [joinMsg, setJoinMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const [words, mine, xp, brd] = await Promise.all([
      fetchWords(),
      fetchUserWords(uid),
      supabase.from("xp_events").select("amount,created_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(1000),
      supabase.rpc("weekly_board"),
    ]);
    if (xp.error) throw new Error(xp.error.message);
    const now = Date.now();
    const days = new Map<string, number>();
    let totalXp = 0;
    for (const e of (xp.data ?? []) as { amount: number; created_at: string }[]) {
      const k = dayKey(e.created_at);
      days.set(k, (days.get(k) ?? 0) + Number(e.amount));
      totalXp += Number(e.amount);
    }
    let due = 0;
    let learned = 0;
    for (const uw of mine.values()) {
      if (uw.stage >= 1) {
        learned++;
        if (new Date(uw.due).getTime() <= now) due++;
      }
    }
    setS({ due, learned, fresh: words.filter((w) => !mine.has(w.id)).length, total: words.length, today: days.get(dayKey(new Date())) ?? 0, totalXp, streak: streakOf(days), days });
    setBoard(((brd.data ?? []) as BoardRow[]).map((r) => ({ ...r, xp_week: Number(r.xp_week), words_learned: Number(r.words_learned) })));
  }, [uid]);

  useEffect(() => {
    load().catch((e) => setErr(String(e.message ?? e)));
  }, [load]);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    const { data, error } = await supabase.rpc("join_group", { p_code: code });
    setJoinMsg(error ? error.message : data ? `${t("joined")}: ${data}` : t("bad_code"));
    if (data) setCode("");
  }

  async function setGoal(g: number) {
    await supabase.from("profiles").update({ daily_goal: g }).eq("id", uid);
    await refreshProfile();
  }

  if (err) return <p className="card text-[var(--bad)]">{t("error")}: {err}</p>;
  if (!s || !profile) return <p className="muted p-10 text-center">{t("loading")}</p>;

  const goal = profile.daily_goal;
  const pct = s.total ? Math.round((s.learned / s.total) * 100) : 0;
  const week = [...Array(7)].map((_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86_400_000);
    return { key: dayKey(d), day: d.toLocaleDateString("en-GB", { day: "numeric", timeZone: "Asia/Tashkent" }) };
  });

  return (
    <div className="grid gap-4 md:grid-cols-[1.6fr_1fr]">
      <div className="grid content-start gap-4">
        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <span className="tag">{t("plan_today")}</span>
            <span className="font-bold text-[var(--brand)]">⚡ {fmt(s.today)} / {goal} XP</span>
          </div>
          <div className="bar mb-4"><i style={{ width: `${Math.min(100, (s.today / goal) * 100)}%` }} /></div>
          <div className="grid gap-2">
            <PlanRow n={1} icon="🔁" title={t("plan_review")} sub={s.due ? `${s.due} ${t("plan_review_sub")}` : t("nothing_due")} href="/review/" off={!s.due} />
            <PlanRow n={2} icon="🌱" title={t("plan_new")} sub={s.fresh ? t("plan_new_sub") : t("plan_new_none")} href="/learn/" off={!s.fresh} />
            <PlanRow n={3} icon="📐" title={t("nav_grammar")} sub={t("plan_grammar_sub")} href="/grammar/" />
            <PlanRow n={4} icon="🎧" title={t("nav_listening")} sub={t("plan_listening_sub")} href="/listening/" off={s.learned < 4} />
          </div>
          <Link href={s.due ? "/review/" : s.fresh ? "/learn/" : "/grammar/"} className="btn mt-4 w-full">▶ {t("start")}</Link>
        </section>

        <section className="card">
          <h2 className="mb-1 font-bold">📖 {t("progress_title")}</h2>
          <p>
            <span className="text-4xl font-extrabold">{pct} %</span>{" "}
            <span className="muted">{t("progress_sub")} · {s.learned} / {s.total}</span>
          </p>
          <div className="bar mt-3"><i style={{ width: `${pct}%` }} /></div>
          {profile.placement && (
            <p className="muted mt-3 text-sm">
              {t("test_level")}: <b className="text-[var(--ink)]">{profile.placement.level}</b> · <Link href="/test/" className="underline">{t("test_result")}</Link>
            </p>
          )}
        </section>

        <section className="card">
          <h2 className="mb-2 font-bold">{t("daily_goal")}</h2>
          <div className="flex flex-wrap gap-2">
            {[10, 20, 30, 45].map((g) => (
              <button key={g} onClick={() => setGoal(g)} className={`btn btn-sm ${goal === g ? "" : "btn-ghost"}`}>{g} XP</button>
            ))}
          </div>
        </section>
      </div>

      <div className="grid content-start gap-4">
        <section className="card">
          <div className="flex items-center justify-between">
            <span className="text-xl font-extrabold">🔥 {s.streak} <span className="muted text-sm font-semibold">{t("streak")}</span></span>
            <span className="font-bold text-[var(--brand)]">⚡ {fmt(s.totalXp)} <span className="muted text-sm font-semibold">{t("total_xp")}</span></span>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs">
            {week.map((d) => {
              const xp = s.days.get(d.key) ?? 0;
              return (
                <div key={d.key} title={`${fmt(xp)} XP`} className={`rounded-lg py-2 font-semibold ${xp >= 5 ? "bg-[var(--brand)] text-white" : xp > 0 ? "bg-[var(--brand-soft)] text-[var(--brand)]" : "bg-[var(--bg)] text-[var(--muted)]"}`}>
                  {d.day}
                </div>
              );
            })}
          </div>
        </section>

        <section className="card">
          <h2 className="mb-3 font-bold">🏆 {t("board_title")}</h2>
          <ol className="grid gap-1.5">
            {board.map((r, i) => (
              <li key={r.user_id} className={`flex items-center gap-3 rounded-xl p-2 ${r.is_me ? "bg-[var(--brand-soft)]" : ""}`}>
                <span className="w-5 text-center font-bold">{i + 1}</span>
                <span className="flex-1">
                  <span className="block font-semibold">{r.full_name || "—"}{r.is_me && <span className="muted font-normal"> · {t("you")}</span>}</span>
                  <span className="muted block text-xs">{r.words_learned} {t("words_learned")}</span>
                </span>
                <span className="font-bold text-[var(--brand)]">⚡ {fmt(r.xp_week)}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="card">
          <h2 className="mb-2 font-bold">👥 {t("group_join")}</h2>
          <form onSubmit={join} className="flex gap-2">
            <input className="input uppercase" placeholder={t("group_code")} value={code} onChange={(e) => setCode(e.target.value)} required maxLength={12} />
            <button className="btn btn-sm">{t("join")}</button>
          </form>
          {joinMsg && <p className="muted mt-2 text-sm">{joinMsg}</p>}
        </section>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Shell>
      <Home />
    </Shell>
  );
}
