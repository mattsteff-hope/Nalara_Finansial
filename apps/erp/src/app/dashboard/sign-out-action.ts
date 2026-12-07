"use server";

import { signOut } from "@nalara/auth";

/** Bound directly to the topbar's sign-out <form action=...>, see layout.tsx. */
export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}
