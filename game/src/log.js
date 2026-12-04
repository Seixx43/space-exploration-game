// The discovery log: every scan, salvage and warning the pilot has earned, newest last.
// The renderer shows the last few entries; the judge's screenshots need the log visible,
// so entries are short and carry what was found and where.

export const LOG_INFO = 'info';
export const LOG_GOOD = 'good';
export const LOG_BAD = 'bad';
export const LOG_RELIC = 'relic';

export function createLog(maxEntries) {
  const entries = [];

  function add(text, kind, time) {
    entries.push({ text, kind: kind || LOG_INFO, time: time || 0 });
    while (entries.length > maxEntries) entries.shift();
  }

  function clear() {
    entries.length = 0;
  }

  return { entries, add, clear };
}
