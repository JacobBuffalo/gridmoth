// A tiny test helper that works in macOS's jsc, which has no test runner.

let passed = 0;
const failures = [];

export function test(name, fn) {
  try {
    fn();
    passed++;
    print(`  ok    ${name}`);
  } catch (e) {
    failures.push(name);
    print(`  FAIL  ${name}\n        ${e.message}`);
  }
}

export function equal(got, want, what = 'value') {
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g !== w) throw new Error(`${what}: got ${g}, wanted ${w}`);
}

export function ok(condition, what) {
  if (!condition) throw new Error(what);
}

export function report(suite) {
  print(`${suite}: ${passed} passed, ${failures.length} failed`);
  if (failures.length) throw new Error(`${suite} failed`);
}

/** Repeatable random numbers, so a failure can be run again. */
export function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
