"use client";

import { useEffect, useState } from "react";
import { Shell, useApp } from "@/lib/app";
import { fetchWords } from "@/lib/data";
import { supabase } from "@/lib/supabase";

type Group = { id: string; name: string; code: string };
type Row = { user_id: string; full_name: string; level: string | null; words_learned: number; due_now: number; xp_week: number; xp_total: number; last_active: string | null };

const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");
const emptyWord = { word: "", pos: "n", level: "A1", uz: "", ru: "", example: "" };

function Teacher() {
  const { session, profile, t } = useApp();
  const uid = session!.user.id;
  const [groups, setGroups] = useState<Group[]>([]);
  const [active, setActive] = useState<Group | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [name, setName] = useState("");
  const [bank, setBank] = useState(0);
  const [w, setW] = useState(emptyWord);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function loadGroups() {
    const { data, error } = await supabase.from("groups").select("id,name,code").eq("teacher_id", uid).order("created_at");
    if (error) return setErr(error.message);
    setGroups(data as Group[]);
  }

  useEffect(() => {
    void loadGroups();
    fetchWords(true).then((x) => setBank(x.length)).catch((e) => setErr(String(e.message ?? e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  async function open(g: Group) {
    setActive(g);
    setRows(null);
    const { data, error } = await supabase.rpc("group_progress", { p_group: g.id });
    if (error) setErr(error.message);
    else setRows(data as Row[]);
  }

  async function createGroup(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("groups").insert({ name: name.trim(), code: newCode(), teacher_id: uid });
    if (error) return setErr(error.message);
    setName("");
    await loadGroups();
  }

  async function addWord(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const words = await fetchWords(true);
    const rank = words.reduce((m, x) => Math.max(m, x.rank), 0) + 1;
    const { error } = await supabase.from("words").insert({ ...w, word: w.word.trim().toLowerCase(), uz: w.uz.trim(), ru: w.ru.trim(), example: w.example.trim(), rank });
    if (error) return setMsg(error.message);
    setW(emptyWord);
    setBank(words.length + 1);
    setMsg(t("t_saved"));
  }

  if (profile?.role === "student") return <p className="card">{t("t_only")}</p>;
  if (err) return <p className="card text-[var(--bad)]">{t("error")}: {err}</p>;

  return (
    <div className="grid gap-4">
      <section className="card">
        <h1 className="mb-3 text-xl font-bold">{t("t_groups")}</h1>
        {groups.length === 0 && <p className="muted mb-3">{t("t_no_groups")}</p>}
        <div className="mb-3 flex flex-wrap gap-2">
          {groups.map((g) => (
            <button key={g.id} onClick={() => open(g)} className={`btn btn-sm ${active?.id === g.id ? "" : "btn-ghost"}`}>{g.name}</button>
          ))}
        </div>
        <form onSubmit={createGroup} className="flex max-w-md gap-2">
          <input className="input" placeholder={t("t_new_group")} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          <button className="btn btn-sm">{t("t_create")}</button>
        </form>
      </section>

      {active && (
        <section className="card overflow-x-auto">
          <div className="mb-3 flex flex-wrap items-baseline gap-3">
            <h2 className="text-lg font-bold">{active.name} · {t("t_students")}</h2>
            <span className="tag">{t("t_code")}: {active.code}</span>
            <span className="muted text-sm">{t("t_code_hint")}</span>
          </div>
          {!rows ? (
            <p className="muted">{t("loading")}</p>
          ) : rows.length === 0 ? (
            <p className="muted">{t("t_no_students")}</p>
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t("t_name")}</th><th>{t("t_level")}</th><th>{t("t_words")}</th><th>{t("t_due")}</th><th>{t("t_week")}</th><th>{t("t_total")}</th><th>{t("t_last")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.user_id}>
                    <td className="font-semibold">{r.full_name || "—"}</td>
                    <td>{r.level ?? "—"}</td>
                    <td>{r.words_learned}</td>
                    <td>{r.due_now}</td>
                    <td>{Number(r.xp_week).toFixed(1)}</td>
                    <td>{Number(r.xp_total).toFixed(1)}</td>
                    <td>{r.last_active ? new Date(r.last_active).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent", dateStyle: "short", timeStyle: "short" }) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      <section className="card">
        <div className="mb-3 flex items-baseline gap-3">
          <h2 className="text-lg font-bold">{t("t_add_word")}</h2>
          <span className="muted text-sm">{t("t_bank")}: {bank}</span>
        </div>
        <form onSubmit={addWord} className="grid max-w-2xl gap-2 sm:grid-cols-2">
          <input className="input" placeholder={t("t_word")} value={w.word} onChange={(e) => setW({ ...w, word: e.target.value })} required />
          <div className="flex gap-2">
            <input className="input" placeholder={t("t_pos")} value={w.pos} onChange={(e) => setW({ ...w, pos: e.target.value })} required />
            <select className="input" value={w.level} onChange={(e) => setW({ ...w, level: e.target.value })}>
              {["A1", "A2", "B1", "B2", "C1"].map((l) => <option key={l}>{l}</option>)}
            </select>
          </div>
          <input className="input" placeholder={t("t_uz")} value={w.uz} onChange={(e) => setW({ ...w, uz: e.target.value })} required />
          <input className="input" placeholder={t("t_ru")} value={w.ru} onChange={(e) => setW({ ...w, ru: e.target.value })} required />
          <input className="input sm:col-span-2" placeholder={t("t_example")} value={w.example} onChange={(e) => setW({ ...w, example: e.target.value })} required pattern=".*\*[^*]+\*.*" />
          <button className="btn sm:col-span-2">{t("t_save")}</button>
        </form>
        {msg && <p className="muted mt-2 text-sm">{msg}</p>}
      </section>
    </div>
  );
}

export default function TeacherPage() {
  return (
    <Shell skipPlacement>
      <Teacher />
    </Shell>
  );
}
