// app.js — DOM wiring

const $ = id => document.getElementById(id);
let lastTransient = null;

function updateDuctGridUI() {
  const nRow = +$('nRow').value;
  const nCol = +$('nCol').value;
  const container = $('ductGrid');
  
  const prevState = {};
  container.querySelectorAll('select').forEach(sel => {
    prevState[`${sel.dataset.row},${sel.dataset.col}`] = sel.value;
  });

  container.innerHTML = '';
  container.style.gridTemplateColumns = `repeat(${nCol}, minmax(0, 1fr))`;

  for (let r = 0; r < nRow; r++) {
    for (let c = 0; c < nCol; c++) {
      const key = `${r},${c}`;
      const div = document.createElement('div');
      div.className = 'grid-cell';
      
      const label = document.createElement('div');
      label.textContent = `R${r+1}C${c+1}`;
      label.style.marginBottom = '2px';
      
      const sel = document.createElement('select');
      sel.dataset.row = r;
      sel.dataset.col = c;
      sel.innerHTML = `
        <option value="3">Trefoil</option>
        <option value="1">Single</option>
        <option value="0">Empty</option>
      `;
      
      sel.value = prevState[key] !== undefined ? prevState[key] : "3";
      
      const applyClass = () => {
        div.className = 'grid-cell ' + 
          (sel.value === '0' ? 'empty' : sel.value === '1' ? 'single' : 'trefoil');
      };
      
      sel.addEventListener('change', applyClass);
      applyClass();

      div.appendChild(label);
      div.appendChild(sel);
      container.appendChild(div);
    }
  }
}

$('installMode').addEventListener('change', () => {
  const mode = $('installMode').value;
  if (mode === 'duct') {
    $('gridConfig').style.display = 'block';
    $('ductGridConfig').style.display = 'block';
    $('ductConfig').style.display = 'block';
    $('spacingLabel').style.display = 'none';
    $('modeHint').textContent = 'Duct bank: each grid position is one duct holding a trefoil of 3 cables or a single cable.';
  } else {
    $('gridConfig').style.display = 'none';
    $('ductGridConfig').style.display = 'none';
    $('ductConfig').style.display = 'none';
    $('spacingLabel').style.display = 'flex';
    $('modeHint').textContent = 'Trefoil: use the distance between adjacent cable centres (jacket OD for touching cables).';
  }
  updateSweepOptions();
});

const BONDING_HINTS = {
  solid: 'λ1 is computed: circulating-current loss for trefoil (IEC 60287-1-1 §2.3.1); eddy loss neglected.',
  single: 'λ1 is computed: eddy-current loss only (IEC 60287-1-1 §2.3.6).',
  cross: 'λ1 is computed: eddy-current loss plus a circulating-loss allowance of 0.03 (direct) or 0.05 (ducts) for unknown minor-section lengths.',
  manual: 'Enter the total λ1 = λ1′ + λ1″, e.g. from CYMCAP.',
};

$('bondingType').addEventListener('change', () => {
  const type = $('bondingType').value;
  $('lambdaLabel').style.display = type === 'manual' ? 'flex' : 'none';
  $('bondingHint').textContent = BONDING_HINTS[type];
});

$('screenType').addEventListener('change', () => {
  $('screenAreaLabel').style.display = $('screenType').value === 'wire' ? 'flex' : 'none';
});

