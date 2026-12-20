// chart.js — Canvas 2D line-chart drawing

function fitCanvas(canvas, cssHeight) {
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth || 600;
  canvas.width  = Math.round(cssW * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  canvas.style.height = cssHeight + 'px';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: cssW, h: cssHeight };
}

function drawAxes(ctx, w, h, pad, xRange, yRange, xLabel, yLabel) {
  ctx.strokeStyle = '#888';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t);
  ctx.lineTo(pad.l, pad.t + (h - pad.t - pad.b));
  ctx.lineTo(w - pad.r, h - pad.b);
  ctx.stroke();

  ctx.fillStyle = '#555';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  const steps = 5;
  for (let i = 0; i <= steps; i++) {
    const v = yRange[0] + (i / steps) * (yRange[1] - yRange[0]);
    const y = pad.t + (h - pad.t - pad.b) * (1 - (v - yRange[0]) / (yRange[1] - yRange[0]));
    ctx.strokeStyle = '#f0f0f0';
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(w - pad.r, y);
    ctx.stroke();
    ctx.fillStyle = '#555';
    ctx.fillText(v.toFixed(0), pad.l - 6, y);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let i = 0; i <= steps; i++) {
    const v = xRange[0] + (i / steps) * (xRange[1] - xRange[0]);
    const x = pad.l + (w - pad.l - pad.r) * (i / steps);
    ctx.fillText(v.toFixed(i === steps ? 0 : 1), x, h - pad.b + 4);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#333';
  ctx.fillText(xLabel, (pad.l + (w - pad.r)) / 2, h - 14);

  ctx.save();
  ctx.translate(14, (pad.t + (h - pad.b)) / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textBaseline = 'middle';
  ctx.fillText(yLabel, 0, 0);
  ctx.restore();
}

const SERIES_COLORS = ['#0b6', '#0369a1', '#d97706', '#7c3aed',
                       '#be123c', '#0d9488', '#a16207', '#475569',
                       '#065f46', '#1e40af', '#9f1239', '#4b5563'];

function drawTransientChart(canvas, allResult, Tlimit) {
  const { ctx, w, h } = fitCanvas(canvas, 340);
  ctx.clearRect(0, 0, w, h);

  const pad = { l: 56, r: 170, t: 16, b: 48 };
  const series = allResult.series;
  const xMax = series[0].points[series[0].points.length - 1].t / 3600;

  const allT = [];
  series.forEach(s => s.points.forEach(pt => allT.push(pt.T)));
  const yMin = Math.floor(Math.min(...allT, Tlimit) - 2);
  const yMax = Math.ceil (Math.max(...allT, Tlimit) + 4);

  const sx = t => pad.l + (w - pad.l - pad.r) * (t / 3600 / xMax);
  const sy = T => pad.t + (h - pad.t - pad.b) * (1 - (T - yMin) / (yMax - yMin));

  drawAxes(ctx, w, h, pad, [0, xMax], [yMin, yMax], 'Time (h)', 'Temperature (°C)');

  if (Tlimit >= yMin && Tlimit <= yMax) {
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = '#e11';
    ctx.beginPath();
    ctx.moveTo(pad.l, sy(Tlimit));
    ctx.lineTo(w - pad.r, sy(Tlimit));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#e11';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`T_limit ${Tlimit}°C`, pad.l + 6, sy(Tlimit) - 6);
  }

  series.forEach((s, si) => {
    if (s.isWorst) return;
    ctx.strokeStyle = SERIES_COLORS[si % SERIES_COLORS.length];
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    s.points.forEach((pt, i) => {
      const x = sx(pt.t), y = sy(pt.T);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.stroke();
  });
  
  series.forEach((s) => {
    if (!s.isWorst) return;
    ctx.strokeStyle = '#e11';
    ctx.lineWidth = 3;
    ctx.beginPath();
    s.points.forEach((pt, i) => {
      const x = sx(pt.t), y = sy(pt.T);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.stroke();
  });

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '11px system-ui, sans-serif';
  const lx = w - pad.r + 8;
  series.slice(0, 12).forEach((s, si) => {
    const ly = pad.t + 10 + si * 16;
    ctx.fillStyle = s.isWorst ? '#e11' : SERIES_COLORS[si % SERIES_COLORS.length];
    ctx.fillRect(lx, ly - 4, 12, 4);
    ctx.fillStyle = s.isWorst ? '#e11' : '#333';
    const suffix = s.isWorst ? ' ★' : '';
    ctx.fillText(`${s.label}${suffix}`, lx + 18, ly);
  });
}

// --- NEW SWEEP CHART FUNCTION ---
function drawSweepChart(canvas, data, currentX, currentI, xLabel) {
  const { ctx, w, h } = fitCanvas(canvas, 340);
  ctx.clearRect(0, 0, w, h);

  const pad = { l: 56, r: 20, t: 16, b: 48 };
  const valid = data.filter(d => d.I !== null);

  if (valid.length === 0) {
    ctx.fillStyle = '#888';
    ctx.font = '14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('No valid data in sweep range', w / 2, h / 2);
    return;
  }

  const xMin = data[0].x, xMax = data[data.length - 1].x;
  const yMin = Math.floor(Math.min(...valid.map(d => d.I)) * 0.9);
  const yMax = Math.ceil (Math.max(...valid.map(d => d.I)) * 1.05);

  const sx = v => pad.l + (w - pad.l - pad.r) * ((v - xMin) / (xMax - xMin));
  const sy = v => pad.t + (h - pad.t - pad.b) * (1 - (v - yMin) / (yMax - yMin));

  drawAxes(ctx, w, h, pad, [xMin, xMax], [yMin, yMax], xLabel, 'Ampacity (A)');

  ctx.strokeStyle = '#0369a1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  valid.forEach((d, i) => {
    const x = sx(d.x), y = sy(d.I);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.stroke();

  if (Number.isFinite(currentI) && currentX >= xMin && currentX <= xMax) {
    ctx.fillStyle = '#e11';
    ctx.beginPath();
    ctx.arc(sx(currentX), sy(currentI), 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#333';
    ctx.font = '11px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(`current: ${currentI.toFixed(0)} A`, sx(currentX) + 8, sy(currentI) - 8);
  }
}