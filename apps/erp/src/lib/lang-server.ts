import { cookies } from "next/headers";

/**
 * The language switch writes `nalara-lang=id|en` as well as localStorage,
 * so server actions and PDF routes can keep generated documents and
 * transactional messages in the operator's chosen language.
 */
export async function getServerLang(): Promise<"id" | "en"> {
  const store = await cookies();
  return store.get("nalara-lang")?.value === "en" ? "en" : "id";
}
