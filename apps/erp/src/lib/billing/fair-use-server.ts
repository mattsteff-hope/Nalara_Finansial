import { and, eq, sql } from "drizzle-orm";
import { db } from "@nalara/db";
import {
  deliveryProviderConfigs,
  employees,
  marketplaceConnectorConfigs,
  projects,
} from "@nalara/db/schema";
import type { GrowthFairUseLimits } from "./fair-use";

/**
 * Tenant-scoped usage counts for the Growth fair-use guardrails (Workstream
 * B2). The action layer calls the small count helpers only after the matching
 * module entitlement has passed; the Billing screen uses all three for its
 * usage disclosure.
 */

export async function countActiveEmployees(companyId: number): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(employees)
    .where(and(eq(employees.companyId, companyId), eq(employees.isActive, true)));
  return row?.count ?? 0;
}

export async function countProjects(companyId: number): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(projects)
    .where(eq(projects.companyId, companyId));
  return row?.count ?? 0;
}

export async function countActiveConnectors(companyId: number): Promise<number> {
  const [marketplaceRows, deliveryRows] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(marketplaceConnectorConfigs)
      .where(
        and(
          eq(marketplaceConnectorConfigs.companyId, companyId),
          eq(marketplaceConnectorConfigs.isActive, true),
        ),
      ),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(deliveryProviderConfigs)
      .where(
        and(
          eq(deliveryProviderConfigs.companyId, companyId),
          eq(deliveryProviderConfigs.isActive, true),
        ),
      ),
  ]);
  return (marketplaceRows[0]?.count ?? 0) + (deliveryRows[0]?.count ?? 0);
}

export async function getFairUseUsage(companyId: number): Promise<GrowthFairUseLimits> {
  const [activeEmployees, projectCount, activeConnectors] = await Promise.all([
    countActiveEmployees(companyId),
    countProjects(companyId),
    countActiveConnectors(companyId),
  ]);
  return { activeEmployees, projects: projectCount, activeConnectors };
}
