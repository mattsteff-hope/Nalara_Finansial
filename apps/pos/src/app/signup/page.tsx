"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useLanguage } from "@nalara/i18n";
import { CompassLogo } from "@/components/compass-mark";
import { posSignupAction } from "./actions";
import styles from "../auth.module.css";

const FEATURE_KEYS = ["posLogin.feature.floor", "posLogin.feature.kitchen", "posLogin.feature.loyalty"] as const;
const MARKERS = [styles.mCircle, styles.mSquare, styles.mTriangle] as const;

function LanguageSwitch() {
  const { lang, setLang } = useLanguage();
  return (
    <div className={styles.lang} role="group" aria-label="Language">
      <button
        type="button"
        className={`${styles.langBtn} ${lang === "en" ? styles.langBtnActive : ""}`}
        onClick={() => setLang("en")}
        aria-pressed={lang === "en"}
      >
        EN
      </button>
      <button
        type="button"
        className={`${styles.langBtn} ${lang === "id" ? styles.langBtnActive : ""}`}
        onClick={() => setLang("id")}
        aria-pressed={lang === "id"}
      >
        ID
      </button>
    </div>
  );
}

/**
 * Concept A — "Composed Paper" signup: same paper canvas, rule grid, Bauhaus
 * composition and chalk card as /login, so the two screens read as one flow.
 * Fields and server action are unchanged.
 */
export default function PosSignupPage() {
  const { t } = useLanguage();
  const erpAppUrl = process.env.NEXT_PUBLIC_ERP_APP_URL ?? "https://erp.nalarafinansial.com";
  const [state, formAction, pending] = useActionState(posSignupAction, undefined);

  const tagline = t("posLogin.tagline");
  const splitAt = tagline.indexOf(",");
  const firstLine = splitAt === -1 ? tagline : tagline.slice(0, splitAt);
  const secondLine = splitAt === -1 ? null : tagline.slice(splitAt + 1).trim();

  return (
    <div className={styles.page}>
      <div className={styles.rules} aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>

      <header className={styles.header}>
        <CompassLogo priority height={34} />
        <div className={styles.meta}>
          <span>v1.0</span>
          <LanguageSwitch />
        </div>
      </header>

      <main className={styles.main}>
        <section className={styles.left}>
          <div className={styles.composition} aria-hidden="true">
            <i className={styles.c1} />
            <i className={styles.c2} />
            <i className={styles.c3} />
          </div>
          <p className={styles.eyebrow}>
            <span className={styles.sq} />
            {t("posLogin.eyebrow")}
          </p>
          <h1 className={styles.headline}>
            {firstLine}
            {secondLine && (
              <>
                ,
                <br />
                <em>{secondLine}</em>
              </>
            )}
          </h1>
          <p className={styles.sub}>{t("posLogin.summary")}</p>
          <ul className={styles.features}>
            {FEATURE_KEYS.map((key, index) => (
              <li key={key} className={styles.feature}>
                <span className={`${styles.marker} ${MARKERS[index]}`} aria-hidden="true" />
                <span>{t(key)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.right}>
          <div className={styles.halo} aria-hidden="true" />
          <div className={styles.mobileMark} aria-hidden="true">
            <span className={styles.markRow}>
              <span className={styles.markDot} />
              <span className={styles.markSquare} />
              <span className={styles.markSand} />
            </span>
          </div>
          <div className={styles.card}>
            <h2 className={styles.cardTitle}>{t("posSignup.title")}</h2>
            <p className={styles.lede}>{t("posSignup.subtitle")}</p>
            <form action={formAction}>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="storeName">
                  {t("posSignup.storeName")}
                </label>
                <input
                  className={styles.input}
                  id="storeName"
                  name="storeName"
                  placeholder={t("posSignup.storeNamePlaceholder")}
                  required
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="name">
                  {t("posSignup.yourName")}
                </label>
                <input className={styles.input} id="name" name="name" required autoComplete="name" />
              </div>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="email">
                  {t("posSignup.email")}
                </label>
                <input
                  className={styles.input}
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="owner@restoibuyani.id"
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="password">
                  {t("posSignup.password")}
                </label>
                <input
                  className={styles.input}
                  id="password"
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="••••••••"
                />
              </div>
              {state?.error && (
                <p role="alert" className={styles.error}>
                  {state.error}
                </p>
              )}
              <button type="submit" className={styles.primary} disabled={pending}>
                {pending ? t("posSignup.submitting") : t("posSignup.submit")}
              </button>
            </form>
            <div className={styles.signup}>
              <span className={styles.signupText}>{t("posSignup.alreadyHaveAccount")}</span>
              <Link className={styles.ghost} href="/login">
                {t("posSignup.signIn")}
              </Link>
            </div>
            <p className={styles.smallNote}>
              {t("posSignup.needFullAccounting")}{" "}
              <a href={`${erpAppUrl}/signup`}>{t("posSignup.useStandardSetup")}</a>
            </p>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <span>© {new Date().getFullYear()} Nalara POS</span>
        <span>{t("posLogin.tagline")}</span>
      </footer>
    </div>
  );
}
