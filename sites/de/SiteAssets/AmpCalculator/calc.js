// calc.js — Pure thermal calculations
//
// Steady-state rating follows IEC 60287-1-1 / 60287-2-1 (Neher–McGrath method),
// the same basis CYMCAP uses for steady-state ratings.

const PI2 = 2 * Math.PI;

// Spacing within this fraction of the oversheath OD counts as touching.
const TOUCHING_TOLERANCE = 0.01;

const VOLUMETRIC_HC = {
  copper: 3.44e6, aluminum: 2.43e6, lead: 1.47e6,
  xlpe: 1.84e6, pe: 1.92e6, soil: 1.92e6, concrete: 2.0e6,
};

function buildNodes(p) {
  const nodes = [];
  
  if (p.installMode === 'duct') {
    const D_outer = p.dDuct / 1000;
    const px = p.pitchX / 1000;
    const pz = p.pitchZ / 1000;
    const z0 = p.depthTop / 1000;
    let id = 1;
    for (let r = 0; r < p.nRow; r++) {
      for (let c = 0; c < p.nCol; c++) {
        const key = `${r},${c}`;
        const phases = p.ductTypes && p.ductTypes[key] !== undefined ? p.ductTypes[key] : 3;
        nodes.push({
          id: id++, row: r, col: c, x: c * px, z: z0 + r * pz,
          D_outer, isDuct: true, isActive: phases > 0, phasesPerNode: phases,
        });
      }
    }
  } else {
    const D_outer = p.dJacket / 1000;
    const S = p.spacing / 1000; 
    const r_t = S / Math.sqrt(3);
    const z0 = p.depthTop / 1000;

    nodes.push({ id: 1, row: 0, col: 0, x: 0, z: z0 - r_t, D_outer, isDuct: false, isActive: true, phasesPerNode: 1 }); // Top
    nodes.push({ id: 2, row: 0, col: 1, x: -S/2, z: z0 + r_t/2, D_outer, isDuct: false, isActive: true, phasesPerNode: 1 }); // Bottom Left
    nodes.push({ id: 3, row: 0, col: 2, x: S/2, z: z0 + r_t/2, D_outer, isDuct: false, isActive: true, phasesPerNode: 1 }); // Bottom Right
  }
  return nodes;
}

// Direct-buried trefoil with cables touching (IEC 60287-2-1 §4.2.4.3.2 applies).
function isTouchingTrefoil(p) {
  return p.installMode === 'direct' && p.spacing <= p.dJacket * (1 + TOUCHING_TOLERANCE);
}

// Depth to the centre of the cable group, used as the envelope centre depth L_G (m).
// The envelope is assumed centred on the group (duct grid or trefoil).
function groupCentreDepth(p) {
  if (p.installMode === 'duct') return (p.depthTop + (p.nRow - 1) * p.pitchZ / 2) / 1000;
  return p.depthTop / 1000;
}

// Neher–McGrath / IEC 60287-2-1 equivalent radius r_b of a rectangular envelope.
function equivalentEnvelopeRadius(bankW_m, bankH_m) {
  const x = Math.min(bankW_m, bankH_m);
  const y = Math.max(bankW_m, bankH_m);
  if (!(x > 0) || !(y > 0)) throw new Error('Envelope dimensions must be positive');
  const f = (x / y) * (4 / Math.PI - x / y);
  return (x / 2) * Math.pow(1 + (y / x) ** 2, f / 2);
}

// IEC 60287-2-1 geometric factor ln(u + sqrt(u² − 1)) = acosh(u), u = 2L/D.
function geometricFactor(depth_m, diameter_m) {
  return Math.acosh(2 * depth_m / diameter_m);
}

function internalResistances(p) {
  const dC = p.dCond / 1000;
  const dI = p.dIns / 1000;
  const dS = p.dSheath / 1000;
  const dJ = p.dJacket / 1000;

  const T1 = (p.rhoIns / PI2) * Math.log(dI / dC);
  const T2 = (p.rhoBed / PI2) * Math.log(dS / dI);
  // IEC 60287-2-1 §4.2.4.3.2: oversheath T3 × 1.6 for touching trefoil.
  const T3factor = isTouchingTrefoil(p) ? 1.6 : 1;
  const T3 = T3factor * (p.rhoJacket / PI2) * Math.log(dJ / dS);
  return { T1, T2, T3, T3factor };
}

