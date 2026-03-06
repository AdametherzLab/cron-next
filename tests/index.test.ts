import { describe, it, expect } from "bun:test";
import { getNextDates, parse, ParseError, describeCron } from "../src/index.js";

describe("cron-next public API", () => {
  it("computes next dates for standard 5-field cron expression", () => {
    const result = getNextDates("30 2 * * *", {
      count: 3,
      after: new Date("2024-01-01T00:00:00Z")
    });

    expect(result.nextDates).toHaveLength(3);
    expect(result.nextDates[0].toISOString()).toBe("2024-01-01T02:30:00.000Z");
    expect(result.nextDates[1].toISOString()).toBe("2024-01-02T02:30:00.000Z");
    expect(result.nextDates[2].toISOString()).toBe("2024-01-03T02:30:00.000Z");
    expect(result.description).toBeDefined();
    expect(typeof result.description).toBe("string");
  });

  it("throws ParseError with field context for invalid expressions", () => {
    expect(() => parse("invalid")).toThrow(ParseError);
    
    try {
      parse("0 0 * *");
    } catch (error) {
      expect(error).toBeInstanceOf(ParseError);
      expect(error).toHaveProperty("field");
      expect(error).toHaveProperty("message");
      expect(error).toHaveProperty("raw");
      expect(typeof error.message).toBe("string");
      expect(error.message.length).toBeGreaterThan(0);
    }
  });

  it("handles L modifier for last day of month including leap year calculation", () => {
    const result = getNextDates("0 0 L * *", {
      count: 2,
      after: new Date("2024-01-15T00:00:00Z")
    });

    expect(result.nextDates[0].toISOString()).toBe("2024-01-31T00:00:00.000Z");
    expect(result.nextDates[1].toISOString()).toBe("2024-02-29T00:00:00.000Z");
    expect(result.description.toLowerCase()).toContain("last");
  });

  it("returns exactly N dates when count option is specified", () => {
    const result = getNextDates("0 * * * *", { count: 5 });
    
    expect(result.nextDates).toHaveLength(5);
    expect(result.nextDates.every(d => d instanceof Date)).toBe(true);
  });

  it("generates human-readable descriptions for common patterns", () => {
    const weekdayDesc = describeCron("0 9 * * 1-5");
    expect(weekdayDesc).toContain("09:00");
    expect(weekdayDesc.toLowerCase()).toContain("monday");
    expect(weekdayDesc.toLowerCase()).toContain("friday");

    const dailyDesc = describeCron("30 2 * * *");
    expect(dailyDesc).toContain("02:30");
  });
});