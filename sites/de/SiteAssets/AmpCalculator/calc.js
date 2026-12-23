// calc.js — Pure thermal calculations
//
// Steady-state rating follows IEC 60287-1-1 / IEC 60287-2-1 (Neher–McGrath
// method), the same basis CYMCAP uses for steady-state ratings. Clause numbers
// are given as "2023 §x (2015 §y)" where the two editions differ.
//
// Losses (Rac, λ1, Wd) and the duct air-gap resistance T4′ are computed here,
// iterated on the sheath and duct-air temperatures. The loss formulas are
// ported from the CIGRE TB 880 notebooks (github.com/frdmendoza/cbl_CIGRE_TB880),
// which reproduce the TB 880 verification cases.
//
// Scope: identical, equally loaded, unarmoured single-core cables with a
// metallic screen or sheath; one trefoil (or one cable) per duct.

const PI2 = 2 * Math.PI;
const MU0_OVER_2PI = 2e-7; // H/m

// Spacing within this fraction of the oversheath OD counts as touching.
const TOUCHING_TOLERANCE = 0.01;

// Volumetric heat capacities (J/m³K). XLPE and PE per IEC 60853-2.
const VOLUMETRIC_HC = {
  copper: 3.45e6, aluminium: 2.5e6, lead: 1.45e6,
  xlpe: 2.4e6, pe: 2.4e6, pvc: 1.7e6, soil: 1.92e6, fill: 2.0e6,
};

// Conductor materials: IEC 60287-1-1 Table 1 temperature coefficient α20 (1/K).
const CONDUCTOR = {
  copper: { alpha20: 3.93e-3 },
  aluminium: { alpha20: 4.03e-3 },
};

// Screen/sheath metals: IEC 60287-1-1 Table 1, ρ20 (Ω·m) and α20 (1/K).
const SCREEN_METAL = {
  copper: { rho20: 1.7241e-8, alpha20: 3.93e-3 },
  aluminium: { rho20: 2.84e-8, alpha20: 4.03e-3 },
  lead: { rho20: 21.4e-8, alpha20: 4.0e-3 },
};

// Skin/proximity coefficients, IEC 60287-1-1 Table 2 (extruded insulation).
const CONDUCTOR_TYPE = {
  round: { ks: 1, kp: 1 },          // round stranded or solid
  milliken: { ks: 0.435, kp: 0.37 }, // copper, 4-segment Milliken
};

// Plastic ducts in soil: IEC 60287-2-1 Table 4 constants for T4′ and
// Table 1 thermal resistivity of the duct wall (K·m/W).
const DUCT_MATERIAL = {
  pe: { U: 1.87, V: 0.312, Y: 0.0037, rho: 3.5, hc: VOLUMETRIC_HC.pe },
  pvc: { U: 1.87, V: 0.312, Y: 0.0037, rho: 6.0, hc: VOLUMETRIC_HC.pvc },
};

// Cross-bonded systems: circulating-loss allowance λ1′ for minor sections of
// unknown length (direct burial / ducts). Commonly quoted from
// IEC 60287-1-1 §2.3.3; check against the standard text.
const CROSS_BONDED_ALLOWANCE = { direct: 0.03, duct: 0.05 };

// Equivalent diameter of the cable group in one duct, IEC 60287-2-1
// 2023 §4.2.6 (2015 §4.2.7.1): 3 cables → 2.15 × cable OD.
const GROUP_DIAMETER_FACTOR = { 1: 1, 3: 2.15 };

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
    nodes.push({ id: 2, row: 0, col: 1, x: -S / 2, z: z0 + r_t / 2, D_outer, isDuct: false, isActive: true, phasesPerNode: 1 }); // Bottom left
    nodes.push({ id: 3, row: 0, col: 2, x: S / 2, z: z0 + r_t / 2, D_outer, isDuct: false, isActive: true, phasesPerNode: 1 }); // Bottom right
  }
  return nodes;
}

// Direct-buried trefoil with cables touching (IEC 60287-2-1 2023 §4.2.4, 2015 §4.2.4.3.2).
function isTouchingTrefoil(p) {
  return p.installMode === 'direct' && p.spacing <= p.dJacket * (1 + TOUCHING_TOLERANCE);
}

// Cables of the node form a touching trefoil: direct-buried touching trefoil,
// or three cables sharing one duct.
function isTouchingGroup(p, node) {
  return node.isDuct ? node.phasesPerNode === 3 : isTouchingTrefoil(p);
}