// External thermal resistance T4 of the cable (direct burial) or duct (duct
// bank) at nodes[idx], referred to the loss of ONE cable in that node:
//   T4 = Tself + Tmut + Tenv, and the rating uses NB × T4.
// With an envelope, Tself and Tmut use the envelope resistivity and Tenv adds
// the IEC 60287-2-1 §4.2.7.4 correction N/(2π)·(ρ_soil − ρ_fill)·G_b.
function externalResistance(p, nodes, idx) {
  const node = nodes[idx];
  const NB = node.phasesPerNode;
  if (NB === 0) return { T4: 0, Tself: 0, Tmut: 0, Tenv: 0, touching: false };

  const rhoInner = p.envelopeEnabled ? p.rhoFill : p.rhoSoil;
  const touching = isTouchingTrefoil(p);

  let Tself;
  let Tmut = 0;
  if (touching) {
    // IEC 60287-2-1 §4.2.4.3.2: three touching single-core cables in trefoil,
    // T4 = 1.5/π · ρ · [ln(2u) − 0.630], u = 2L/De, L = depth to trefoil centre.
    // The empirical formula already includes mutual heating.
    const u = 2 * groupCentreDepth(p) / node.D_outer;
    Tself = (1.5 / Math.PI) * rhoInner * (Math.log(2 * u) - 0.630);
  } else {
    // IEC 60287-2-1 §4.2.3.2: superposition with image sources.
    Tself = (rhoInner / PI2) * geometricFactor(node.z, node.D_outer);
    let mutualLog = 0;
    for (let q = 0; q < nodes.length; q++) {
      if (q === idx) continue;
      const o = nodes[q];
      if (!o.isActive) continue;
      const NA = o.phasesPerNode;
      const dx = node.x - o.x;
      const d = Math.hypot(dx, node.z - o.z);
      const dImg = Math.hypot(dx, node.z + o.z);
      if (d > 1e-9) mutualLog += (NA / NB) * Math.log(dImg / d);
    }
    Tmut = (rhoInner / PI2) * mutualLog;
  }

  let Tenv = 0;
  if (p.envelopeEnabled) {
    const rb = equivalentEnvelopeRadius(p.bankW / 1000, p.bankH / 1000);
    const LG = groupCentreDepth(p);
    if (!(LG > rb)) {
      throw new Error('Envelope centre depth must exceed its equivalent radius. Increase depth or reduce envelope.');
    }
    const totalPhases = nodes.reduce((sum, n) => sum + n.phasesPerNode, 0);
    // Per-cable share of N/(2π)·(ρ_soil − ρ_fill)·G_b, so NB × Tenv = N × correction.
    Tenv = ((p.rhoSoil - p.rhoFill) / PI2) * Math.acosh(LG / rb) * (totalPhases / NB);
  }

  return { T4: Tself + Tmut + Tenv, Tself, Tmut, Tenv, touching };
}

// Thermal resistances seen by the conductor loss (Rth_c) and dielectric loss
// (Rth_d) per IEC 60287-1-1 §1.4.1.1, for NB cables sharing a duct:
//   Rth_c = T1 + (1 + λ)·(T2 + T3 + NB·(Td + T4))
//   Rth_d = T1/2 + T2 + T3 + NB·(Td + T4)
// Td (air gap + duct wall) and T4 carry the losses of all NB cables in the duct.
function ratingResistances(p, node, T4) {
  const NB = node.phasesPerNode;
  const { T1, T2, T3 } = internalResistances(p);
  const Td = node.isDuct ? p.Tduct : 0;
  const shared = NB * (Td + T4);
  return {
    Rth_c: T1 + (1 + p.lambdaS) * (T2 + T3 + shared),
    Rth_d: T1 / 2 + T2 + T3 + shared,
  };
}

function ampacityAt(p, nodes, idx) {
  const node = nodes[idx];
  if (node.phasesPerNode === 0) return null;

  const { T4 } = externalResistance(p, nodes, idx);
  const { Rth_c, Rth_d } = ratingResistances(p, node, T4);
  const Rac = p.Rac / 1000;

  const num = (p.Tlimit - p.Tambient) - p.Wdielectric * Rth_d;
  const den = Rac * Rth_c;

  if (num <= 0) return 0;
  if (den <= 0) return Infinity;
  return Math.sqrt(num / den);
}

