/**
 * Represents a specific literal integer value (e.g., "5" or "JAN").
 */
export interface CronLiteral {
  readonly type: 'literal';
  readonly value: number;
}

/**
 * Represents an inclusive range of values (e.g., "1-5" or "MON-FRI").
 */
export interface CronRange {
  readonly type: 'range';
  readonly start: number;
  readonly end: number;
}

/**
 * Represents a step expression (e.g., "*/2", "1-10/3").
 * The base may be a wildcard, range, or literal value.
 */
export interface CronStep {
  readonly type: 'step';
  readonly base: CronWildcard | CronRange | CronLiteral;
  readonly interval: number;
}

/**
 * Represents a comma-separated list of values (e.g., "1,2,3" or "MON,WED,FRI").
 */
export interface CronList {
  readonly type: 'list';
  readonly items: ReadonlyArray<CronField>;
}

/**
 * Represents a wildcard (*) matching any valid value for the field.
 */
export interface CronWildcard {
  readonly type: 'wildcard';
}

/**
 * Represents the "L" (last) modifier.
 * For day of month: "L" indicates the last day.
 * For day of week: "5L" indicates the last Friday of the month.
 */
export interface CronLast {
  readonly type: 'last';
  readonly offset?: number;
}

/**
 * Represents the "W" (weekday) modifier for day of month.
 * Specifies the nearest weekday to the given day (e.g., "15W").
 */
export interface CronWeekday {
  readonly type: 'weekday';
  readonly day: number;
}

/**
 * Represents the "#" (nth occurrence) modifier for day of week.
 * Example: "5#3" represents the 3rd Friday of the month.
 */
export interface CronNth {
  readonly type: 'nth';
  readonly day: number;
  readonly n: number;
}

/**
 * Union type representing any valid cron field value.
 * Includes literals, ranges, steps, lists, wildcards, and special modifiers (L, W, #).
 */
export type CronField =
  | CronLiteral
  | CronRange
  | CronStep
  | CronList
  | CronWildcard
  | CronLast
  | CronWeekday
  | CronNth;

/**
 * Abstract Syntax Tree representation of a parsed cron expression.
 * Supports standard 5-field (minute hour dom month dow) and extended 6-field (with seconds) formats.
 */
export interface CronExpression {
  /** Seconds field (0-59), present only in 6-field cron expressions. */
  readonly seconds?: CronField;
  /** Minutes field (0-59). */
  readonly minutes: CronField;
  /** Hours field (0-23). */
  readonly hours: CronField;
  /** Day of month field (1-31). */
  readonly dayOfMonth: CronField;
  /** Month field (1-12). */
  readonly months: CronField;
  /** Day of week field (0-7, where both 0 and 7 represent Sunday). */
  readonly dayOfWeek: CronField;
}

/**
 * The top-level result of parsing a cron string, containing the AST and metadata.
 */
export interface CronSchedule {
  /** The parsed AST representation of the cron expression. */
  readonly expression: CronExpression;
  /** The original source string that was parsed. */
  readonly source: string;
  /** Indicates whether the expression includes a seconds field (6-field vs 5-field). */
  readonly hasSeconds: boolean;
}

/**
 * Options for configuring next-run computation behavior.
 */
export interface NextOptions {
  /** The date from which to start searching for next runs (defaults to current date/time). */
  readonly startDate?: Date;
  /** The maximum number of upcoming dates to return (defaults to 1). */
  readonly count?: number;
  /** An optional end date to stop the search (inclusive). */
  readonly endDate?: Date;
  /** IANA timezone identifier (e.g., "America/New_York", "UTC"). */
  readonly timezone?: string;
  /** Whether to include the start date if it matches the schedule (defaults to false). */
  readonly includeStart?: boolean;
}

/**
 * Result object returned when computing next scheduled run times.
 */
export interface CronResult {
  /** Array of computed next run dates in chronological order. */
  readonly dates: ReadonlyArray<Date>;
  /** Human-readable description of the schedule pattern. */
  readonly description: string;
  /** The parsed schedule metadata and AST. */
  readonly schedule: CronSchedule;
}