// Axis spacing s (mm) between the cables of one circuit, used for proximity
// effect, sheath reactance and eddy losses. Single-cable ducts take the duct
// pitch (the three phases are assumed to lie in adjacent ducts).
function phaseSpacing(p, node) {
  if (!node.isDuct) return p.spacing;
  if (node.phasesPerNode === 3) return p.dJacket;
  return p.nCol > 1 ? p.pitchX : p.pitchZ;
}

// Depth to the centre of the cable group (m).
function groupCentreDepth(p) {
  if (p.installMode === 'duct') return (p.depthTop + (p.nRow - 1) * p.pitchZ / 2) / 1000;
  return p.depthTop / 1000;
}

// Depth to the envelope centre L_G (m); defaults to the group centre.
function envelopeCentreDepth(p) {
  return p.envDepth > 0 ? p.envDepth / 1000 : groupCentreDepth(p);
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

// ---------------------------------------------------------------------------
// Losses, IEC 60287-1-1 §2
// ---------------------------------------------------------------------------

// Conductor AC resistance at the temperature limit (Ω/m), §2.1:
// R = R′(1 + ys + yp), R′ = R20(1 + α20(θ − 20)), trefoil proximity formula.
function conductorResistance(p, s_mm) {
  const { ks, kp } = CONDUCTOR_TYPE[p.conductorType];
  const Rdc = (p.R20 / 1000) * (1 + CONDUCTOR[p.material].alpha20 * (p.Tlimit - 20));
  const xs4 = (8 * Math.PI * p.frequency / Rdc * 1e-7 * ks) ** 2;
  const ys = xs4 / (192 + 0.8 * xs4);
  const xp4 = (8 * Math.PI * p.frequency / Rdc * 1e-7 * kp) ** 2;
  const fp = xp4 / (192 + 0.8 * xp4);
  const r = p.dCond / s_mm;
  const yp = fp * r * r * (0.312 * r * r + 1.18 / (fp + 0.27));
  return { R: Rdc * (1 + ys + yp), Rdc, ys, yp, xs: Math.pow(xs4, 0.25) };
}

// Dielectric loss per cable (W/m), §2.2: Wd = ωC·U0²·tanδ,
// C = ε / (18 ln(Di/dc)) × 1e-9 F/m unless a capacitance is entered (µF/km).
function dielectricLoss(p) {
  const C = p.capacitance > 0
    ? p.capacitance * 1e-9
    : (p.epsilon / (18 * Math.log(p.dIns / p.dCond))) * 1e-9;
  const U0 = p.U0 * 1e3;
  return { Wd: PI2 * p.frequency * C * U0 * U0 * p.tanDelta, C };
}

// Metallic screen geometry: mean diameter d (mm), cross-section As (mm²),
// equivalent thickness ts (mm), outer diameter Ds (mm), resistance at 20 °C (Ω/m).
function screenGeometry(p) {
  const d = (p.dIns + p.dSheath) / 2;
  const As = p.screenType === 'tubular'
    ? Math.PI * d * (p.dSheath - p.dIns) / 2
    : p.screenArea;
  const metal = SCREEN_METAL[p.screenMaterial];
  return { d, As, ts: As / (Math.PI * d), Ds: p.dSheath, Rs20: metal.rho20 / (As * 1e-6), metal };
}

// Sheath loss factor λ1 = λ1′ + λ1″ at sheath temperature θs, §2.3.
// Solid bonding: circulating loss (trefoil formula), eddy loss ignored.
// Single-point / cross-bonded: eddy loss (§2.3.6.1, trefoil), plus the
// cross-bonding allowance. Manual: the entered λ.
function sheathLossFactor(p, node, R, thetaS) {
  if (p.bondingType === 'manual') return { lambda1: p.lambdaS, lambdaCirc: NaN, lambdaEddy: NaN, Rs: NaN };

  const s = phaseSpacing(p, node);
  const omega = PI2 * p.frequency;
  const sg = screenGeometry(p);
  const Rs = sg.Rs20 * (1 + sg.metal.alpha20 * (thetaS - 20));

  let lambdaCirc = 0;
  let lambdaEddy = 0;
  if (p.bondingType === 'solid') {
    const X = 2 * omega * 1e-7 * Math.log(2 * s / sg.d);
    lambdaCirc = (Rs / R) / (1 + (Rs / X) ** 2);
  } else {
    if (p.bondingType === 'cross') lambdaCirc = CROSS_BONDED_ALLOWANCE[node.isDuct ? 'duct' : 'direct'];
    const rhoS = sg.metal.rho20 * (1 + sg.metal.alpha20 * (thetaS - 20));
    const beta1 = Math.sqrt(4 * Math.PI * omega / (1e7 * rhoS));
    const m = (omega / Rs) * 1e-7;
    const gs = 1 + (sg.ts / sg.Ds) ** 1.74 * (beta1 * sg.Ds * 1e-3 - 1.6);
    const ratio = sg.d / (2 * s);
    const lambda0 = 3 * (m * m / (1 + m * m)) * ratio * ratio;
    const delta1 = (1.14 * m ** 2.45 + 0.33) * ratio ** (0.92 * m + 1.66);
    lambdaEddy = (Rs / R) * (gs * lambda0 * (1 + delta1) + (beta1 * sg.ts) ** 4 / 12e12);
  }
  return { lambda1: lambdaCirc + lambdaEddy, lambdaCirc, lambdaEddy, Rs };
}

// ---------------------------------------------------------------------------
// Thermal resistances, IEC 60287-2-1 §4
// ---------------------------------------------------------------------------

// T1 (conductor to screen) and T3 (oversheath) per cable (K·m/W).
// The insulation OD is taken over the insulation screen, so the semiconducting
// layers are part of T1 (2023 §4.1.2). Unarmoured: T2 = 0.
// Touching trefoil (direct or three cables in one duct), 2023 §4.2.4:
// T3 × 1.6, and T1 × 1.07 (≤ 35 kV) or × 1.16 (35–150 kV) for wire screens.
function internalResistances(p, node) {
  const touching = isTouchingGroup(p, node);
  const T3factor = touching ? 1.6 : 1;
  let T1factor = 1;
  if (touching && p.screenType === 'wire') T1factor = p.U0 * Math.sqrt(3) <= 35 ? 1.07 : 1.16;
  const T1 = T1factor * (p.rhoIns / PI2) * Math.log(p.dIns / p.dCond);
  const T3 = T3factor * (p.rhoJacket / PI2) * Math.log(p.dJacket / p.dSheath);
  return { T1, T3, T1factor, T3factor };
}

// Duct resistances for the cable group in one duct (K·m/W), 2023 §4.2.6
// (2015 §4.2.7): T4′ = U / [1 + 0.1(V + Y·θm)·De], T4″ = ρ/(2π)·ln(Do/Di).
function ductResistances(p, node, thetaM) {
  const mat = DUCT_MATERIAL[p.ductMaterial];
  const De = GROUP_DIAMETER_FACTOR[node.phasesPerNode] * p.dJacket;
  const T4air = mat.U / (1 + 0.1 * (mat.V + mat.Y * thetaM) * De);
  const T4wall = (mat.rho / PI2) * Math.log(p.dDuct / p.dDuctInner);
  return { T4air, T4wall, De };
}

// External thermal resistance T4 of the cable (direct burial) or duct (duct
// bank) at nodes[idx], referred to the loss of ONE cable in that node:
//   T4 = Tself + Tmut + Tenv, and the rating uses NB × T4.
// With an envelope, Tself and Tmut use the envelope resistivity and Tenv adds
// the correction NL/(2π)·(ρ_soil − ρ_fill)·G_b (2023 §4.2.7, 2015 §4.2.7.4).
function externalResistance(p, nodes, idx) {
  const node = nodes[idx];
  const NB = node.phasesPerNode;
  if (NB === 0) return { T4: 0, Tself: 0, Tmut: 0, Tenv: 0, touching: false };

  const rhoInner = p.envelopeEnabled ? p.rhoFill : p.rhoSoil;
  const touching = isTouchingTrefoil(p);

  let Tself;
  let Tmut = 0;
  if (touching) {
    // 2023 §4.2.4 (2015 §4.2.4.3.2): three touching single-core cables in trefoil,
    // T4 = 1.5/π · ρ · [ln(2u) − 0.630], u = 2L/De, L = depth to trefoil centre.
    // The empirical formula already includes mutual heating.
    const u = 2 * groupCentreDepth(p) / node.D_outer;
    Tself = (1.5 / Math.PI) * rhoInner * (Math.log(2 * u) - 0.630);
  } else {
    // 2023 §4.2.3 (2015 §4.2.3.2): superposition with image sources.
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
    const LG = envelopeCentreDepth(p);
    const totalPhases = nodes.reduce((sum, n) => sum + n.phasesPerNode, 0);
    // Per-cable share of NL/(2π)·(ρ_soil − ρ_fill)·G_b, so NB × Tenv = NL × correction.
    Tenv = ((p.rhoSoil - p.rhoFill) / PI2) * Math.acosh(LG / rb) * (totalPhases / NB);
  }

  return { T4: Tself + Tmut + Tenv, Tself, Tmut, Tenv, touching };
}

// ---------------------------------------------------------------------------
// Rating, IEC 60287-1-1 §1.4.1.1
// ---------------------------------------------------------------------------

// Thermal resistances seen by the conductor loss (Rth_c) and dielectric loss
// (Rth_d), for NB cables sharing a duct (n = 1, T2 = 0, λ2 = 0):
//   Rth_c = T1 + (1 + λ1)·(T3 + NB·(Td + T4))
//   Rth_d = T1/2 + T3 + NB·(Td + T4)
// Td = T4′ + T4″ of the duct and T4 carry the losses of all NB cables.
function ratingResistances(internal, NB, Td, T4, lambda1) {
  const shared = NB * (Td + T4);
  return {
    Rth_c: internal.T1 + (1 + lambda1) * (internal.T3 + shared),
    Rth_d: internal.T1 / 2 + internal.T3 + shared,
  };
}

const RATING_MAX_ITER = 100;
const RATING_TOL = 1e-9;

// Ampacity of the cable at nodes[idx], iterating the sheath temperature
// (sheath resistance → λ1) and the mean duct-air temperature (T4′).
function ampacityAt(p, nodes, idx) {
  const node = nodes[idx];
  const NB = node.phasesPerNode;
  if (NB === 0) return null;

  const ext = externalResistance(p, nodes, idx);
  const internal = internalResistances(p, node);
  const cond = conductorResistance(p, phaseSpacing(p, node));
  const { Wd } = dielectricLoss(p);
  const dThetaMax = p.Tlimit - p.Tambient;

  let thetaS = p.Tlimit - 10;
  let thetaM = (p.Tlimit + p.Tambient) / 2;
  let state = null;
  for (let it = 0; it < RATING_MAX_ITER; it++) {
    const sheath = sheathLossFactor(p, node, cond.R, thetaS);
    const duct = node.isDuct ? ductResistances(p, node, thetaM) : { T4air: 0, T4wall: 0, De: NaN };
    const Td = duct.T4air + duct.T4wall;
    const { Rth_c, Rth_d } = ratingResistances(internal, NB, Td, ext.T4, sheath.lambda1);

    const num = dThetaMax - Wd * Rth_d;
    const I = num > 0 ? Math.sqrt(num / (cond.R * Rth_c)) : 0;

    // Temperatures with all cables at this current (IEC 60287-1-1 §1.4.1.1).
    const Wc = cond.R * I * I;
    const Wt = Wc * (1 + sheath.lambda1) + Wd;
    const thetaDuctOuter = p.Tambient + NB * Wt * ext.T4;
    const thetaDuctInner = thetaDuctOuter + NB * Wt * duct.T4wall;
    const thetaJacket = thetaDuctInner + NB * Wt * duct.T4air;
    const thetaSNew = thetaJacket + Wt * internal.T3;
    const thetaMNew = node.isDuct ? (thetaDuctInner + thetaJacket) / 2 : NaN;

    state = { I, Wc, Wd, ...sheath, ...duct, Td, Rth_c, Rth_d, thetaS: thetaSNew, thetaM: thetaMNew,
      thetaJacket, thetaDuctOuter, iterations: it + 1 };
    const done = Math.abs(thetaSNew - thetaS) < RATING_TOL && (!node.isDuct || Math.abs(thetaMNew - thetaM) < RATING_TOL);
    thetaS = thetaSNew;
    if (node.isDuct) thetaM = thetaMNew;
    if (done || num <= 0) break;
  }

  return { ...state, ...ext, ...internal, Rac: cond.R, Rdc: cond.Rdc, ys: cond.ys, yp: cond.yp, xs: cond.xs };
}

// ---------------------------------------------------------------------------
// Input checks
// ---------------------------------------------------------------------------

// Hard limits throw an Error with a message suitable for the UI; soft limits
// of the methods are returned as warning strings.
function validateParams(p) {
  const warnings = [];
  const positive = {
    'Conductor OD': p.dCond, 'Insulation OD': p.dIns, 'Screen OD': p.dSheath, 'Jacket OD': p.dJacket,
    'DC resistance at 20 °C': p.R20, 'Frequency': p.frequency, 'Insulation ρ': p.rhoIns,
    'Jacket ρ': p.rhoJacket, 'Native soil ρ': p.rhoSoil, 'Depth': p.depthTop,
  };
  for (const [name, v] of Object.entries(positive)) {
    if (!(v > 0)) throw new Error(`${name} must be greater than zero.`);
  }
  if (!(p.dCond < p.dIns && p.dIns < p.dSheath && p.dSheath < p.dJacket)) {
    throw new Error('Diameters must increase: conductor < insulation < screen < jacket.');
  }
  if (!(p.Tlimit > p.Tambient)) throw new Error('Temperature limit must be above the soil temperature.');
  if (!CONDUCTOR[p.material] || !CONDUCTOR_TYPE[p.conductorType] || !SCREEN_METAL[p.screenMaterial]) {
    throw new Error('Unknown conductor or screen material.');
  }
  if (p.screenType === 'wire' && !(p.screenArea > 0)) throw new Error('Screen cross-section must be greater than zero.');
  if (p.U0 < 0 || p.tanDelta < 0 || !(p.epsilon > 0) || p.capacitance < 0) {
    throw new Error('Voltage, tan δ and capacitance cannot be negative; permittivity must be positive.');
  }
  if (p.bondingType === 'manual' && !(p.lambdaS >= 0)) throw new Error('Sheath loss factor λ1 cannot be negative.');

  if (p.installMode === 'duct') {
    if (!(Number.isInteger(p.nRow) && p.nRow >= 1 && Number.isInteger(p.nCol) && p.nCol >= 1)) {
      throw new Error('Rows and columns must be whole numbers of at least 1.');
    }
    if (!DUCT_MATERIAL[p.ductMaterial]) throw new Error('Unknown duct material.');
    if (!(p.dDuctInner > 0 && p.dDuct > p.dDuctInner)) {
      throw new Error('Duct inside diameter must be positive and smaller than the outside diameter.');
    }
    const counts = new Set(Object.values(p.ductTypes || {}));
    if (counts.size === 0) counts.add(3);
    for (const n of counts) {
      if (n > 0 && GROUP_DIAMETER_FACTOR[n] * p.dJacket > p.dDuctInner) {
        throw new Error(`${n === 3 ? 'Three cables (2.15 × jacket OD)' : 'The cable'} must fit inside the duct.`);
      }
    }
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
    if (isTouchingTrefoil(p) && 2 * p.depthTop / p.dJacket < 4) {
      warnings.push('Touching-trefoil formula is valid for u = 2L/De ≥ 4; the cables are shallower than that.');
    }
  }

  if (p.envelopeEnabled) {
    if (!(p.rhoFill > 0)) throw new Error('Envelope ρ must be greater than zero.');
    if (!(p.rhoFill <= p.rhoSoil)) {
      throw new Error('The IEC envelope method needs the envelope ρ to be no higher than the native soil ρ.');
    }
    const aspect = Math.max(p.bankW, p.bankH) / Math.min(p.bankW, p.bankH);
    if (aspect > 3) {
      throw new Error('Envelope aspect ratio must be at most 3:1; IEC 60287-2-1:2023 uses a different method beyond that.');
    }
    const LG = envelopeCentreDepth(p) * 1000;
    if (!(LG - p.bankH / 2 > 0)) throw new Error('The envelope must lie fully below the surface.');
    const groupW = p.installMode === 'duct' ? (p.nCol - 1) * p.pitchX + p.dDuct : p.spacing + p.dJacket;
    const groupTop = p.installMode === 'duct' ? p.depthTop - p.dDuct / 2 : p.depthTop - p.spacing / Math.sqrt(3) - p.dJacket / 2;
    const groupBottom = p.installMode === 'duct'
      ? p.depthTop + (p.nRow - 1) * p.pitchZ + p.dDuct / 2
      : p.depthTop + p.spacing / (2 * Math.sqrt(3)) + p.dJacket / 2;
    if (p.bankW < groupW || LG - p.bankH / 2 > groupTop || LG + p.bankH / 2 < groupBottom) {
      throw new Error('Envelope must enclose all cables/ducts (it is centred horizontally on the group).');
    }
    const rb = equivalentEnvelopeRadius(p.bankW / 1000, p.bankH / 1000);
    if (!(LG / 1000 > rb)) throw new Error('Envelope centre depth must exceed its equivalent radius.');
  }
  return warnings;
}

function groupAmpacity(p) {
  const warnings = validateParams(p);
  const nodes = buildNodes(p);
  const perNode = nodes.map((node, idx) => {
    const res = node.phasesPerNode > 0 ? ampacityAt(p, nodes, idx) : { I: null };
    return { ...node, idx, ...res };
  });

  const activeNodes = perNode.filter(n => n.isActive);
  if (activeNodes.length === 0) throw new Error('All ducts are marked as empty.');

  let worst = activeNodes[0];
  for (const n of activeNodes) if (n.I < worst.I) worst = n;

  if (worst.xs > 2.8) warnings.push('Skin-effect argument xs exceeds 2.8; the IEC ys formula is outside its range.');
  if (worst.iterations >= RATING_MAX_ITER) warnings.push('Temperature iteration did not converge.');

  return { I_group: worst.I, worst, perNode, nodes, warnings };
}

// ---------------------------------------------------------------------------
// Transient: step load at the group rating, IEC 60853-2 method.
//
//   θ(t) = θ_amb + W_d·Rth_d + θ_c(t) + α(t)·θ_e(t)
//
// θ_c(t): cable (and duct) partial transient from the two-loop network of
//         IEC 60853-2 §4.2 (Van Wormer split of insulation/jacket capacity),
//         long-duration form; curves before about 1 h are indicative only.
// θ_e(t): soil partial transient, Kennelly line sources with images
//         (exponential integral), self + mutual heating, IEC 60853-2 §5.
//         With an envelope, the inner terms use the fill properties and the
//         envelope correction is its own Kennelly term (radius r_b, depth L_G)
//         in native soil, so the outer-soil penalty arrives with a delay.
//         Each part ends at its steady-state value, so the curve ends at the
//         steady rating, including the touching-trefoil formula.
// α(t):   attainment factor θ_c(t) / θ_c(∞), IEC 60853-2 §4.3.
// Losses are those at the rating (Rac at θ_max), so early heating is
// slightly overstated. Dielectric losses are taken as steady from t = 0.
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
// Tends to 1/2 as the layer becomes thin.
function vanWormer(dOuter, dInner) {
  const ratio = dOuter / dInner;
  if (!(ratio > 1 + 1e-6)) return 0.5;
  return 1 / (2 * Math.log(ratio)) - 1 / (ratio * ratio - 1);
}

// Thermal diffusivity δ = 1 / (ρ·c_v) (m²/s).
function diffusivity(rho, hc) {
  return 1 / (rho * hc);
}

// Two-loop cable network (IEC 60853-2 §4.2.2, long-duration form), per cable.
// rating: the converged steady-state result of the node (T1, T3, Td, λ1).
function cableNetwork(p, node, rating) {
  const NB = node.phasesPerNode;
  const qs = 1 + rating.lambda1;

  const area = (dO, dI) => (Math.PI / 4) * ((dO / 1000) ** 2 - (dI / 1000) ** 2);
  const sg = screenGeometry(p);
  const screenLayer = area(p.dSheath, p.dIns);
  const metalArea = Math.min(sg.As * 1e-6, screenLayer);
  const Qc = area(p.dCond, 0) * VOLUMETRIC_HC[p.material];
  const Qi = area(p.dIns, p.dCond) * VOLUMETRIC_HC.xlpe;
  const Qs = metalArea * VOLUMETRIC_HC[p.screenMaterial] + (screenLayer - metalArea) * VOLUMETRIC_HC.xlpe;
  const Qj = area(p.dJacket, p.dSheath) * VOLUMETRIC_HC.pe;
  const Qd = node.isDuct ? area(p.dDuct, p.dDuctInner) * DUCT_MATERIAL[p.ductMaterial].hc / NB : 0;
  const pi = vanWormer(p.dIns, p.dCond);
  const pj = vanWormer(p.dJacket, p.dSheath);

  const TA = rating.T1;
  const TB = qs * (rating.T3 + NB * rating.Td);
  const QA = Qc + pi * Qi;
  const QB = (1 - pi) * Qi + (Qs + pj * Qj + Qd) / qs;

  const M0 = 0.5 * (QA * (TA + TB) + QB * TB);
  const N0 = TA * TB * QA * QB;
  if (!(N0 > 0)) {
    // Degenerate network (e.g. zero T3+Td): single RC stage.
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

// Unit-resistivity Kennelly response of the cables/ducts around node
// (self + mutual, weighted by cables per node). t = Infinity gives the steady value.
function kennellyGroup(nodes, node, t, delta) {
  const steady = t === Infinity;
  const r = node.D_outer / 2;
  const term = (rr, dImg) => (steady ? Math.log(dImg / rr) / PI2 : soilStepResponse(t, rr, dImg, delta));
  let g = node.phasesPerNode * term(r, 2 * node.z);
  for (const o of nodes) {
    if (o.id === node.id || !o.isActive) continue;
    const dx = node.x - o.x;
    const d = Math.hypot(dx, node.z - o.z);
    const dImg = Math.hypot(dx, node.z + o.z);
    if (d > 1e-9) g += o.phasesPerNode * term(d, dImg);
  }
  return g;
}

function transientForNode(p, nodes, node, Wc, nPoints) {
  const NB = node.phasesPerNode;
  const rating = node; // perNode entries carry the steady-state result
  const qs = 1 + rating.lambda1;
  const net = cableNetwork(p, node, rating);

  // Inner soil (or fill) part: scaled so it ends at qs·NB·(Tself + Tmut).
  const rhoInner = p.envelopeEnabled ? p.rhoFill : p.rhoSoil;
  const deltaInner = diffusivity(rhoInner, p.envelopeEnabled ? VOLUMETRIC_HC.fill : VOLUMETRIC_HC.soil);
  const innerInf = kennellyGroup(nodes, node, Infinity, deltaInner);
  const innerScale = innerInf > 0 ? (NB * (rating.Tself + rating.Tmut)) / innerInf : 0;

  // Envelope part: line source at the envelope centre, radius r_b, native-soil diffusivity,
  // scaled so it ends at qs·NB·Tenv.
  let rb = 0;
  let LG = 0;
  let envScale = 0;
  const deltaSoil = diffusivity(p.rhoSoil, VOLUMETRIC_HC.soil);
  if (p.envelopeEnabled && rating.Tenv !== 0) {
    rb = equivalentEnvelopeRadius(p.bankW / 1000, p.bankH / 1000);
    LG = envelopeCentreDepth(p);
    envScale = (NB * rating.Tenv) / (Math.log(2 * LG / rb) / PI2);
  }

  const dThetaDiel = rating.Wd * rating.Rth_d;
  const points = [];
  for (let i = 0; i <= nPoints; i++) {
    const t = (i / nPoints) * p.tMaxSeconds;
    const thetaC = Wc * (net.Ta * (1 - Math.exp(-net.a * t)) + net.Tb * (1 - Math.exp(-net.b * t)));
    const alpha = thetaC / (Wc * net.Tinf);
    let soil = innerScale * kennellyGroup(nodes, node, t, deltaInner);
    if (envScale !== 0) soil += envScale * soilStepResponse(t, rb, 2 * LG, deltaSoil);
    const thetaE = Wc * qs * soil;
    const dTheta = dThetaDiel + thetaC + alpha * thetaE;
    points.push({ t, dTheta, T: p.Tambient + dTheta });
  }
  return { points, tauA: 1 / net.a, tauB: net.b > 0 ? 1 / net.b : Infinity };
}

function transientAll(p) {
  const g = groupAmpacity(p);
  const nPoints = p.nPoints || 300;

  const series = g.perNode.filter(node => node.isActive).map((node) => {
    // All cables carry the group current; losses use the node's own Rac.
    const Wc = g.I_group * g.I_group * node.Rac;
    const curve = transientForNode(p, g.nodes, node, Wc, nPoints);
    return {
      idx: node.idx,
      label: node.isDuct ? `Duct ${node.id} (R${node.row + 1}C${node.col + 1})` : `Phase ${['A', 'B', 'C'][node.col]}`,
      isWorst: node.idx === g.worst.idx,
      ...curve,
    };
  });

  return { I_group: g.I_group, worstIdx: g.worst.idx, series, warnings: g.warnings };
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
