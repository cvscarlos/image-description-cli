import { basename } from "node:path";
import readline from "node:readline";

import chalk from "chalk";

import type { ProcessedImageRecord } from "../types.js";

export interface ProgressReporter {
  complete(): void;
  tick(record: ProcessedImageRecord): void;
}

interface ProgressState {
  failed: number;
  processed: number;
  total: number;
}

export function createProgressReporter(total: number): ProgressReporter {
  const state: ProgressState = {
    failed: 0,
    processed: 0,
    total,
  };

  if (!process.stdout.isTTY) {
    return {
      complete: noop,
      tick: noop,
    };
  }

  renderProgress(state);

  return {
    complete(): void {
      readline.clearLine(process.stdout, 0);
      readline.cursorTo(process.stdout, 0);
    },
    tick(record: ProcessedImageRecord): void {
      state.processed += 1;

      if (record.status === "failed") {
        state.failed += 1;
      }

      renderProgress(state, record.sourcePath);
    },
  };
}

function noop(): void {}

function renderProgress(state: ProgressState, sourcePath?: string): void {
  const width = 24;
  const completed = state.total ? Math.round((state.processed / state.total) * width) : width;
  const remaining = Math.max(width - completed, 0);
  const bar = `${chalk.green("=".repeat(completed))}${"-".repeat(remaining)}`;
  const failed = state.failed ? ` ${chalk.red(`${state.failed} failed`)}` : "";
  const filename = sourcePath ? ` ${chalk.dim(basename(sourcePath))}` : "";

  readline.clearLine(process.stdout, 0);
  readline.cursorTo(process.stdout, 0);
  process.stdout.write(`processing [${bar}] ${state.processed}/${state.total}${failed}${filename}`);
}
