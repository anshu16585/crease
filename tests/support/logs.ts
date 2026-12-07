import { type MockInstance, vi } from "vitest";

/** Captures the app's log lines (it writes JSON through console.info/warn). */
export function captureLogs() {
  const spies: MockInstance[] = [vi.spyOn(console, "info"), vi.spyOn(console, "warn")];
  spies.forEach((s) => s.mockImplementation(() => {}));
  return {
    lines: (): string[] => spies.flatMap((s) => s.mock.calls.map((c) => String(c[0]))),
    events: () =>
      spies
        .flatMap((s) => s.mock.calls.map((c) => String(c[0])))
        .map((line) => JSON.parse(line) as Record<string, unknown>),
    restore: () => spies.forEach((s) => s.mockRestore()),
  };
}
