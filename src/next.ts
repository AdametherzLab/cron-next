import type { CronSchedule, NextOptions, CronResult, CronExpression, CronField, CronLiteral, CronRange, CronStep, CronList, CronWildcard, CronLast, CronWeekday, CronNth } from './types.js';
import { describeExpression } from './describe.js';

const DAYS_IN_MONTH = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // Month 0 is unused, 1-indexed for convenience
const MAX_YEAR_OFFSET = 4; // Max years to search for a valid date

const isLeapYear = (year: number): boolean => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
const getDaysInMonth = (year: number, month: number): number =>
  month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month];

function expandField(field: CronField, min: number, max: number, year?: number, month?: number): number[] {
  switch (field.type) {
    case 'literal':
      return [field.value];
    case 'wildcard':
      return Array.from({ length: max - min + 1 }, (_, i) => min + i);
    case 'range':
      return Array.from({ length: field.end - field.start + 1 }, (_, i) => field.start + i);
    case 'step': {
      const baseValues = field.base.type === 'wildcard'
        ? Array.from({ length: max - min + 1 }, (_, i) => min + i)
        : expandField(field.base, min, max, year, month);
      return baseValues.filter((_, index) => index % field.interval === 0);
    }
    case 'list':
      return [...new Set(field.items.flatMap(item => expandField(item, min, max, year, month)))].sort((a, b) => a - b);
    case 'last':
      if (year === undefined || month === undefined) return []; // Should not happen for 'last' day of month
      return [getDaysInMonth(year, month) - (field.offset ?? 0)];
    case 'weekday': {
      if (year === undefined || month === undefined) return []; // Should not happen for 'weekday' day of month
      const dim = getDaysInMonth(year, month);
      if (field.day < 1 || field.day > dim) return [];

      const date = new Date(Date.UTC(year, month - 1, field.day));
      const dow = date.getUTCDay(); // 0 for Sunday, 6 for Saturday

      if (dow === 0) { // Sunday
        if (field.day + 1 <= dim) return [field.day + 1]; // Next day (Monday)
        if (field.day - 2 >= 1) return [field.day - 2]; // Previous Friday
        return [];
      } else if (dow === 6) { // Saturday
        if (field.day - 1 >= 1) return [field.day - 1]; // Previous day (Friday)
        if (field.day + 2 <= dim) return [field.day + 2]; // Next Monday
        return [];
      }
      return [field.day]; // It's already a weekday
    }
    case 'nth': {
      if (year === undefined || month === undefined) return []; // Should not happen for 'nth' day of week
      let occurrence = 0;
      const dim = getDaysInMonth(year, month);
      for (let day = 1; day <= dim; day++) {
        const date = new Date(Date.UTC(year, month - 1, day));
        if (date.getUTCDay() === field.day) { // field.day is 0-6 for Sunday-Saturday
          occurrence++;
          if (occurrence === field.n) return [day];
        }
      }
      return [];
    }
    default:
      // This case should ideally not be reached if all CronField types are handled
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const _exhaustiveCheck: never = field;
      return [];
  }
}

function getValidDays(expression: CronExpression, year: number, month: number, fromDay: number): number[] {
  const domIsWildcard = expression.dayOfMonth.type === 'wildcard';
  const dowIsWildcard = expression.dayOfWeek.type === 'wildcard';

  const daysInCurrentMonth = getDaysInMonth(year, month);

  if (domIsWildcard && dowIsWildcard) {
    return Array.from({ length: daysInCurrentMonth }, (_, i) => i + 1).filter(d => d >= fromDay);
  }

  const domDays = new Set(
    expandField(expression.dayOfMonth, 1, 31, year, month)
      .filter(d => d >= 1 && d <= daysInCurrentMonth)
  );

  const dowValues = expandField(expression.dayOfWeek, 0, 7)
    .map(d => d === 7 ? 0 : d); // Convert 7 (Sunday) to 0

  const dowDays = new Set<number>();
  for (let day = 1; day <= daysInCurrentMonth; day++) {
    const date = new Date(Date.UTC(year, month - 1, day));
    if (dowValues.includes(date.getUTCDay())) {
      dowDays.add(day);
    }
  }

  let combinedDays: number[];
  if (domIsWildcard) {
    combinedDays = Array.from(dowDays);
  } else if (dowIsWildcard) {
    combinedDays = Array.from(domDays);
  } else {
    // Intersection of dom and dow, unless both are specified, then it's a union
    // Cron spec: "If both are restricted (not *), then either can be true."
    combinedDays = [...new Set([...domDays, ...dowDays])];
  }

  return combinedDays.filter(d => d >= fromDay).sort((a, b) => a - b);
}

