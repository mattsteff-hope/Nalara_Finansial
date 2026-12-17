import { cookies } from "next/headers";
import {
  roleLabelFor,
  translate,
  translateCount,
  type Lang,
  type TranslateParams,
} from "@nalara/i18n/messages";

/**
 * The language switch writes `nalara-lang=id|en` as well as localStorage,
 * so server actions and PDF routes can keep generated documents and
 * transactional messages in the operator's chosen language.
 */
export async function getServerLang(): Promise<Lang> {
  const store = await cookies();
  return store.get("nalara-lang")?.value === "en" ? "en" : "id";
}

/**
 * Translation helpers for Server Components, Server Actions and Route
 * Handlers. The locale comes from the same cookie the client language
 * switch writes, so a server-rendered dashboard view stays in step with
 * the chrome immediately after router.refresh().
 *
 * Client components must keep using useLanguage() from @nalara/i18n.
 */
export async function getServerI18n(): Promise<{
  lang: Lang;
  t: (key: string, params?: TranslateParams) => string;
  tCount: (key: string, count: number, params?: TranslateParams) => string;
  roleLabel: (role: string) => string;
}> {
  const lang = await getServerLang();
  return {
    lang,
    t: (key, params) => translate(lang, key, params),
    tCount: (key, count, params) => translateCount(lang, key, count, params),
    roleLabel: (role) => roleLabelFor(lang, role),
  };
}
