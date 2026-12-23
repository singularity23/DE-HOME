# Cable Thermal Calculator — IEC 60287 / Neher–McGrath

Vanilla HTML/CSS/JS. No build step, no dependencies, works offline.

## Run
Open `index.html` in any modern browser (file:// works — no server needed).
Benchmarks: open `tests/benchmarks.html`, or run `node tests/run-node.js`.

## What it computes
- **Steady-state ampacity** of identical, equally loaded, unarmoured
  single-core cables with a metallic screen or sheath:
  - direct-buried trefoil (touching or spaced), or
  - a rectangular duct bank, each duct holding a trefoil of 3 cables or a
    single cable,
  - with an optional rectangular backfill/concrete envelope.
- **Transient temperature rise** for a step load at the group rating
  (IEC 60853-2), one curve per cable/duct, the hottest highlighted.
- **Parameter sweep** of soil ρ, depth, soil temperature, spacing or pitch.

## Method (IEC 60287-1-1 / 60287-2-1)
Rating equation (n = 1, T2 = 0, λ2 = 0), NB cables per duct:

    I = sqrt( (Δθ − Wd·[T1/2 + T3 + NB(Td + T4)]) /
              (R·[T1 + (1 + λ1)(T3 + NB(Td + T4))]) )

Computed inside the tool, iterated on the screen temperature and the mean
duct-air temperature:
- **R**: R20 → R′ at the temperature limit, skin and proximity factors
  (trefoil formula, axis spacing s), IEC 60287-1-1 §2.1.
- **Wd** = ωC·U0²·tan δ, C from the diameters or entered, §2.2.
- **λ1**: both-ends bonded → circulating loss (trefoil), eddy ignored;
  single-point → eddy loss (§2.3.6.1); cross-bonded → eddy loss plus a
  0.03 (direct) / 0.05 (duct) allowance for unknown minor-section lengths;
  or entered manually.
- **T1, T3**: insulation OD is taken over the insulation screen. Touching
  trefoil (direct or 3 cables in one duct): T3 × 1.6, and T1 × 1.07
  (≤ 35 kV) / × 1.16 for wire screens.
- **Td = T4′ + T4″**: T4′ = U/[1 + 0.1(V + Y·θm)·De] with plastic-duct
  constants, De = 2.15 × jacket OD for 3 cables; T4″ = ρ/(2π)·ln(Do/Di).
- **T4**: touching trefoil 1.5/π·ρ·[ln(2u) − 0.630]; otherwise
  ρ/(2π)·[acosh(2L/D) + Σ ln(d′/d)] with image sources; envelope correction
  NL/(2π)·(ρ_soil − ρ_fill)·acosh(L_G/r_b), L_G = envelope centre depth.

The group ampacity is the smallest cable ampacity (the limiting cable).

## Validity checks
Errors: overlapping cables/ducts, cables that do not fit the duct,
envelope not enclosing the cables or not below ground, envelope aspect ratio
above 3:1, envelope ρ above native soil ρ. Warnings: touching-trefoil
formula with u < 4, skin-effect argument above 2.8.

## Transient
Two-loop cable network (long-duration form, IEC heat capacities, duct wall
included) plus Kennelly soil response with images and an attainment factor.
With an envelope, the inner terms use the fill properties and the envelope
correction is a separate, delayed line-source term in native soil. The
first hour is indicative only; this is a heating curve from a cold start,
not an emergency rating.

## Verification
`tests/` holds CIGRE TB 880 Case 0-1 (both-ends, single-point and
eddy-current variants), matched to 0.00 % with all losses computed, plus
intermediate checks from TB 880 Case 0-2 (T4′, T4″, λ1). Add CYMCAP cases
with `CYMCAP_TEMPLATE` in `tests/cases.js`; run CYMCAP with load factor 1,
no soil drying and equal loading.

## Files
- `index.html` — markup
- `style.css`  — layout
- `calc.js`    — physics (losses, thermal resistances, rating, transient, sweep)
- `chart.js`   — Canvas line charts
- `app.js`     — DOM wiring, CSV export
- `tests/`     — benchmarks
