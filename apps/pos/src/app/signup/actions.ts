"use server";

import { eq } from "drizzle-orm";
import { AuthError } from "next-auth";
import { signIn, hashPassword, posSignupSchema } from "@nalara/auth";
import { db } from "@nalara/db";
import { companies, users, warehouses } from "@nalara/db/schema";
import { seedDefaultChartOfAccounts } from "@nalara/accounting-core";

export type PosSignupState = { error?: string } | undefined;

/**
 * The POS-only signup flow (Phase 24, carried over from the pre-split
 * app — see src/app/signup/page.tsx's header comment for the original
 * rationale). Creates a company + first Client Admin user, same as the
 * standard /signup flow in apps/erp, but with no chart-of-accounts
 * template question: a POS-focused signup always seeds the default
 * "umum" template, since a store still needs Revenue/Asset accounts to
 * exist before its first menu item or till can be set up, even though
 * the owner was never asked to think about accounting on the way in.
 *
 * Also seeds a default "Main Outlet" warehouse (unlike apps/erp's
 * signupAction, which doesn't) — POS's own home page can't render
 * anything at all without a resolved warehouseId (see requireSession()
 * + the outlet-resolution block in page.tsx), whereas ERP's dashboard
 * works fine with zero warehouses. Without this, a client who starts
 * from POS would land straight on the "no outlets set up yet" dead end
 * and have to go set one up in the ERP app before they could ring up a
 * single sale — exactly the "set up ERP first" friction a POS-only
 * HoReCa client shouldn't have to deal with. They can rename or add
 * more outlets later via the ERP app's Inventory settings
 * (updateWarehouseDetailsAction / createWarehouseAction).
 *
 * This file did not exist when POS was split into its own app (apps/pos)
 * — the page that calls it (`./page.tsx`, imported from the original
 * build) referenced it, but the action itself was never written. Added
 * here rather than left broken.
 */
export async function posSignupAction(_prevState: PosSignupState, formData: FormData): Promise<PosSignupState> {
  const parsed = posSignupSchema.safeParse({
    storeName: formData.get("storeName"),
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const { storeName, name, email, password } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail)).limit(1);
  if (existing) {
    return { error: "An account with that email already exists." };
  }

  const passwordHash = await hashPassword(password);

  await db.transaction(async (tx) => {
    const [company] = await tx.insert(companies).values({ name: storeName }).returning({ id: companies.id });

    await tx.insert(users).values({
      companyId: company.id,
      name,
      email: normalizedEmail,
      passwordHash,
      role: "Client Admin",
    });

    await seedDefaultChartOfAccounts(tx, company.id, "umum");
    await tx.insert(warehouses).values({ companyId: company.id, name: "Main Outlet" });
  });

  try {
    await signIn("credentials", {
      email: normalizedEmail,
      password,
      redirectTo: "/",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Account created, but automatic sign-in failed. Please sign in manually." };
    }
    throw error;
  }
}