// Input checks for the geometry and limits the model is valid for.
// Throws an Error with a message suitable for the UI.
function validateParams(p) {
  const positive = {
    'Conductor OD': p.dCond, 'Insulation OD': p.dIns, 'Sheath OD': p.dSheath, 'Jacket OD': p.dJacket,
    'AC resistance': p.Rac, 'Insulation ρ': p.rhoIns, 'Native soil ρ': p.rhoSoil, 'Depth': p.depthTop,
  };
  for (const [name, v] of Object.entries(positive)) {
    if (!(v > 0)) throw new Error(`${name} must be greater than zero.`);
  }
  if (!(p.dCond < p.dIns && p.dIns <= p.dSheath && p.dSheath <= p.dJacket)) {
    throw new Error('Diameters must increase: conductor < insulation ≤ sheath ≤ jacket.');
  }
  if (!(p.Tlimit > p.Tambient)) throw new Error('Temperature limit must be above the soil temperature.');
  if (p.lambdaS < 0 || p.Wdielectric < 0 || p.rhoBed < 0 || p.rhoJacket < 0) {
    throw new Error('Loss factors and resistivities cannot be negative.');
  }

  if (p.installMode === 'duct') {
    if (!(Number.isInteger(p.nRow) && p.nRow >= 1 && Number.isInteger(p.nCol) && p.nCol >= 1)) {
      throw new Error('Rows and columns must be whole numbers of at least 1.');
    }
    if (!(p.dDuct > 0)) throw new Error('Duct OD must be greater than zero.');
    if (p.Tduct < 0) throw new Error('Duct thermal resistance cannot be negative.');
    if ((p.nCol > 1 && p.pitchX < p.dDuct) || (p.nRow > 1 && p.pitchZ < p.dDuct)) {
      throw new Error('Duct pitch must be at least the duct OD (ducts would overlap).');
    }
    if (!(p.depthTop > p.dDuct / 2)) throw new Error('Top duct must be fully below the surface.');
  } else {
    if (!(p.spacing >= p.dJacket * (1 - TOUCHING_TOLERANCE))) {
      throw new Error('Cable spacing must be at least the jacket OD (cables would overlap).');
    }
    const topDepth = p.depthTop - p.spacing / Math.sqrt(3);
    if (!(topDepth > p.dJacket / 2)) throw new Error('Top cable must be fully below the surface.');
  }

  if (p.envelopeEnabled) {
    if (!(p.rhoFill > 0)) throw new Error('Envelope ρ must be greater than zero.');
    const groupW = p.installMode === 'duct' ? (p.nCol - 1) * p.pitchX + p.dDuct : p.spacing + p.dJacket;
    const groupH = p.installMode === 'duct'
      ? (p.nRow - 1) * p.pitchZ + p.dDuct
      : p.spacing * Math.sqrt(3) / 2 + p.dJacket;
    if (p.bankW < groupW || p.bankH < groupH) {
      throw new Error(`Envelope must enclose all cables/ducts (needs at least ${groupW.toFixed(0)} × ${groupH.toFixed(0)} mm).`);
    }
  }
}

function groupAmpacity(p) {
  validateParams(p);
  const nodes = buildNodes(p);
  const perNode = nodes.map((node, idx) => {
    const res = externalResistance(p, nodes, idx);
    const I = ampacityAt(p, nodes, idx);
    return { ...node, idx, I, ...res };
  });

  const activeNodes = perNode.filter(n => n.isActive);
  if (activeNodes.length === 0) throw new Error('All ducts are marked as empty.');

  let worst = activeNodes[0];
  for (const n of activeNodes) if (n.I < worst.I) worst = n;

  return { I_group: worst.I, worst, perNode, nodes };
}

