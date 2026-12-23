// run-node.js — Command-line benchmark run: `node tests/run-node.js`
// Loads calc.js (a browser script with global functions) into a VM context.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const calcPath = process.argv[2] || path.join(__dirname, '..', 'calc.js');
const context = vm.createContext({ Math, console });
vm.runInContext(fs.readFileSync(calcPath, 'utf8') + '\nObject.assign(this, { groupAmpacity, transientAll, expIntE1, conductorResistance, sheathLossFactor, ductResistances, dielectricLoss, vanWormer });', context);

const { BENCHMARK_DEFAULTS, BENCHMARK_CASES, TRANSIENT_EXTRA_CASES } = require('./cases.js');
const { runBenchmarks, runTransientChecks, runLossChecks } = require('./runner.js');

const fmt = (v, d) => (Number.isFinite(v) ? v.toFixed(d) : '—');
const results = runBenchmarks(BENCHMARK_CASES, BENCHMARK_DEFAULTS, context.groupAmpacity);

console.log('Case            Ref I (A)  Calc I (A)  Err I %   Ref T4   Calc T4  Err T4 %  Result');
for (const r of results) {
  console.log(
    r.id.padEnd(15),
    fmt(r.expected.I_group, 1).padStart(9),
    fmt(r.I_group, 1).padStart(11),
    fmt(r.errI, 2).padStart(8),
    fmt(r.expected.T4, 4).padStart(8),
    fmt(r.T4, 4).padStart(9),
    fmt(r.errT4, 2).padStart(9),
    ' ' + (r.error ? 'ERROR: ' + r.error : r.pass ? 'PASS' : 'FAIL'),
  );
}
const failed = results.filter(r => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} within tolerance`);

const lossChecks = runLossChecks(BENCHMARK_CASES, BENCHMARK_DEFAULTS, context);
console.log('\nLoss and duct checks');
for (const c of lossChecks) console.log(' ', c.id.padEnd(32), c.detail.padEnd(36), c.pass ? 'PASS' : 'FAIL');
const failedLoss = lossChecks.filter(c => !c.pass).length;
console.log(`\n${lossChecks.length - failedLoss}/${lossChecks.length} loss and duct checks passed`);

const checks = runTransientChecks([...BENCHMARK_CASES, ...TRANSIENT_EXTRA_CASES], BENCHMARK_DEFAULTS, context.transientAll, context.expIntE1);
console.log('\nTransient checks');
for (const c of checks) console.log(' ', c.id.padEnd(24), c.detail.padEnd(36), c.pass ? 'PASS' : 'FAIL');
const failedChecks = checks.filter(c => !c.pass).length;
console.log(`\n${checks.length - failedChecks}/${checks.length} transient checks passed`);
process.exitCode = failed || failedLoss || failedChecks ? 1 : 0;
