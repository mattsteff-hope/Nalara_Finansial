import { describe, expect, it } from "vitest";
import { ERP_LANDING_COPY } from "./erp-landing-copy";
import { MARKETING_COPY } from "./marketing-copy";

/**
 * B7 public-claims guard. The founder chose to show only shipped capabilities
 * for this launch; restore a claim here only after the capability ships.
 */
describe("public landing claims (B7)", () => {
  const publicCopy = JSON.stringify([MARKETING_COPY, ERP_LANDING_COPY]);

  it("does not advertise unshipped reminders, industries or sync integrations", () => {
    expect(publicCopy).not.toMatch(/WhatsApp/i);
    expect(publicCopy).not.toMatch(/five industry modules|five trades|lima modul industri|lima sektor/i);
    expect(publicCopy).not.toMatch(/industry-specific|industry modules|khusus industri|modul industri/i);
    expect(publicCopy).not.toMatch(/marketplace|delivery sync|sinkronisasi pengiriman/i);
    expect(publicCopy).not.toMatch(/QRIS/i);
  });

  it("does not claim e-Faktur/Coretax transmission or low-stock alerts that are not shipped", () => {
    expect(publicCopy).not.toMatch(/Coretax|e-Faktur/i);
    expect(publicCopy).not.toMatch(/low[- ]stock|stok rendah/i);
  });

  it("still presents the shipped payroll, budgets and projects capabilities", () => {
    expect(publicCopy).toMatch(/payroll/i);
    expect(publicCopy).toMatch(/budgets/i);
    expect(publicCopy).toMatch(/projects/i);
  });
});
