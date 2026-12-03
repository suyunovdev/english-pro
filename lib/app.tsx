"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { configured, supabase } from "./supabase";
import { translate, type Lang } from "./i18n";

export type Profile = {
  id: string;
  full_name: string;
  role: "student" | "teacher" | "admin";
  lang: Lang;
  daily_goal: number;
  placement: { known: number; total: number; level: string; at: string } | null;
};

type Ctx = {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string) => string;
  refreshProfile: () => Promise<void>;
};

const AppCtx = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error("AppProvider yo‘q");
  return c;
}

function storedLang(): Lang | null {
  try {
    const v = localStorage.getItem("lang");
    return v === "uz" || v === "ru" ? v : null;
  } catch {
    return null;
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!configured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [lang, setLangState] = useState<Lang>("uz");

  const loadProfile = useCallback(async (uid: string) => {
    const { data } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
    setProfile((data as Profile) ?? null);
    if (data && !storedLang()) setLangState((data as Profile).lang);
  }, []);

  useEffect(() => {
    const saved = storedLang();
    if (saved) setLangState(saved);
    if (!configured) return;
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      setSession(data.session);
      if (data.session) await loadProfile(data.session.user.id);
      if (alive) setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      if (s) void loadProfile(s.user.id);
      else setProfile(null);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const setLang = useCallback(
    (l: Lang) => {
      setLangState(l);
      try {
        localStorage.setItem("lang", l);
      } catch {}
      if (session) void supabase.from("profiles").update({ lang: l }).eq("id", session.user.id);
    },
    [session],
  );

  const value = useMemo<Ctx>(
    () => ({
      ready,
      session,
      profile,
      lang,
      setLang,
      t: (k: string) => translate(lang, k),
      refreshProfile: async () => {
        if (session) await loadProfile(session.user.id);
      },
    }),
    [ready, session, profile, lang, setLang, loadProfile],
  );

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function LangSwitch() {
  const { lang, setLang } = useApp();
  return (
    <div className="inline-flex rounded-full border border-[var(--line)] bg-white p-0.5 text-sm">
      {(["ru", "uz"] as Lang[]).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          className={`rounded-full px-3 py-1 font-semibold ${lang === l ? "bg-[var(--brand)] text-white" : "text-[var(--muted)]"}`}
        >
          {l === "ru" ? "Русский" : "O‘zbekcha"}
        </button>
      ))}
    </div>
  );
}

/** Himoyalangan sahifalar qobig‘i: sozlash, kirish va test tekshiruvlari + sarlavha. */
export function Shell({ children, focus = false, skipPlacement = false }: { children: React.ReactNode; focus?: boolean; skipPlacement?: boolean }) {
  const { ready, session, profile, t } = useApp();
  const router = useRouter();
  const path = usePathname();
  const needLogin = ready && configured && !session;
  const needTest = ready && !!session && !!profile && !profile.placement && !skipPlacement;

  useEffect(() => {
    if (needLogin) router.replace("/login/");
    else if (needTest) router.replace("/test/");
  }, [needLogin, needTest, router]);

  if (!configured) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <div className="card">
          <h1 className="mb-2 text-xl font-bold">{t("setup_title")}</h1>
          <p className="muted">{t("setup_text")}</p>
        </div>
      </main>
    );
  }
  if (!ready || needLogin || needTest || !profile) {
    return <p className="muted p-10 text-center">{t("loading")}</p>;
  }

  const staff = profile.role !== "student";
  const links: [string, string][] = [
    ["/", t("nav_home")],
    ["/grammar/", t("nav_grammar")],
    ["/read/", t("nav_read")],
    ["/listening/", t("nav_listening")],
  ];
  if (staff) links.push(["/teacher/", t("nav_teacher")]);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-16">
      {!focus && (
        <header className="card mb-4 mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 !py-3">
          <Link href="/" className="text-lg font-extrabold tracking-tight">
            English <span className="text-[var(--brand)]">Pro</span>
          </Link>
          <nav className="flex flex-wrap gap-1 text-sm font-semibold">
            {links.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className={`rounded-lg px-3 py-1.5 ${path === href ? "bg-[var(--brand-soft)] text-[var(--brand)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <LangSwitch />
            <button className="btn btn-ghost btn-sm" onClick={() => supabase.auth.signOut()}>
              {t("logout")}
            </button>
          </div>
        </header>
      )}
      {children}
    </div>
  );
}

/** Mashg‘ulot ekranlari uchun yuqori qator: yopish, sarlavha, progress. */
export function TaskHead({ title, step, total }: { title: string; step: number; total: number }) {
  return (
    <div className="mx-auto mb-5 mt-6 max-w-2xl">
      <div className="mb-2 flex items-center gap-3 text-sm">
        <Link href="/" aria-label="✕" className="text-xl leading-none text-[var(--muted)]">
          ✕
        </Link>
        <span className="font-semibold">{title}</span>
        <span className="muted ml-auto">
          {Math.min(step, total)} / {total}
        </span>
      </div>
      <div className="bar">
        <i style={{ width: `${total ? (Math.min(step - 1, total) / total) * 100 : 0}%` }} />
      </div>
    </div>
  );
}

export function Done({ xp, score, total }: { xp: number; score?: number; total?: number }) {
  const { t } = useApp();
  return (
    <div className="card mx-auto mt-10 max-w-md text-center">
      <div className="mb-2 text-4xl">🎉</div>
      <h2 className="text-2xl font-bold">{t("done_title")}</h2>
      {score !== undefined && (
        <p className="mt-2 text-lg">
          {t("score")}: <b>{score}</b> / {total}
        </p>
      )}
      <p className="muted mt-1">
        +{xp.toFixed(1)} {t("done_xp")}
      </p>
      <Link href="/" className="btn mt-5 w-full">
        {t("back_home")}
      </Link>
    </div>
  );
}