// ---------------------------------------------------------------------------
// Transient: step load at the group rating, IEC 60853-2 method.
//
//   θ(t) = θ_amb + W_d·Rth_d + θ_c(t) + α(t)·θ_e(t)
//
// θ_c(t): cable (and duct) partial transient from the two-loop network of
//         IEC 60853-2 §4.2 (Van Wormer split of insulation/jacket capacity).
// θ_e(t): soil partial transient, Kennelly line sources with images
//         (exponential integral), self + mutual heating, IEC 60853-2 §5.
//         Its final value is scaled to the steady-state NB·T4, so the curve
//         ends exactly at the steady rating, including the touching-trefoil
//         formula and envelope correction.
// α(t):   attainment factor θ_c(t) / θ_c(∞), IEC 60853-2 §4.3.
// Dielectric losses are taken as already in steady state at t = 0.
//
// E1 and the step response are ported from ARelaxedScholar/cyclic-thermal
// (src/expint.rs): power series for x ≤ 1, Lentz continued fraction above.
// ---------------------------------------------------------------------------

const EULER_GAMMA = 0.5772156649015329;

// Exponential integral E1(x) = −Ei(−x), x > 0.
function expIntE1(x) {
  if (x > 700) return 0;
  if (x <= 1) {
    let sum = 0;
    let term = 1;
    for (let k = 1; k <= 32; k++) {
      term *= -x / k;
      const add = term / k;
      sum += add;
      if (Math.abs(add) < 1e-16 * (1 + Math.abs(sum))) break;
    }
    return -EULER_GAMMA - Math.log(x) - sum;
  }
  const tiny = 1e-300;
  let b = x + 1;
  let c = 1 / tiny;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 200; i++) {
    const a = -(i * i);
    b += 2;
    d = a * d + b;
    if (Math.abs(d) < tiny) d = tiny;
    c = b + a / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return Math.exp(-x) * h;
}

// Unit-resistivity Kennelly step response between radius r and image distance dImg:
// g(t) = [E1(r²/4δt) − E1(dImg²/4δt)] / (4π); g(∞) = ln(dImg/r) / (2π).
function soilStepResponse(t, r, dImg, delta) {
  if (t <= 0) return 0;
  const denom = 4 * delta * t;
  return Math.max(0, expIntE1((r * r) / denom) - expIntE1((dImg * dImg) / denom)) / (4 * Math.PI);
}

// Van Wormer coefficient for splitting a layer's heat capacity (IEC 60853-2 §4.2.1).
function vanWormer(dOuter, dInner) {
  const ratio = dOuter / dInner;
  return 1 / (2 * Math.log(ratio)) - 1 / (ratio * ratio - 1);
}

// Soil thermal diffusivity δ = 1 / (ρ·c_v) (m²/s).
function soilDiffusivity(p) {
  return 1 / (p.rhoSoil * VOLUMETRIC_HC.soil);
}

// Two-loop cable network (IEC 60853-2 §4.2.2, long-duration form), per cable.
// Td is referred to one cable's loss (× NB), like the steady-state rating.
function cableNetwork(p, node) {
  const NB = node.phasesPerNode;
  const { T1, T2, T3 } = internalResistances(p);
  const Td = node.isDuct ? p.Tduct : 0;
  const qs = 1 + p.lambdaS;

  const area = (dO, dI) => (Math.PI / 4) * ((dO / 1000) ** 2 - (dI / 1000) ** 2);
  const Qc = area(p.dCond, 0) * VOLUMETRIC_HC[p.material];
  const Qi = area(p.dIns, p.dCond) * VOLUMETRIC_HC.xlpe;
  const Qs = area(p.dSheath, p.dIns) * VOLUMETRIC_HC.lead;
  const Qj = area(p.dJacket, p.dSheath) * VOLUMETRIC_HC.pe;
  const pi = vanWormer(p.dIns, p.dCond);
  const pj = vanWormer(p.dJacket, p.dSheath);

  const TA = T1;
  const TB = qs * (T2 + T3 + NB * Td);
  const QA = Qc + pi * Qi;
  const QB = (1 - pi) * Qi + (Qs + pj * Qj) / qs;

  const M0 = 0.5 * (QA * (TA + TB) + QB * TB);
  const N0 = TA * TB * QA * QB;
  if (!(N0 > 0)) {
    // Degenerate network (e.g. zero T2+T3+Td): single RC stage.
    const tau = (TA + TB) * (QA + QB);
    return { Ta: TA + TB, Tb: 0, a: 1 / tau, b: 0, Tinf: TA + TB };
  }
  const root = Math.sqrt(M0 * M0 - N0);
  const a = (M0 + root) / N0;
  const b = (M0 - root) / N0;
  const Ta = (1 / (a - b)) * (1 / QA - b * (TA + TB));
  const Tb = TA + TB - Ta;
  return { Ta, Tb, a, b, Tinf: TA + TB };
}

