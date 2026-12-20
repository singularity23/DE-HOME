// cases.js — Benchmark cases for calc.js
//
// Each case lists the full input set (same keys as readParams() in app.js)
// and the reference results it must match within tolerancePct.
//
// expected.I_group     : reference ampacity per conductor (A)
// expected.T4          : optional reference external thermal resistance of the
//                        limiting cable (K·m/W), compared with worst.T4
//
// To add a CYMCAP case: copy CYMCAP_TEMPLATE below, fill in the inputs exactly
// as entered in CYMCAP and the CYMCAP ampacity, then add it to BENCHMARK_CASES.

const BENCHMARK_DEFAULTS = {
  installMode: 'direct',
  spacing: 44,
  nCol: 3, nRow: 2,
  pitchX: 300, pitchZ: 300,
  dCond: 20.5, dIns: 36.5, dSheath: 39.5, dJacket: 43.5,
  crossSection: 300,
  material: 'copper',
  Rac: 0.082,
  rhoIns: 3.5, rhoBed: 1.0, rhoJacket: 6.0,
  dDuct: 110, Tduct: 0.3,
  lambdaS: 0.05,
  Wdielectric: 0.5,
  depthTop: 1000,
  Tlimit: 90,
  Tambient: 20,
  rhoSoil: 1.2,
  envelopeEnabled: false,
  bankW: 1000, bankH: 800, rhoFill: 0.85,
  ductTypes: {},
  tMaxSeconds: 24 * 3600,
  nPoints: 300,
};

// Solve a layer resistivity so that rho/(2π)·ln(dOuter/dInner) equals the
// target thermal resistance. Used to reproduce reference T1/T3 values exactly,
// so a comparison isolates the external thermal resistance T4.
function rhoForLayer(T_target, dInner, dOuter) {
  return (2 * Math.PI * T_target) / Math.log(dOuter / dInner);
}

// CIGRE TB 880 (2022), Case 0-1: 132 kV 630 mm² Cu XLPE, Al sheath,
// three single-core cables in touching trefoil, direct buried at L = 1000 mm,
// soil ρ = 1 K·m/W, θa = 20 °C, θmax = 90 °C. Diameters (mm):
// conductor 30.3, insulation screen 66.9, sheath 68.5, oversheath 75.5.
// Reference values from frdmendoza/cbl_CIGRE_TB880 notebooks
// (https://github.com/frdmendoza/cbl_CIGRE_TB880), which reproduce TB 880.
const TB880_CASE01_BASE = {
  installMode: 'direct',
  spacing: 75.5,                 // touching: centre spacing = oversheath OD
  dCond: 30.3, dIns: 66.9, dSheath: 68.5, dJacket: 75.5,
  crossSection: 630,
  material: 'copper',
  Rac: 0.0395215264,             // Ω/km at 90 °C (TB 880 converged R)
  rhoIns: rhoForLayer(0.4198714890, 30.3, 66.9),   // T1 = 0.41987 K·m/W
  rhoBed: 1e-9,                  // T2 = 0 (unarmoured; metal sheath)
  rhoJacket: rhoForLayer(0.0541996092, 68.5, 75.5), // T3 before ×1.6 (calc.js applies it)
  Wdielectric: 0.3851382172,
  depthTop: 1000,                // depth to trefoil centre
  Tlimit: 90, Tambient: 20,
  rhoSoil: 1.0,
  envelopeEnabled: false,
};

const BENCHMARK_CASES = [
  {
    id: 'TB880-0-1',
    source: 'CIGRE TB 880 Case 0-1 (both-ends bonded)',
    params: { ...TB880_CASE01_BASE, lambdaS: 0.2939044196 },
    expected: { I_group: 821.776, T4: 1.5946928925 },
    tolerancePct: 2,
  },
  {
    id: 'TB880-0-1-SPB',
    source: 'CIGRE TB 880 Case 0-1, 4.6.3 single-point bonding',
    params: { ...TB880_CASE01_BASE, lambdaS: 0.0777048320 },
    expected: { I_group: 886.175, T4: 1.5946928925 },
    tolerancePct: 2,
  },
  {
    id: 'TB880-0-1-ECL',
    source: 'CIGRE TB 880 Case 0-1, 4.6.4 with eddy-current losses',
    params: { ...TB880_CASE01_BASE, lambdaS: 0.3662940220 },
    expected: { I_group: 803.160, T4: 1.5946928925 },
    tolerancePct: 2,
  },
  // CYMCAP cases go here (see CYMCAP_TEMPLATE).
];

const CYMCAP_TEMPLATE = {
  id: 'CYMCAP-XX',
  source: 'CYMCAP study <file name>, <description>',
  params: {
    installMode: 'duct',          // 'duct' or 'direct'
    nCol: 3, nRow: 2, pitchX: 300, pitchZ: 300,
    ductTypes: { '0,0': 3, '0,1': 3, '0,2': 3, '1,0': 3, '1,1': 3, '1,2': 3 },
    dCond: 0, dIns: 0, dSheath: 0, dJacket: 0,
    Rac: 0, lambdaS: 0, Wdielectric: 0,
    rhoIns: 3.5, rhoBed: 1.0, rhoJacket: 3.5,
    dDuct: 0, Tduct: 0,
    depthTop: 0, Tlimit: 90, Tambient: 20, rhoSoil: 1.0,
    envelopeEnabled: true, bankW: 0, bankH: 0, rhoFill: 0,
  },
  expected: { I_group: 0 },
  tolerancePct: 2,
};

if (typeof module !== 'undefined') {
  module.exports = { BENCHMARK_DEFAULTS, BENCHMARK_CASES, CYMCAP_TEMPLATE, rhoForLayer };
}