/**
 * Compute the next N execution dates for a parsed cron schedule.
 * Iterates in UTC to avoid DST ambiguities, converting inputs/outputs as needed.
 * @param schedule - The parsed cron schedule containing the expression AST
 * @param options - Configuration for the next-run computation.
 * @returns A CronResult object containing the computed dates and a description.
 * @example
 * const schedule = parse("0 0 * * *"); // Every day at midnight
 * const nextRuns = getNextRuns(schedule, { count: 3 });
 * console.log(nextRuns.dates); // [ <Date>, <Date>, <Date> ]
 */
export function getNextRuns(schedule: CronSchedule, options?: NextOptions): CronResult {
  const { expression, hasSeconds } = schedule;
  const {
    startDate = new Date(),
    count = 1,
    endDate,
    timezone,
    includeStart = false,
  } = options ?? {};

  if (count <= 0) {
    return { dates: [], description: describeExpression(expression), schedule };
  }

  const results: Date[] = [];
  let currentUTC = new Date(startDate.getTime());

  // Adjust startDate to UTC if a timezone is provided, otherwise assume startDate is local time
  // and we'll convert to UTC for internal calculations.
  // For simplicity, we'll always work with UTC internally and convert back at the end.
  // If timezone is provided, we need to convert startDate to its UTC equivalent for that timezone.
  // This is complex without external libraries. For now, we'll assume startDate is in the system's local time
  // and convert it to UTC for calculations. If timezone is specified, it will only affect the output Date objects.

  // Normalize startDate to the nearest second/minute based on cron expression type
  if (!hasSeconds) {
    currentUTC.setUTCMilliseconds(0);
    currentUTC.setUTCSeconds(0);
  } else {
    currentUTC.setUTCMilliseconds(0);
  }

  // If includeStart is false, advance by one unit to ensure we don't return the start date itself
  // if it happens to match the schedule.
  if (!includeStart) {
    if (hasSeconds) {
      currentUTC.setUTCSeconds(currentUTC.getUTCSeconds() + 1);
    } else {
      currentUTC.setUTCMinutes(currentUTC.getUTCMinutes() + 1);
    }
  }

  let year = currentUTC.getUTCFullYear();
  let month = currentUTC.getUTCMonth() + 1; // 1-indexed
  let day = currentUTC.getUTCDate();
  let hour = currentUTC.getUTCHours();
  let minute = currentUTC.getUTCMinutes();
  let second = currentUTC.getUTCSeconds();

  let searchAttempts = 0;
  const maxSearchAttempts = 365 * MAX_YEAR_OFFSET * 24 * 60; // Roughly 4 years of minutes

  while (results.length < count && searchAttempts < maxSearchAttempts) {
    searchAttempts++;

    // 1. Find next valid second
    const seconds = expandField(expression.seconds ?? { type: 'literal', value: 0 }, 0, 59);
    let nextSecond = seconds.find(s => s >= second);
    if (nextSecond === undefined) {
      nextSecond = seconds[0];
      minute++;
    }

    // 2. Find next valid minute
    const minutes = expandField(expression.minutes, 0, 59);
    let nextMinute = minutes.find(m => m >= minute);
    if (nextMinute === undefined) {
      nextMinute = minutes[0];
      hour++;
    } else if (nextMinute === minute && nextSecond < second) {
      // If minute is the same, but nextSecond wrapped around, we need to advance minute
      nextMinute = minutes.find(m => m > minute);
      if (nextMinute === undefined) {
        nextMinute = minutes[0];
        hour++;
      }
      nextSecond = seconds[0]; // Reset second to the first valid one for the new minute
    }

    // 3. Find next valid hour
    const hours = expandField(expression.hours, 0, 23);
    let nextHour = hours.find(h => h >= hour);
    if (nextHour === undefined) {
      nextHour = hours[0];
      day++;
    } else if (nextHour === hour && (nextMinute < minute || (nextMinute === minute && nextSecond < second))) {
      // If hour is the same, but nextMinute/nextSecond wrapped around, we need to advance hour
      nextHour = hours.find(h => h > hour);
      if (nextHour === undefined) {
        nextHour = hours[0];
        day++;
      }
      nextMinute = minutes[0]; // Reset minute to the first valid one for the new hour
      nextSecond = seconds[0]; // Reset second to the first valid one for the new minute
    }

    // 4. Find next valid day (month/dayOfMonth/dayOfWeek)
    let nextDay = -1;
    let nextMonth = -1;
    let nextYear = -1;

    let currentSearchYear = year;
    let currentSearchMonth = month;
    let currentSearchDay = day;

    let daySearchAttempts = 0;
    const maxDaySearchAttempts = 365 * MAX_YEAR_OFFSET; // Max days to search

    while (nextDay === -1 && daySearchAttempts < maxDaySearchAttempts) {
      daySearchAttempts++;

      const validDaysInMonth = getValidDays(expression, currentSearchYear, currentSearchMonth, currentSearchDay);
      const foundDay = validDaysInMonth.find(d => d >= currentSearchDay);

      if (foundDay !== undefined) {
        nextDay = foundDay;
        nextMonth = currentSearchMonth;
        nextYear = currentSearchYear;
      } else {
        // No valid day in current month from currentSearchDay onwards, move to next month
        currentSearchMonth++;
        currentSearchDay = 1; // Reset day for the new month
        if (currentSearchMonth > 12) {
          currentSearchMonth = 1;
          currentSearchYear++;
        }
      }
    }

    if (nextDay === -1) {
      // Should not happen if MAX_YEAR_OFFSET is large enough
      throw new Error('Could not find a valid day within search range. Cron expression might be too restrictive.');
    }

    // 5. Find next valid month
    const months = expandField(expression.months, 1, 12);
    let nextValidMonth = months.find(m => m >= nextMonth);
    if (nextValidMonth === undefined) {
      nextValidMonth = months[0];
      nextYear++;
    } else if (nextValidMonth === nextMonth && nextDay < day) {
      // If month is the same, but nextDay wrapped around, we need to advance month
      nextValidMonth = months.find(m => m > nextMonth);
      if (nextValidMonth === undefined) {
        nextValidMonth = months[0];
        nextYear++;
      }
      nextDay = getValidDays(expression, nextYear, nextValidMonth, 1)[0]; // Reset day to the first valid one for the new month
      if (nextDay === undefined) {
        // This can happen if the first day of the month is not valid for the expression
        // In this case, we need to advance month again. This is a simplified approach.
        // A more robust solution would re-evaluate the entire date from scratch.
        // For now, we'll let the outer loop handle advancing.
        year = nextYear;
        month = nextValidMonth;
        day = 1;
        hour = 0;
        minute = 0;
        second = 0;
        continue;
      }
    }

    // Construct the candidate date
    const candidateDate = new Date(Date.UTC(nextYear, nextValidMonth - 1, nextDay, nextHour, nextMinute, nextSecond));

    if (endDate && candidateDate.getTime() > endDate.getTime()) {
      break; // Exceeded end date
    }

    // Only add if it's strictly after the original start date (or equal if includeStart is true)
    // The initial `currentUTC` adjustment handles `includeStart` logic.
    if (candidateDate.getTime() >= startDate.getTime()) {
      results.push(candidateDate);
    }

    // Set current search point for the next iteration
    year = candidateDate.getUTCFullYear();
    month = candidateDate.getUTCMonth() + 1;
    day = candidateDate.getUTCDate();
    hour = candidateDate.getUTCHours();
    minute = candidateDate.getUTCMinutes();
    second = candidateDate.getUTCSeconds();

    // Advance by one unit to find the *next* distinct date
    if (hasSeconds) {
      second++;
    } else {
      minute++;
    }
  }

  return {
    dates: results,
    description: describeExpression(expression),
    schedule,
  };
}