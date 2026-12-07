import { describe, it, expect } from "vitest";
import { terbilangRupiah } from "./terbilang";

describe("terbilangRupiah", () => {
  it("spells zero", () => {
    expect(terbilangRupiah(0)).toBe("Nol Rupiah");
  });

  it("spells a single-digit rupiah amount", () => {
    expect(terbilangRupiah(5_00)).toBe("Lima Rupiah");
  });

  it("spells a teens amount (11-19, the 'belas' irregular forms)", () => {
    expect(terbilangRupiah(15_00)).toBe("Lima belas Rupiah");
  });

  it("spells a tens amount", () => {
    expect(terbilangRupiah(50_00)).toBe("Lima puluh Rupiah");
  });

  it("spells exactly one hundred as 'seratus', not 'satu ratus'", () => {
    expect(terbilangRupiah(100_00)).toBe("Seratus Rupiah");
  });

  it("spells exactly one thousand as 'seribu', not 'satu ribu'", () => {
    expect(terbilangRupiah(1_000_00)).toBe("Seribu Rupiah");
  });

  it("spells a round thousands amount", () => {
    expect(terbilangRupiah(150_000_00)).toBe("Seratus lima puluh ribu Rupiah");
  });

  it("spells a large multi-group amount (trillions down to units)", () => {
    // 1,234,567,890,123 rupiah.
    expect(terbilangRupiah(1_234_567_890_123_00)).toBe(
      "Satu triliun dua ratus tiga puluh empat miliar lima ratus enam puluh tujuh juta delapan ratus sembilan puluh ribu seratus dua puluh tiga Rupiah",
    );
  });

  it("prefixes negative amounts with 'Minus'", () => {
    expect(terbilangRupiah(-50_000_00)).toBe("Minus Lima puluh ribu Rupiah");
  });

  it("rounds a sub-Rupiah residual cents amount to the nearest whole Rupiah", () => {
    // 10,000.60 rupiah (cents = 1_000_060) rounds to 10,001.
    expect(terbilangRupiah(1_000_060)).toBe("Sepuluh ribu satu Rupiah");
  });
});
