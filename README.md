[![CI](https://github.com/AdametherzLab/cron-next/actions/workflows/ci.yml/badge.svg)](https://github.com/AdametherzLab/cron-next/actions) [![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](https://www.typescriptlang.org/) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

# cron-next ⏰

Zero-dependency TypeScript library that parses cron expressions and tells you exactly when they run next — with full support for those tricky `L`, `W`, and `#` modifiers that other parsers pretend don't exist.

## ✨ Features

- **Zero Dependencies** — Because your `node_modules` is already deep enough
- **L/W/# Support** — Last day of month, nearest weekday, and nth occurrence (3rd Friday, anyone?)
- **TypeScript Strict** — Full type safety with branded types and discriminated unions
- **Human-Readable** — Convert `"0 9 * * 1-5"` to `"At 9:00 AM, Monday through Friday"`
- **CLI Included** — Quick introspection without writing code

## 📦 Installation

```bash
npm install @adametherzlab/cron-next
# or
bun add @adametherzlab/cron-next
```

## 🚀 Quick Start

```typescript
// REMOVED external import: import { getNextDates, describeCron } from '@adametherzlab/cron-next';

// Get the next 5 execution times
const result = getNextDates("0 9 * * 1-5", { count: 5 });
console.log(result.dates); 
// [2024-01-15T09:00:00.000Z, 2024-01-16T09:00:00.000Z, ...]

// Get a human-readable description
console.log(describeCron("0 9 * * 1-5")); 
// "At 9:00 AM, Monday through Friday"
```

## 📚 API Reference

### `getNextDates(cronString, options?)`

The one-liner convenience function. Parses your cron string and computes the next run times in a single call.

```typescript
// REMOVED external import: import { getNextDates, type NextOptions } from '@adametherzlab/cron-next';

const options: NextOptions = { count: 10, startDate: new Date() };
const result = getNextDates("0 */6 * * *", options);
// Returns: CronResult with dates and description
```

### `parse(source)`

```typescript
// REMOVED external import: import { parse, type CronSchedule } from '@adametherzlab/cron-next';

const schedule: CronSchedule = parse("0 0 L * * 1#3");
// Returns parsed schedule with AST containing last day and 3rd Monday logic
```

### `getNextRuns(schedule, options?)`

```typescript
// REMOVED external import: import { getNextRuns, type CronResult } from '@adametherzlab/cron-next';

const result: CronResult = getNextRuns(schedule, { count: 5 });
console.log(result.dates); // Date[]
console.log(result.description); // "At 12:00 AM, on the last day of the month, on the third Monday"
```

### `describeExpression(expression)`

Generate a human-readable description from a parsed AST.

```typescript
// REMOVED external import: import { describeExpression } from '@adametherzlab/cron-next';

const desc = describeExpression(schedule.expression);
// "At 9:00 AM, on the 15th"
```

### `describeCron(cronString)`

```typescript
// REMOVED external import: import { describeCron } from '@adametherzlab/cron-next';

const desc = describeCron("0 0 * * 0");
// "At 12:00 AM, every Sunday"
```

### `ParseError`

```typescript
// REMOVED external import: import { parse, ParseError } from '@adametherzlab/cron-next';

try {
  parse("invalid");
} catch (error) {
  if (error instanceof ParseError) {
    console.error("Invalid cron:", error.message);
  }
}
```

### Types

#### `CronSchedule`
The top-level result containing the parsed AST and metadata.

#### `CronExpression`
#### `CronField`
#### `NextOptions`
Configuration for next-run computation:
- `count?: number` — Number of dates to generate (default: 1)
- `startDate?: Date` — Start searching from this date (default: now)

#### `CronResult`
Result object containing:
- `dates: Date[]` — Computed execution times
- `description: string` — Human-readable schedule description

## 🔍 Cron Syntax Reference

| Field | Allowed Values | Special Characters |
|-------|---------------|-------------------|
| Seconds (optional) | 0-59 | `* , - /` |
| Minutes | 0-59 | `* , - /` |
| Hours | 0-23 | `* , - /` |
| Day of Month | 1-31 | `* , - / L W` |
| Month | 1-12 or JAN-DEC | `* , - /` |
| Day of Week | 0-7 (0/7=SUN) or SUN-SAT | `* , - / L #` |

**Special Modifiers:**

- **`L`** — Last day of month (e.g., `L` in day-of-month) or last occurrence of weekday (e.g., `5L` for last Friday)
- **`W`** — Nearest weekday (e.g., `15W` finds the nearest weekday to the 15th)
- **`#`** — Nth occurrence (e.g., `1#3` is the 3rd Monday)

**Plain-English Examples:**
- `0 0 * * *` → "At 12:00 AM, every day"
- `0 9 * * 1-5` → "At 9:00 AM, Monday through Friday"
- `0 0 L * *` → "At 12:00 AM, on the last day of the month"
- `0 0 15W * *` → "At 12:00 AM, on the nearest weekday to the 15th"
- `0 0 * * 1#3` → "At 12:00 AM, on the third Monday of the month"
- `0 */6 * * *` → "Every 6 hours"

## 💻 CLI Usage

```bash
npx @adametherzlab/cron-next "0 9 * * 1-5" --count 5
# Output:
# Next 5 runs:
# 2024-01-15T09:00:00.000Z
# 2024-01-16T09:00:00.000Z
# ...

npx @adametherzlab/cron-next "0 0 L * *" --describe
# Output:
# Schedule: At 12:00 AM, on the last day of the month
```

## ⚡ Why cron-next?

| Feature | cron-next | node-cron | cron-parser |
|---------|-----------|-----------|-------------|
| Bundle Size | ~8KB | ~45KB | ~35KB |
| Dependencies | 0 | 3 | 1 |
| L/W/# Support | ✅ Full | ❌ None | ⚠️ Partial |
| TypeScript | Strict | Loose | Loose |
| ESM Only | ✅ | ❌ | ❌ |

## 🛠️ Advanced Usage

Combine parsing, describing, and error handling for a robust scheduler UI:

```typescript
import { 
  parse, 
  getNextRuns, 
  describeExpression, 
  ParseError,
  type CronSchedule,
  type CronResult 
} from '@adametherzlab/cron-next';

function analyzeSchedule(cronString: string): { 
  schedule?: CronSchedule; 
  nextRuns?: Date[]; 
  description: string;
  error?: string;
} {
  try {
    const schedule: CronSchedule = parse(cronString);
    const result: CronResult = getNextRuns(schedule, { count: 10 });
    const description = describeExpression(schedule.expression);
    
    return {
      schedule,
      nextRuns: result.dates,
      description
    };
  } catch (error) {
    if (error instanceof ParseError) {
      return { 
        description: "Invalid expression",
        error: `Parse error: ${error.message}` 
      };
    }
    throw error;
  }
}

// Usage
const analysis = analyzeSchedule("0 0 15W * * 1#3");
console.log(analysis.description); 
// "At 12:00 AM, on the nearest weekday to the 15th, on the third Monday"
```

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md)

## 📄 License

MIT (c) [AdametherzLab](https://github.com/AdametherzLab)