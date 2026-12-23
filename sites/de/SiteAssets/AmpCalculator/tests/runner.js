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

// Loss and duct checks against intermediate values of CIGRE TB 880
// (frdmendoza/cbl_CIGRE_TB880 notebooks):
//  - Case 0-2 T4′ for De = 75.5 mm, θm = 70 °C, plastic duct: 0.3520961015 K·m/W
//  - Case 0-2 T4″ for a PE duct 140/119.4 mm: 0.08866064719 K·m/W
//  - Case 0-2 first iteration λ1 (solid bonding, s = 140 mm, θs = 80 °C): 0.8387035149
//  - Case 0-1 R at 90 °C (touching, s = 75.5 mm): 3.95215264e-5 Ω/m
//  - Case 0-1 Wd: 0.3851382172 W/m
// fns: { conductorResistance, sheathLossFactor, ductResistances, dielectricLoss, vanWormer }
function runLossChecks(cases, defaults, fns) {
  const base = { ...defaults, ...cases.find(c => c.id === 'TB880-0-1').params };
  const ductNode = { isDuct: true, phasesPerNode: 1 };
  const case02 = { ...base, installMode: 'duct', nCol: 2, pitchX: 140, dDuct: 140, dDuctInner: 119.4, ductMaterial: 'pe' };
  const R02 = fns.conductorResistance(case02, 140).R;
  const values = [
    ['TB880-0-2 T4′', fns.ductResistances(case02, ductNode, 70).T4air, 0.3520961015],
    ['TB880-0-2 T4″', fns.ductResistances(case02, ductNode, 70).T4wall, 0.08866064719],
    ['TB880-0-2 λ1 (iter 1)', fns.sheathLossFactor({ ...case02, bondingType: 'solid' }, ductNode, R02, 80).lambda1, 0.8387035149],
    ['TB880-0-1 R(90 °C)', fns.conductorResistance(base, 75.5).R, 3.95215264e-5],
    ['TB880-0-1 Wd', fns.dielectricLoss(base).Wd, 0.3851382172],
  ];
  const checks = values.map(([id, v, ref]) => {
    const err = pctError(v, ref);
    return { id, detail: `${v.toPrecision(10)} vs ${ref}`, pass: Math.abs(err) < 1e-4 };
  });
  const thin = fns.vanWormer(40, 40);
  checks.push({ id: 'Van Wormer, zero-thickness layer', detail: `${thin}`, pass: thin === 0.5 });
  return checks;
}

if (typeof module !== 'undefined') {
  module.exports = { runBenchmarks, runTransientChecks, runLossChecks, pctError };
}
