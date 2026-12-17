/**
 * Shared, dependency-free translation types. Kept separate from the
 * client provider so server components and server actions can import the
 * message table without pulling in React or a "use client" boundary.
 */
export type Lang = "en" | "id";

export type Dict = Record<string, { en: string; id: string }>;

export type TranslateParams = Record<string, string | number>;
