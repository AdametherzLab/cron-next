import type {
  CronSchedule,
  NextOptions,
  CronResult,
  CronExpression,
  CronField,
  CronLiteral,
  CronRange,
  CronStep,
  CronList,
  CronWildcard,
  CronLast,
  CronWeekday,
  CronNth
} from './types.js';

import { parse, ParseError } from './parse.js';
import { getNextRuns } from './next.js';
import { describeExpression, describeCron } from './describe.js';

export { parse, ParseError } from './parse.js';
export { getNextRuns } from './next.js';
export { describeExpression, describeCron } from './describe.js';

export type {
  CronSchedule,
  NextOptions,
  CronResult,
  CronExpression,
  CronField,
  CronLiteral,
  CronRange,
  CronStep,
  CronList,
  CronWildcard,
  CronLast,
  CronWeekday,
  CronNth
};

/**
 * Parse a cron expression and calculate the next scheduled execution times.
 *
 * This convenience function combines parsing, calculation, and description generation
 * into a single call. For programmatic control over individual pipeline stages,
 * use {@link parse} and {@link getNextRuns} separately.
 *
 * @param cronString - Standard 5-field (min hour dom mon dow) or 6-field
 *   (sec min hour dom mon dow) cron expression. Supports extended syntax including
 *   `L` (last day of month), `W` (nearest weekday), `#` (nth weekday), ranges (1-5),
 *   steps (* /15), and lists (1,3,5).
 * @param options - Configuration for calculating next run times, including the
 *   maximum number of dates to return, start date, end date boundary, timezone
 *   handling, and whether to include the start date if it matches the schedule
 * @returns Complete result object containing the parsed expression AST, array of
 *   upcoming execution dates as native Date objects, and human-readable description
 * @throws {ParseError} If the cron string is empty, has incorrect field count,
 *   or contains syntactically invalid tokens (e.g., "25" in hours field)
 * @example
 * // Get next 5 runs of a daily backup at 2:30 AM
 * const result = getNextDates("30 2 * * *", { count: 5 });
 * console.log(result.description); // "At 02:30, every day"
 * console.log(result.dates); // [2024-01-15T02:30:00Z, ...]
 *
 * @example
 * // Find next 3 occurrences of "last Friday of month at noon"
 * const result = getNextDates("0 12 * * 5L", { count: 3 });
 *
 * @example
 * // Search within a specific date range, excluding the start time
 * const result = getNextDates("0 *\/6 * * *", {
 *   count: 10,
 *   startDate: new Date("2024-01-01T00:00:00Z"),
 *   endDate: new Date("2024-01-02T00:00:00Z"),
 *   includeStart: false
 * });
 */
export function getNextDates(cronString: string, options?: NextOptions): CronResult {
  const schedule = parse(cronString);
  return getNextRuns(schedule, options);
}