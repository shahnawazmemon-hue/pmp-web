import { describe, expect, it } from "vitest";
import { date, firstOfMonth, label, money, moneyByCurrency, today } from "./format";

describe("format", () => {
  it("shows money in its currency", () => {
    expect(money(1850, "USD")).toBe("$1,850.00");
    expect(money(null, "USD")).toBe("—");
    expect(moneyByCurrency({ USD: 10, EUR: 5 })).toContain("$10.00");
  });

  it("reads dates as calendar days, whatever the time zone", () => {
    expect(date("2027-03-01")).toBe("Mar 1, 2027");
    expect(date(null)).toBe("—");
  });

  it("knows today and the first of the month locally", () => {
    const at = new Date(2027, 4, 15, 23, 30);
    expect(today(at)).toBe("2027-05-15");
    expect(firstOfMonth(at)).toBe("2027-05-01");
  });

  it("turns constants into words", () => {
    expect(label("PENDING_APPROVAL")).toBe("Pending approval");
  });
});
