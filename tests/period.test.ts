import { describe, expect, it } from "vitest";
import { demoBooks } from "@/lib/demo";
import {
  formatMonthLabel,
  formatSpan,
  formatWeekRange,
  monthWeekRanges,
  shiftMonth,
  weekStartMonday,
} from "@/lib/dates";
import { horizontalSwipe } from "@/lib/gesture";
import { moneyRound } from "@/lib/format";
import { periodOffsetLimit, periodSnapshot } from "@/lib/performance";

const TODAY = "2026-11-30";

describe("Monday–Sunday weeks and calendar months", () => {
  it("opens the week on Monday and closes it on Sunday", () => {
    expect(weekStartMonday("2026-11-30")).toBe("2026-11-30");
    expect(weekStartMonday("2026-12-06")).toBe("2026-11-30");
    expect(weekStartMonday("2026-11-29")).toBe("2026-11-23");
    expect(weekStartMonday("2027-01-03")).toBe("2026-12-28");
  });

  it("labels a week as a range, and adds the year when it leaves this year", () => {
    expect(formatSpan("2026-12-07", "2026-12-13")).toBe("7\u201313 Dec");
    expect(formatSpan("2026-12-01", "2026-12-06")).toBe("1\u20136 Dec");
    expect(formatSpan("2026-11-30", "2026-11-30")).toBe("30 Nov");
    expect(formatWeekRange("2026-11-30", "2026-12-06", TODAY)).toBe("30 Nov\u20136 Dec");
    expect(formatWeekRange("2025-12-07", "2025-12-13", TODAY)).toBe("7\u201313 Dec 2025");
    expect(formatWeekRange("2026-12-28", "2027-01-03", "2027-01-02")).toBe("28 Dec 2026\u20133 Jan 2027");
    expect(formatMonthLabel("2026-12-01")).toBe("December 2026");
    expect(formatMonthLabel("2026-11-15")).toBe("November 2026");
  });

  it("splits a calendar month into clipped Monday–Sunday weeks", () => {
    expect(monthWeekRanges("2026-12-01", "2026-12-31").map((range) => range.label)).toEqual([
      "1\u20136 Dec",
      "7\u201313 Dec",
      "14\u201320 Dec",
      "21\u201327 Dec",
      "28\u201331 Dec",
    ]);
    expect(monthWeekRanges("2026-12-01", "2026-12-31").map((range) => [range.start, range.end])).toEqual([
      ["2026-12-01", "2026-12-06"],
      ["2026-12-07", "2026-12-13"],
      ["2026-12-14", "2026-12-20"],
      ["2026-12-21", "2026-12-27"],
      ["2026-12-28", "2026-12-31"],
    ]);
    expect(shiftMonth("2026-12-15", -1)).toEqual({ start: "2026-11-01", end: "2026-11-30" });
    expect(shiftMonth("2026-01-31", -1)).toEqual({ start: "2025-12-01", end: "2025-12-31" });
  });
});

describe("week and month navigation", () => {
  it("steps back one Monday week and will not move past the current week", () => {
    const books = demoBooks(TODAY);
    const current = periodSnapshot(books, "week", 0);
    const previous = periodSnapshot(books, "week", 1);
    expect(current.title).toBe("This week");
    expect(current.caption).toBe("30 Nov\u20136 Dec");
    expect(current.points.map((point) => point.key)).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
    expect(previous.title).toBe("Last week");
    expect(previous.caption).toBe("23\u201329 Nov");
    expect(previous.points[0]?.key).toBe("2026-11-23");
    expect(previous.points[6]?.key).toBe("2026-11-29");
    expect(previous.compareLabel).toBe("vs the week before");
    expect(periodSnapshot(books, "week", -1).caption).toBe(current.caption);
    expect(periodSnapshot(books, "week", 0.9).caption).toBe(current.caption);
    const limit = periodOffsetLimit(books, "week");
    expect(limit).toBeGreaterThan(1);
    expect(periodSnapshot(books, "week", limit + 8).points[0]?.key).toBe(periodSnapshot(books, "week", limit).points[0]?.key);
  });

  it("shows a calendar month as weekly buckets and steps back one month", () => {
    const books = demoBooks(TODAY);
    const month = periodSnapshot(books, "month", 0);
    const earlier = periodSnapshot(books, "month", 1);
    expect(month.title).toBe("This month");
    expect(month.caption).toBe("November 2026");
    expect(month.compareLabel).toBe("vs last month");
    expect(month.points.map((point) => point.label)).toEqual(["1 Nov", "2\u20138 Nov", "9\u201315 Nov", "16\u201322 Nov", "23\u201329 Nov", "30 Nov"]);
    expect(month.points[0]?.key).toBe("2026-11-01");
    expect(month.points.at(-1)?.key).toBe("2026-11-30");
    const covered = month.points.reduce((sum, point) => sum + point.revenue, 0);
    expect(moneyRound(covered)).toBe(month.revenue);
    expect(earlier.title).toBe("Last month");
    expect(earlier.caption).toBe("October 2026");
    expect(earlier.points.map((point) => point.label)).toEqual(["1\u20134 Oct", "5\u201311 Oct", "12\u201318 Oct", "19\u201325 Oct", "26\u201331 Oct"]);
    expect(periodSnapshot(books, "month", -2).caption).toBe(month.caption);
    expect(periodOffsetLimit(books, "all")).toBe(0);
  });

  it("treats a vertical move as a scroll, and a horizontal move as a period step", () => {
    expect(horizontalSwipe(64, 10)).toBe("prev");
    expect(horizontalSwipe(-64, 12)).toBe("next");
    expect(horizontalSwipe(47, 0)).toBeNull();
    expect(horizontalSwipe(80, 80)).toBeNull();
    expect(horizontalSwipe(40, 90)).toBeNull();
    expect(horizontalSwipe(Number.NaN, 10)).toBeNull();
  });
});