function readParams() {
  const tMaxHours = +$('tMaxHours').value || 24;
  const installMode = $('installMode').value;
  
  const ductTypes = {};
  if (installMode === 'duct') {
    document.querySelectorAll('#ductGrid select').forEach(sel => {
      ductTypes[`${sel.dataset.row},${sel.dataset.col}`] = +sel.value;
    });
  }

  return {
    installMode,
    spacing: +$('spacing').value,
    nCol: +$('nCol').value, nRow: +$('nRow').value,
    pitchX: +$('pitchX').value, pitchZ: +$('pitchZ').value,
    dCond: +$('dCond').value, dIns: +$('dIns').value,
    dSheath: +$('dSheath').value, dJacket: +$('dJacket').value,
    material: $('material').value, conductorType: $('conductorType').value,
    R20: +$('R20').value, frequency: +$('frequency').value,
    screenType: $('screenType').value, screenMaterial: $('screenMaterial').value,
    screenArea: +$('screenArea').value,
    rhoIns: +$('rhoIns').value, rhoJacket: +$('rhoJacket').value,
    ductMaterial: $('ductMaterial').value,
    dDuct: +$('dDuct').value, dDuctInner: +$('dDuctInner').value,
    bondingType: $('bondingType').value,
    lambdaS: +$('lambdaS').value,
    U0: +$('U0').value, epsilon: +$('epsilon').value,
    tanDelta: +$('tanDelta').value, capacitance: +$('capacitance').value,
    depthTop: +$('depthTop').value,
    Tlimit: +$('Tlimit').value,
    Tambient: +$('Tambient').value,
    rhoSoil: +$('rhoSoil').value,
    envelopeEnabled: $('envelopeEnabled').checked,
    bankW: +$('bankW').value, bankH: +$('bankH').value, rhoFill: +$('rhoFill').value,
    envDepth: +$('envDepth').value,
    ductTypes,
    tMaxSeconds: tMaxHours * 3600,
    nPoints: 300,
  };
}

function showError(msg) {
  const el = $('error');
  if (msg) { el.textContent = msg; el.hidden = false; }
  else { el.textContent = ''; el.hidden = true; }
}

function showWarnings(list) {
  const el = $('warning');
  const text = (list || []).join('\n');
  el.textContent = text;
  el.hidden = !text;
}

function renderBreakdown(p, group) {
  try {
    const w = group.worst;
    const f = (v, d = 4) => (Number.isFinite(v) ? v.toFixed(d) : '—');
    const lines = [];
    lines.push(`Layout : ${p.installMode === 'duct' ? 'Duct Bank' : 'Direct Burial Trefoil'}`);
    lines.push(`Limiting: ${w.isDuct ? 'Duct ' + w.id : 'Phase ' + ['A', 'B', 'C'][w.col]} (${group.I_group.toFixed(1)} A)`);
    lines.push('');
    lines.push('Losses (limiting cable):');
    lines.push(`  R_ac at ${p.Tlimit} °C  : ${f(w.Rac * 1000, 5)} Ω/km (R_dc ${f(w.Rdc * 1000, 5)}, ys ${f(w.ys)}, yp ${f(w.yp)})`);
    lines.push(`  λ1              : ${f(w.lambda1)}${Number.isFinite(w.lambdaCirc) ? ` (circulating ${f(w.lambdaCirc)}, eddy ${f(w.lambdaEddy)})` : ' (entered)'}`);
    lines.push(`  W_d             : ${f(w.Wd)} W/m`);
    lines.push(`  W_c             : ${f(w.Wc, 2)} W/m`);
    lines.push('');
    lines.push('Thermal resistances (K·m/W):');
    lines.push(`  T1 (insulation) : ${f(w.T1)}${w.T1factor !== 1 ? ` (×${w.T1factor}, wire screen in trefoil)` : ''}`);
    lines.push(`  T3 (jacket)     : ${f(w.T3)}${w.T3factor !== 1 ? ' (×1.6, touching trefoil)' : ''}`);
    if (w.isDuct) {
      lines.push(`  T4′ (air gap)   : ${f(w.T4air)} per duct, mean air ${f(w.thetaM, 1)} °C`);
      lines.push(`  T4″ (duct wall) : ${f(w.T4wall)} per duct`);
    }
    if (w.touching) {
      lines.push(`  T4 (touching trefoil, IEC 60287-2-1 §4.2.4): ${f(w.Tself)}`);
    } else {
      lines.push(`  T4 self         : ${f(w.Tself)}`);
      lines.push(`  T4 mutual       : ${f(w.Tmut)}`);
    }
    if (p.envelopeEnabled) lines.push(`  T4 envelope     : ${f(w.Tenv)}`);
    lines.push(`  T4 total        : ${f(w.T4)}${w.isDuct ? ` (× ${w.phasesPerNode} cables in duct)` : ''}`);
    lines.push(`  Screen temp.    : ${f(w.thetaS, 1)} °C`);

    if (p.installMode === 'duct') {
      lines.push('');
      lines.push('Ampacity matrix (A):');
      for (let r = 0; r < p.nRow; r++) {
        const row = [];
        for (let c = 0; c < p.nCol; c++) {
          const n = group.perNode.find(n => n.row === r && n.col === c);
          row.push(n.isActive ? n.I.toFixed(1).padStart(7) : '  EMPTY'.padStart(7));
        }
        lines.push('  ' + row.join(' '));
      }
    }
    return lines.join('\n');
  } catch (e) { return e.message; }
}

