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
    $('modeHint').textContent = 'Duct bank: Each grid position is one duct containing 3 cables in a trefoil.';
  } else {
    $('gridConfig').style.display = 'none';
    $('ductGridConfig').style.display = 'none';
    $('ductConfig').style.display = 'none';
    $('spacingLabel').style.display = 'flex';
    $('modeHint').textContent = 'Trefoil: use the distance between adjacent cable centres (jacket OD for touching cables).';
  }
  updateSweepOptions();
});

$('bondingType').addEventListener('change', () => {
  const type = $('bondingType').value;
  const lambdaInput = $('lambdaS');
  
  if (type === 'cross') { lambdaInput.value = 0.05; lambdaInput.disabled = true; }
  else if (type === 'single') { lambdaInput.value = 0.03; lambdaInput.disabled = true; }
  else if (type === 'solid') { lambdaInput.value = 0.50; lambdaInput.disabled = true; }
  else { lambdaInput.disabled = false; lambdaInput.focus(); }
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
    crossSection: +$('crossSection').value,
    material: $('material').value,
    Rac: +$('Rac').value,
    rhoIns: +$('rhoIns').value, rhoBed: +$('rhoBed').value, rhoJacket: +$('rhoJacket').value,
    dDuct: +$('dDuct').value, Tduct: +$('Tduct').value,
    lambdaS: +$('lambdaS').value,
    Wdielectric: +$('Wdielectric').value,
    depthTop: +$('depthTop').value,
    Tlimit: +$('Tlimit').value,
    Tambient: +$('Tambient').value,
    rhoSoil: +$('rhoSoil').value,
    envelopeEnabled: $('envelopeEnabled').checked,
    bankW: +$('bankW').value, bankH: +$('bankH').value, rhoFill: +$('rhoFill').value,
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

function renderBreakdown(p, group) {
  try {
    const lines = [];
    lines.push(`Layout : ${p.installMode === 'duct' ? 'Duct Bank' : 'Direct Burial Trefoil'}`);
    lines.push(`Limiting: ${group.worst.isDuct ? 'Duct ' + group.worst.id : 'Phase ' + ['A','B','C'][group.worst.col]} (${group.I_group.toFixed(1)} A)`);
    lines.push('');
    
    if (p.installMode === 'direct') {
      const w = group.worst;
      const { T1, T2, T3, T3factor } = internalResistances(p);
      lines.push(`Internal Thermal Resistances:`);
      lines.push(`  T1 (Insulation) : ${T1.toFixed(4)} K·m/W`);
      lines.push(`  T2 (Bedding)    : ${T2.toFixed(4)} K·m/W`);
      lines.push(`  T3 (Jacket)     : ${T3.toFixed(4)} K·m/W${T3factor !== 1 ? ' (×1.6, touching)' : ''}`);
      lines.push('');
      lines.push(`External Thermal Resistance (Phase ${['A','B','C'][w.col]}):`);
      if (w.touching) {
        lines.push(`  T4 (touching trefoil, IEC 60287-2-1 §4.2.4.3.2): ${w.T4.toFixed(4)} K·m/W`);
      } else {
        lines.push(`  T_self          : ${w.Tself.toFixed(4)} K·m/W`);
        lines.push(`  T_mutual        : ${w.Tmut.toFixed(4)} K·m/W`);
      }
      lines.push(`  T_envelope      : ${w.Tenv.toFixed(4)} K·m/W`);
      lines.push(`  T4 total        : ${w.T4.toFixed(4)} K·m/W`);
    } else {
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
    $('ampacity').textContent = Number.isFinite(group.I_group) ? group.I_group.toFixed(1) : '—';
    $('groupLabel').textContent = `Steady-state ampacity`;
    $('breakdown').textContent = renderBreakdown(p, group);
  } catch (e) {
    showError(e.message);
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
  $('installMode').dispatchEvent(new Event('change'));
  $('calcBtn').click();
  $('transBtn').click();
  $('sweepBtn').click();
});