const SETTLE = 10_000;
const BUSY_RETRY = 60_000;
const INTERVAL = 60 * 60_000;

/**
 * Offers an automatic check after startup, whenever the app is idle. Rust holds the once-a-day
 * limit and the user's setting, so asking more often than that is harmless.
 */
export function scheduleChecks(idle: () => boolean, check: () => void) {
  const run = () => {
    const ready = idle();
    if (ready) check();
    setTimeout(run, ready ? INTERVAL : BUSY_RETRY);
  };
  setTimeout(run, SETTLE);
}
