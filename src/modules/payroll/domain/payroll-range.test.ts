import { describe, expect, it } from "vitest";
import { resolvePayrollRange, startOfMonth } from "./payroll-range";

const today = "2026-12-07";

describe("resolvePayrollRange", () => {
  it("defaults to this month so far", () => {
    expect(resolvePayrollRange({}, today)).toEqual({ from: "2026-12-01", to: today });
  });

  it("starts a lone `to` in an earlier month at the first of that month, not this one", () => {
    expect(resolvePayrollRange({ to: "2026-09-30" }, today)).toEqual({
      from: "2026-09-01",
      to: "2026-09-30",
    });
  });

  it("keeps this month's first day for a lone `to` inside this month", () => {
    expect(resolvePayrollRange({ to: "2026-12-05" }, today)).toEqual({
      from: "2026-12-01",
      to: "2026-12-05",
    });
  });

  it("fills a lone `from` up to today", () => {
    expect(resolvePayrollRange({ from: "2026-08-15" }, today)).toEqual({
      from: "2026-08-15",
      to: today,
    });
  });

  it("leaves a range the user typed backwards for the caller to refuse", () => {
    const range = resolvePayrollRange({ from: "2026-10-10", to: "2026-10-01" }, today);
    expect(range.from > range.to).toBe(true);
  });
});

describe("startOfMonth", () => {
  it("returns the first of the month", () => {
    expect(startOfMonth("2026-02-28")).toBe("2026-02-01");
  });
});