// Soil response for the cable/duct at node, referred to one cable's conductor
// loss (includes qs and NB), unscaled Kennelly form.
function soilResponse(p, nodes, node, t, delta) {
  const qs = 1 + p.lambdaS;
  const r = node.D_outer / 2;
  let g = node.phasesPerNode * soilStepResponse(t, r, 2 * node.z, delta);
  for (const o of nodes) {
    if (o.id === node.id || !o.isActive) continue;
    const dx = node.x - o.x;
    const d = Math.hypot(dx, node.z - o.z);
    const dImg = Math.hypot(dx, node.z + o.z);
    if (d > 1e-9) g += o.phasesPerNode * soilStepResponse(t, d, dImg, delta);
  }
  return qs * (p.envelopeEnabled ? p.rhoFill : p.rhoSoil) * g;
}

function soilResponseSteady(p, nodes, node) {
  const qs = 1 + p.lambdaS;
  let g = node.phasesPerNode * Math.log(4 * node.z / node.D_outer) / PI2;
  for (const o of nodes) {
    if (o.id === node.id || !o.isActive) continue;
    const dx = node.x - o.x;
    const d = Math.hypot(dx, node.z - o.z);
    const dImg = Math.hypot(dx, node.z + o.z);
    if (d > 1e-9) g += o.phasesPerNode * Math.log(dImg / d) / PI2;
  }
  return qs * (p.envelopeEnabled ? p.rhoFill : p.rhoSoil) * g;
}

function transientForNode(p, nodes, node, Wc, nPoints) {
  const NB = node.phasesPerNode;
  const { T4 } = externalResistance(p, nodes, node.idx);
  const { Rth_d } = ratingResistances(p, node, T4);
  const net = cableNetwork(p, node);
  const delta = soilDiffusivity(p);

  // Scale the Kennelly shape so θ_e(∞) = qs·NB·T4 (steady-state value).
  const steadyExt = (1 + p.lambdaS) * NB * T4;
  const kennellyInf = soilResponseSteady(p, nodes, node);
  const extScale = kennellyInf > 0 ? steadyExt / kennellyInf : 1;

  const dThetaDiel = p.Wdielectric * Rth_d;
  const points = [];
  for (let i = 0; i <= nPoints; i++) {
    const t = (i / nPoints) * p.tMaxSeconds;
    const thetaC = Wc * (net.Ta * (1 - Math.exp(-net.a * t)) + net.Tb * (1 - Math.exp(-net.b * t)));
    const alpha = thetaC / (Wc * net.Tinf);
    const thetaE = Wc * extScale * soilResponse(p, nodes, node, t, delta);
    const dTheta = dThetaDiel + thetaC + alpha * thetaE;
    points.push({ t, dTheta, T: p.Tambient + dTheta });
  }
  return { points, tauA: 1 / net.a, tauB: net.b > 0 ? 1 / net.b : Infinity };
}

function transientAll(p) {
  const g = groupAmpacity(p);
  const Rac = p.Rac / 1000;
  const Wc = g.I_group * g.I_group * Rac;
  const nPoints = p.nPoints || 300;

  const series = g.perNode.filter(node => node.isActive).map((node) => {
    const curve = transientForNode(p, g.nodes, node, Wc, nPoints);
    return {
      idx: node.idx,
      label: node.isDuct ? `Duct ${node.id} (R${node.row+1}C${node.col+1})` : `Phase ${['A','B','C'][node.col]}`,
      isWorst: node.idx === g.worst.idx,
      ...curve,
    };
  });

  return { I_group: g.I_group, Wc, worstIdx: g.worst.idx, series };
}

// Group ampacity as one input varies; invalid points return I = null.
function sweep(p, field, from, to, nSteps) {
  const out = [];
  for (let i = 0; i <= nSteps; i++) {
    const v = from + (i / nSteps) * (to - from);
    try {
      const g = groupAmpacity({ ...p, [field]: v });
      out.push({ x: v, I: Number.isFinite(g.I_group) ? g.I_group : null });
    } catch {
      out.push({ x: v, I: null });
    }
  }
  return out;
}