$('calcBtn').onclick = () => {
  showError('');
  try {
    const p = readParams();
    const group = groupAmpacity(p);
    showWarnings(group.warnings);
    $('ampacity').textContent = Number.isFinite(group.I_group) ? group.I_group.toFixed(1) : '—';
    $('groupLabel').textContent = `Steady-state ampacity`;
    $('breakdown').textContent = renderBreakdown(p, group);
  } catch (e) {
    showError(e.message);
    showWarnings([]);
    $('ampacity').textContent = '—';
    $('breakdown').textContent = '';
  }
};

$('transBtn').onclick = () => {
  showError('');
  try {
    const p = readParams();
    const result = transientAll(p);
    lastTransient = result;
    drawTransientChart($('transientChart'), result, p.Tlimit);
  } catch (e) {
    showError(e.message);
  }
};

// Sweep ranges. `modes` lists the layouts where the field has an effect.
function sweepConfig(field, p) {
  const configs = {
    rhoSoil:  { from: 0.5, to: 3.5, label: 'Native soil ρ (K·m/W)', modes: ['direct', 'duct'] },
    depthTop: { from: 500, to: 3000, label: 'Depth to top-row/trefoil centres (mm)', modes: ['direct', 'duct'] },
    Tambient: { from: 0, to: Math.min(40, p.Tlimit - 1), label: 'Undisturbed soil temperature (°C)', modes: ['direct', 'duct'] },
    spacing:  { from: p.dJacket, to: Math.max(200, 4 * p.dJacket), label: 'Cable spacing (mm)', modes: ['direct'] },
    pitchX:   { from: p.dDuct, to: Math.max(1000, 4 * p.dDuct), label: 'Horizontal pitch (mm)', modes: ['duct'] },
  };
  return configs[field];
}

// Show only the sweep fields that apply to the current layout.
function updateSweepOptions() {
  const mode = $('installMode').value;
  const select = $('sweepField');
  const p = readParams();
  for (const opt of select.options) {
    opt.hidden = !sweepConfig(opt.value, p).modes.includes(mode);
  }
  if (select.selectedOptions[0].hidden) select.value = 'rhoSoil';
}

$('sweepBtn').onclick = () => {
  showError('');
  try {
    const p = readParams();
    const field = $('sweepField').value;
    const config = sweepConfig(field, p);
    if (!config.modes.includes(p.installMode)) throw new Error('This sweep does not apply to the selected layout.');

    const data = sweep(p, field, config.from, config.to, 60);
    const g = groupAmpacity(p);
    drawSweepChart($('sweepChart'), data, p[field], g.I_group, config.label);
  } catch (e) {
    showError(e.message);
  }
};

$('csvBtn').onclick = () => {
  if (!lastTransient) { showError('Run the transient first'); return; }
  const lines = ['series,time_s,temperature_C'];
  for (const s of lastTransient.series) {
    const label = s.label.replace(/,/g, ' ');
    for (const pt of s.points) {
      lines.push(`${label},${pt.t.toFixed(0)},${pt.T.toFixed(3)}`);
    }
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `transient_nodes.csv`;
  a.click();
  URL.revokeObjectURL(url);
};

$('nRow').addEventListener('input', updateDuctGridUI);
$('nCol').addEventListener('input', updateDuctGridUI);

window.addEventListener('load', () => {
  updateDuctGridUI();
  $('bondingType').dispatchEvent(new Event('change'));
  $('screenType').dispatchEvent(new Event('change'));
  $('installMode').dispatchEvent(new Event('change'));
  $('calcBtn').click();
  $('transBtn').click();
  $('sweepBtn').click();
});