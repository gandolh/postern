---
title: The idle timeout test runs on real time
created: 2026-12-03
status: promoted
tags: [web, tests]
---

Promoted 2026-12-09 to [brief 12](../briefs/done/12-the-idle-timeout-test-runs-on-fake-time-and-the-composers-imports-run-one-way.md).

# The idle timeout test runs on real time

Captured 2026-12-03. `web/src/auth/SessionProvider.test.tsx`, "signs out after the idle timeout, and input keeps the
session alive", sets `idleTimeoutMs={400}` and keeps the session alive with a keydown after each real
`setTimeout(r, 100)`, eight times. On a loaded machine one of those sleeps can run past 400 ms, the session signs out,
and the `getByText("Signed in as alice@postern.test")` after the loop fails. It failed that way in two full
`npm run check` runs on 2026-12-03 (load 6-14) and passed 5 of 5 alone. Moving the test to Vitest's fake timers
(`vi.useFakeTimers({ shouldAdvanceTime: true })` and `vi.advanceTimersByTime`) would make it exact.
