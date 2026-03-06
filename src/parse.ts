import type {
  CronExpression,
  CronSchedule,
  CronField,
  CronLiteral,
  CronRange,
  CronStep,
  CronList,
  CronWildcard,
  CronLast,
  CronWeekday,
  CronNth
} from "./types.js";

/** Error thrown when a cron expression cannot be parsed. */
export class ParseError extends Error {
  constructor(
    message: string,
    public readonly field?: keyof typeof BOUNDS,
    public readonly token?: string
  ) {
    super(message);
    this.name = "ParseError";
  }
}

const BOUNDS = {
  seconds: { min: 0, max: 59 },
  minutes: { min: 0, max: 59 },
  hours: { min: 0, max: 23 },
  dayOfMonth: { min: 1, max: 31 },
  months: { min: 1, max: 12 },
  dayOfWeek: { min: 0, max: 7 }
} as const;

const MONTH_ALIASES: Readonly<Record<string, number>> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
  JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12
};

const DOW_ALIASES: Readonly<Record<string, number>> = {
  SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6
};

function parseNumber(token: string, field: keyof typeof BOUNDS, aliases?: Readonly<Record<string, number>>): number {
  const upper = token.toUpperCase();
  if (aliases && upper in aliases) return aliases[upper];
  const num = parseInt(token, 10);
  if (isNaN(num)) throw new ParseError(`Invalid numeric value "${token}"`, field, token);
  return num;
}

function checkBounds(value: number, field: keyof typeof BOUNDS, token: string): void {
  const { min, max } = BOUNDS[field];
  if (value < min || value > max) {
    throw new ParseError(`Value ${value} out of range [${min}-${max}] for ${field}`, field, token);
  }
}

function parseFieldToken(token: string, field: keyof typeof BOUNDS, aliases?: Readonly<Record<string, number>>): CronField {
  if (token.includes(",")) {
    const items = token.split(",").map(t => parseFieldToken(t.trim(), field, aliases));
    const flattened: CronField[] = [];
    for (const item of items) {
      if (item.type === "list") flattened.push(...(item as CronList).items);
      else flattened.push(item);
    }
    return { type: "list", items: flattened } satisfies CronList;
  }

  if (token.includes("/")) {
    const [baseStr, stepStr] = token.split("/");
    const interval = parseInt(stepStr, 10);
    if (isNaN(interval) || interval < 1) throw new ParseError(`Invalid step interval "${stepStr}"`, field, token);
    
    let base: CronWildcard | CronRange | CronLiteral;
    if (baseStr === "*" || baseStr === "?") {
      base = { type: "wildcard" } satisfies CronWildcard;
    } else if (baseStr.includes("-")) {
      const [s, e] = baseStr.split("-");
      const start = parseNumber(s, field, aliases);
      const end = parseNumber(e, field, aliases);
      checkBounds(start, field, token);
      checkBounds(end, field, token);
      base = { type: "range", start, end } satisfies CronRange;
    } else {
      const val = parseNumber(baseStr, field, aliases);
      checkBounds(val, field, token);
      base = { type: "literal", value: val } satisfies CronLiteral;
    }
    return { type: "step", base, interval } satisfies CronStep;
  }

  if (token.includes("-")) {
    const [s, e] = token.split("-");
    const start = parseNumber(s, field, aliases);
    const end = parseNumber(e, field, aliases);
    checkBounds(start, field, token);
    checkBounds(end, field, token);
    return { type: "range", start, end } satisfies CronRange;
  }

  if (field === "dayOfMonth" || field === "dayOfWeek") {
    if (token === "L") return { type: "last" } satisfies CronLast;
    
    if (token.endsWith("L") && token.length > 1) { // e.g., "5L"
      const dayPart = token.slice(0, -1);
      const day = parseNumber(dayPart, field, field === "dayOfWeek" ? DOW_ALIASES : undefined);
      checkBounds(day, field, token);
      return { type: "last", offset: day } satisfies CronLast;
    }
    
    if (token.endsWith("W") && token.length > 1) { // e.g., "15W"
      const dayPart = token.slice(0, -1);
      const day = parseNumber(dayPart, field, aliases);
      checkBounds(day, field, token);
      return { type: "weekday", day } satisfies CronWeekday;
    }
    
    if (token.includes("#")) {
      const [dayStr, nthStr] = token.split("#");
      const day = parseNumber(dayStr, field, DOW_ALIASES);
      const n = parseInt(nthStr, 10);
      if (isNaN(n) || n < 1 || n > 5) throw new ParseError(`Invalid nth occurrence "${nthStr}" (must be 1-5)`, field, token);
      checkBounds(day, field, token);
      return { type: "nth", day, n } satisfies CronNth;
    }
  }

  if (token === "*" || token === "?") return { type: "wildcard" } satisfies CronWildcard;

  const val = parseNumber(token, field, aliases);
  checkBounds(val, field, token);
  return { type: "literal", value: val } satisfies CronLiteral;
}

/**
 * Parse a cron expression string into a structured AST.
 * @param source - The cron expression string (5 or 6 space-separated fields)
 * @returns Parsed cron schedule with metadata and AST
 * @throws {ParseError} If the expression format is invalid, fields are missing, or values are out of bounds
 * @example
 * // Standard 5-field cron (minutes, hours, dayOfMonth, months, dayOfWeek)
 * const schedule = parse("0 9 * * 1-5");
 * 
 * // Extended 6-field cron with seconds
 * const precise = parse("0 0 9 * * 1-5");
 * 
 * // With special characters
 * const complex = parse("0 0 L * * 1#3"); // Third Monday of every month, at midnight
 */
export function parse(source: string): CronSchedule {
  if (!source || typeof source !== "string") {
    throw new ParseError("Cron expression must be a non-empty string");
  }
  
  const trimmed = source.trim();
  if (!trimmed) throw new ParseError("Cron expression cannot be empty");
  
  const tokens = trimmed.split(/\s+/);
  if (tokens.length !== 5 && tokens.length !== 6) {
    throw new ParseError(
      `Expected 5 or 6 fields, got ${tokens.length}. ` +
      `Format: [seconds] minutes hours dayOfMonth months dayOfWeek`
    );
  }

  const hasSeconds = tokens.length === 6;
  const [sec, min, hr, dom, mon, dow] = hasSeconds 
    ? tokens 
    : [undefined, tokens[0], tokens[1], tokens[2], tokens[3], tokens[4]];

  const expression: CronExpression = {
    ...(hasSeconds && { seconds: parseFieldToken(sec!, "seconds") }),
    minutes: parseFieldToken(min!, "minutes"),
    hours: parseFieldToken(hr!, "hours"),
    dayOfMonth: parseFieldToken(dom!, "dayOfMonth"),
    months: parseFieldToken(mon!, "months", MONTH_ALIASES),
    dayOfWeek: parseFieldToken(dow!, "dayOfWeek", DOW_ALIASES)
  };

  return {
    expression,
    source: trimmed,
    hasSeconds
  } satisfies CronSchedule;
}