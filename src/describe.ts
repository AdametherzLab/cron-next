import type {
  CronExpression,
  CronField,
  CronLiteral,
  CronRange,
  CronStep,
  CronList,
  CronWildcard,
  CronLast,
  CronWeekday,
  CronNth,
} from "./types";
import { parse } from "./parse";

const isLiteral = (field: CronField): field is CronLiteral => field.type === "literal";
const isRange = (field: CronField): field is CronRange => field.type === "range";
const isStep = (field: CronField): field is CronStep => field.type === "step";
const isList = (field: CronField): field is CronList => field.type === "list";
const isWildcard = (field: CronField): field is CronWildcard => field.type === "wildcard";
const isLast = (field: CronField): field is CronLast => field.type === "last";
const isWeekday = (field: CronField): field is CronWeekday => field.type === "weekday";
const isNth = (field: CronField): field is CronNth => field.type === "nth";

const ordinal = (n: number): string => {
  const suffixes = ["th", "st", "nd", "rd"];
  const remainder = n % 100;
  return n + (suffixes[(remainder - 20) % 10] || suffixes[remainder] || suffixes[0]);
};

const formatTime = (hour: number, minute: number, second?: number): string => {
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  const displayMinute = minute.toString().padStart(2, "0");
  const displaySecond = second !== undefined ? `:${second.toString().padStart(2, "0")}` : "";
  return `${displayHour}:${displayMinute}${displaySecond} ${period}`;
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

const describeGeneric = (field: CronField): string => {
  if (isWildcard(field)) return "*";
  if (isLiteral(field)) return String(field.value);
  if (isRange(field)) return `${field.start}-${field.end}`;
  if (isStep(field)) return `${describeGeneric(field.base)}/${field.interval}`;
  if (isList(field)) return field.items.map(describeGeneric).join(",");
  if (isLast(field)) return field.offset ? `L-${field.offset}` : "L";
  if (isWeekday(field)) return `${field.day}W`;
  if (isNth(field)) return `${field.day}#${field.n}`;
  return "unknown"; // Should not happen with exhaustive checks
};

const describeTime = (minutes: CronField, hours: CronField, seconds?: CronField): string => {
  if (seconds && isLiteral(seconds) && isLiteral(minutes) && isLiteral(hours)) {
    return `at ${formatTime(hours.value, minutes.value, seconds.value)}`;
  }
  
  if (isWildcard(minutes) && isWildcard(hours)) return "every minute";
  if (isLiteral(minutes) && minutes.value === 0 && isWildcard(hours)) return "every hour";
  if (isStep(minutes) && isWildcard(hours)) return `every ${minutes.interval} minutes`;
  if (isWildcard(minutes) && isStep(hours)) return `every ${hours.interval} hours`;
  if (isLiteral(minutes) && isLiteral(hours)) return `at ${formatTime(hours.value, minutes.value)}`;
  
  if (seconds) {
    return `at second ${describeGeneric(seconds)}, minute ${describeGeneric(minutes)}, hour ${describeGeneric(hours)}`;
  }
  return `at minute ${describeGeneric(minutes)} of hour ${describeGeneric(hours)}`;
};

const describeDayOfMonth = (field: CronField): string => {
  if (isWildcard(field)) return "";
  if (isLiteral(field)) return `on the ${ordinal(field.value)}`;
  if (isLast(field)) return field.offset ? `${field.offset} days before the last day` : "on the last day";
  if (isWeekday(field)) return `on the weekday nearest to the ${ordinal(field.day)}`;
  if (isRange(field)) return `from the ${ordinal(field.start)} to the ${ordinal(field.end)}`;
  if (isStep(field)) return `every ${field.interval} days`;
  if (isList(field)) return `on the ${field.items.map(i => isLiteral(i) ? ordinal(i.value) : describeGeneric(i)).join(", ")}`;
  return "";
};

const describeDayOfWeek = (field: CronField): string => {
  if (isWildcard(field)) return "";
  if (isLiteral(field)) return `on ${WEEKDAYS[field.value % 7]}`;
  if (isNth(field)) return `on the ${ordinal(field.n)} ${WEEKDAYS[field.day % 7]} of the month`;
  if (isRange(field)) return `from ${WEEKDAYS[field.start % 7]} to ${WEEKDAYS[field.end % 7]}`;
  if (isStep(field)) return `every ${field.interval}th day`;
  if (isList(field)) return `on ${field.items.map(i => isLiteral(i) ? WEEKDAYS[i.value % 7] : describeGeneric(i)).join(", ")}`;
  return "";
};

const describeDays = (dayOfMonth: CronField, dayOfWeek: CronField): string => {
  const monthPart = describeDayOfMonth(dayOfMonth);
  const weekPart = describeDayOfWeek(dayOfWeek);
  if (!monthPart && !weekPart) return "";
  if (monthPart && weekPart) return `${monthPart} or ${weekPart}`;
  return monthPart || weekPart;
};

const describeMonths = (field: CronField): string => {
  if (isWildcard(field)) return "";
  if (isLiteral(field)) return `in ${MONTHS[field.value - 1]}`;
  if (isRange(field)) return `from ${MONTHS[field.start - 1]} to ${MONTHS[field.end - 1]}`;
  if (isStep(field)) return `every ${field.interval} months`;
  if (isList(field)) return `in ${field.items.map(i => isLiteral(i) ? MONTHS[i.value - 1] : describeGeneric(i)).join(", ")}`;
  return "";
};

/**
 * Generate a human-readable description of a parsed cron expression.
 * @param expression - The parsed AST representation of the cron expression
 * @returns A plain-English description of the schedule
 * @example
 * describeExpression(expression);
 * // Returns: "At 3:00 AM, on the 15th"
 */
export function describeExpression(expression: CronExpression): string {
  const timeDescription = describeTime(expression.minutes, expression.hours, expression.seconds);
  const dayDescription = describeDays(expression.dayOfMonth, expression.dayOfWeek);
  const monthDescription = describeMonths(expression.months);
  
  return [timeDescription, dayDescription, monthDescription].filter(Boolean).join(", ");
}

/**
 * Parse a cron string and return its human-readable description.
 * @param cronString - The cron expression to parse (5 or 6 fields)
 * @returns A plain-English description of the schedule
 * @throws {Error} If the expression is invalid or cannot be parsed
 * @example
 * describeCron("0 3 * * *");
 * // Returns: "At 3:00 AM, every day"
 */
export function describeCron(cronString: string): string {
  const schedule = parse(cronString);
  return describeExpression(schedule.expression);
}