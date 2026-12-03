"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LangSwitch, useApp } from "@/lib/app";
import { configured, supabase } from "@/lib/supabase";

export default function LoginPage() {
  const { ready, session, t } = useApp();
  const router = useRouter();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (ready && session) router.replace("/");
  }, [ready, session, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMsg({ ok: false, text: error.message });
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name.trim() } } });
      if (error) setMsg({ ok: false, text: error.message });
      else if (!data.session) setMsg({ ok: true, text: t("check_email") });
    }
    setBusy(false);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-5">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <div className="text-2xl font-extrabold tracking-tight">
            NAVI <span className="text-[var(--brand)]">English Pro</span>
          </div>
          <div className="muted text-sm">{t("brand_sub")}</div>
        </div>
        <LangSwitch />
      </div>
      {!configured ? (
        <div className="card">
          <h1 className="mb-2 text-xl font-bold">{t("setup_title")}</h1>
          <p className="muted">{t("setup_text")}</p>
        </div>
      ) : (
        <form onSubmit={submit} className="card grid gap-3">
          <h1 className="text-xl font-bold">{mode === "in" ? t("login_title") : t("signup_title")}</h1>
          {mode === "up" && (
            <input className="input" placeholder={t("full_name")} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} autoComplete="name" />
          )}
          <input className="input" type="email" placeholder={t("email")} value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          <input
            className="input"
            type="password"
            placeholder={t("password")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            autoComplete={mode === "in" ? "current-password" : "new-password"}
          />
          {msg && <p className={`text-sm ${msg.ok ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}>{msg.text}</p>}
          <button className="btn" disabled={busy}>
            {mode === "in" ? t("sign_in") : t("sign_up")}
          </button>
          <button type="button" className="muted text-sm underline" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(null); }}>
            {mode === "in" ? t("no_account") : t("have_account")}
          </button>
        </form>
      )}
    </main>
  );
}
