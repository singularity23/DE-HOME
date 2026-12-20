// runner.js — Runs BENCHMARK_CASES through groupAmpacity() from calc.js.
// Works in the browser (benchmarks.html) and in Node (run-node.js).

function pctError(actual, expected) {
  if (!Number.isFinite(actual) || !Number.isFinite(expected) || expected === 0) return NaN;
  return ((actual - expected) / expected) * 100;
}

function runBenchmarks(cases, defaults, groupAmpacityFn) {
  return cases.map(tc => {
    const p = { ...defaults, ...tc.params };
    const result = {
      id: tc.id,
      source: tc.source,
      tolerancePct: tc.tolerancePct,
      expected: tc.expected,
      I_group: NaN, T4: NaN,
      errI: NaN, errT4: NaN,
      pass: false, error: null,
    };
    try {
      const g = groupAmpacityFn(p);
      result.I_group = g.I_group;
      result.T4 = g.worst.T4;
      result.errI = pctError(g.I_group, tc.expected.I_group);
      if (tc.expected.T4 !== undefined) result.errT4 = pctError(g.worst.T4, tc.expected.T4);
      result.pass = Math.abs(result.errI) <= tc.tolerancePct;
    } catch (e) {
      result.error = e.message;
    }
    return result;
  });
}

// Transient checks:
//  1. expIntE1 against tabulated E1(x) (Abramowitz & Stegun Table 5.1).
//  2. Worst-cable temperature after 30 years of step load at the group rating
//     must settle at the temperature limit (within 0.5 °C), i.e. the transient
//     agrees with the steady-state rating.
const E1_REFERENCE = [[0.1, 1.822923958], [1, 0.2193839344], [5, 0.001148295591]];

function runTransientChecks(cases, defaults, transientAllFn, expIntE1Fn) {
  const checks = E1_REFERENCE.map(([x, ref]) => {
    const v = expIntE1Fn(x);
    const err = pctError(v, ref);
    return { id: `E1(${x})`, detail: `${v.toPrecision(10)} vs ${ref}`, pass: Math.abs(err) < 1e-6 };
  });
  for (const tc of cases) {
    const p = { ...defaults, ...tc.params, tMaxSeconds: 30 * 365 * 24 * 3600, nPoints: 20 };
    try {
      const r = transientAllFn(p);
      const worst = r.series.find(s => s.isWorst);
      const T = worst.points[worst.points.length - 1].T;
      checks.push({
        id: `${tc.id} long-term`,
        detail: `${T.toFixed(2)} °C vs limit ${p.Tlimit} °C`,
        pass: Math.abs(T - p.Tlimit) <= 0.5,
      });
    } catch (e) {
      checks.push({ id: `${tc.id} long-term`, detail: 'ERROR: ' + e.message, pass: false });
    }
  }
  return checks;
}

if (typeof module !== 'undefined') {
  module.exports = { runBenchmarks, runTransientChecks, pctError };
}
