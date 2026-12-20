# Cable Thermal Calculator — Neher–McGrath Multi-Cable

Vanilla HTML/CSS/JS. No build step, no dependencies, works offline.

## Run
Open `index.html` in any modern browser (file:// works — no server needed).

## What it computes
- **Steady-state ampacity** of a rectangular grid of identical single-core
  cables, in duct bank or direct burial, with an optional rectangular
  backfill envelope.
- **Transient temperature rise** for a step load at the group rating, with
  one curve per grid position. The worst (hottest) cable is highlighted.
- **Parameter sweep** of soil ρ, depth, spacing, or temperature limit
  against the group ampacity.

## Model (Neher–McGrath 1957)
External thermal resistance per cable `p`:

    T4,p = ρ_m/(2π) [ ln(4 z_p / D_o) + Σ_{q≠p} ln(d'_pq / d_pq) ]
           + (N(ρ_e − ρ_m)/(2π)) · acosh(L_b / r_b) / N

- **Self term** uses the depth to the cable centre.
- **Mutual term** sums over all other cables using the image-source
  distances `d'` (reflected at the isothermal ground surface).
- **Envelope term** uses the equivalent-cylinder radius
  `r_b = (x/2)[1 + (y/x)^2]^(f/2)`, `f = (x/y)(4/π − x/y)`,
  with `x ≤ y` the smaller and larger envelope dimensions.
  The envelope correction is divided by `N` because heat is shared
  equally by all cables.

Steady-state ampacity:

    I_p = sqrt( (T_lim − T_a − W_d (T_i/2 + T_o)) /
                (R_ac [T_i + (1 + λ_s) T_o]) )

where `T_o = T_jacket + T_duct + T4`. The **group ampacity** is the
smallest `I_p` across the grid (the limiting cable).

## Modes
- **Duct bank**: one cable per duct. Uses `d_duct` for the mutual-heating
  outer diameter and adds `T_duct` to `T_o`.
- **Direct burial**: separated cables. Uses `d_cable` and sets `T_duct = 0`.

## Assumptions (from the WiredWhite model)
- Identical round single-core cables, equal continuous current and uniform
  loss parameters at every grid position.
- AC resistance, sheath-loss ratio and all internal/duct thermal resistances
  are supplied at the design operating conditions and remain fixed.
- Two-dimensional transverse heat conduction; isothermal ground surface.
- Soil and envelope properties are constant (no moisture migration/drying).
- Envelope is centred around the grid, contains every outer cable circle,
  and has thermal resistivity no higher than the native soil.
- Separated cables/ducts: centre spacing ≥ 1.25 outer diameters,
  top-row depth ≥ 5 outer diameters.
- Envelope aspect ratio 1/3–3; centre depth ≥ 2× equivalent radius.
- No cyclic-load credit, transients from the model's perspective, soil
  drying, layering, external heat sources, crossings, touching trefoil,
  magnetic ducts, armour losses, multiple cables per duct, or unequal
  circuit loading.

## Verifying against published cases
The WiredWhite page includes three regression cases you can use to
validate this port:
1. **Six-cable default** (3×2 duct bank, envelope on): 455.4 A.
2. **Maplesoft direct-burial reference** (1 row, 3 cables): 906.2 A.
3. **Neher–McGrath 1957 six-duct earth resistance**: 2.573 ± 0.015 K·m/W.

Set the corresponding inputs and compare `I_group` (and the limiting
`T4`) to the published values. Small differences are expected because
the original envelope and image-distance formulas are approximated here.

## Files
- `index.html` — markup
- `style.css`  — layout
- `calc.js`    — physics (grid, Neher–McGrath, transient, sweep)
- `chart.js`   — Canvas line charts
- `app.js`     — DOM wiring, CSV export