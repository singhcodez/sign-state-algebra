# Sign-State Algebra (`⊖, ⊕, ⊗` / `1m, 1p, 1mp`)

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24563087.svg)](https://doi.org/10.5281/zenodo.24563087)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-ESM%20%2B%20CJS%20%2B%20Types-3178C6.svg)](./vite.lib.config.ts)

A visual reformulation, dual-basis computational architecture, and zero-GC vectorized TypeScript/JavaScript library for **commutative tessarines** (bicomplex numbers).

- **Live Interactive App:** [https://singhcodez.github.io/sign-state-algebra/](https://singhcodez.github.io/sign-state-algebra/)
- **Zenodo Archive & DOI:** [https://doi.org/10.5281/zenodo.24563087](https://doi.org/10.5281/zenodo.24563087)

---

## Overview

Traditional hypercomplex notations rely on opaque letters (`i, j, k`) that conceal sign-squaring mechanics from learners and introduce `4×4` matrix boilerplate in multi-channel signal processing. **Sign-State Algebra** separates human symbolic authoring from machine execution across three layers:

1. **Human Front-End (`⊖, ⊕, ⊗` on paper / `1m, 1p, 1mp` in code):** Encodes squaring rules directly into collision-free markers (`⊖² = -1`, `⊕² = +1`, `⊗² = -1`, `⊖⊕ = ⊗`).
2. **Machine Back-End (`(e₁, e₂)` Idempotent Split Basis):** Compiles expressions in `O(1)` additions into decoupled complex channels `e₁ = (1 + ⊕)/2` and `e₂ = (1 - ⊕)/2`, halving scalar multiplications and resolving diagonal light-cone zero divisors via channel-restricted pseudoinverses.
3. **Zero-GC Vectorized Streaming (`SignStateBuffer`):** Stores sample streams in a Struct-of-Arrays (SoA) layout backed by four contiguous `Float64Array` tracks (`u1, v1, u2, v2`), processing millions of audio or sensor samples per second without heap allocations or garbage-collection pauses.

---

## Unit Squaring & Isomorphism Reference

| Paper Glyph | ASCII Code | Squaring Rule | Geometric Action | Cockle Tessarine (1848) |
| :---: | :---: | :---: | :--- | :---: |
| **1** | `1` | `1² = +1` | Scalar identity baseline | `1` |
| **⊖** | `1m` | `⊖² = -1` | 90° counter-clockwise circular rotation | `i` |
| **⊕** | `1p` | `⊕² = +1` | 45° diagonal mirror reflection & Lorentz boost | `j` |
| **⊗** | `1mp` | `⊗² = -1` | Combined rotation + reflection (`⊖ × ⊕`) | `k` |

---

## Installation

### Install as a Library (ESM & CommonJS + TypeScript Types)

```bash
npm install sign-state-algebra
```

Both modern ES Modules (`import`) and CommonJS (`require`) are supported out of the box with bundled `.d.ts` type declarations and JSDoc tooltips:

```ts
// ES Modules / TypeScript
import { SignState, SignStateBuffer, ChannelMask } from 'sign-state-algebra';

// CommonJS (Node.js)
const { SignState, SignStateBuffer, ChannelMask } = require('sign-state-algebra');
```

### Clone for Local Development

```bash
git clone https://github.com/singhcodez/sign-state-algebra.git
cd sign-state-algebra
npm install
```

---

## Library Usage

### 1. Scalar Algebra & Null-Cone Safe Division (`SignState`)

```ts
import { SignState } from 'sign-state-algebra';

// Parse paper glyphs (⊖, ⊕, ⊗) or ASCII suffixes (1m, 1p, 1mp)
const signal = SignState.parse('3 + 2⊖ + ⊕ + 4⊗');
const filter = SignState.parse('2m + 1mp');

// Commutative multiplication compiled via decoupled (e₁, e₂) channels
const out = signal.mul(filter);
console.log(out.toPaperString()); // "-8 + 7⊖ - 10⊕ + 5⊗"
console.log(out.toCodeString());  // "-8 + 7m - 10p + 5mp"

// Automatic recovery on 45° light-cone zero divisors (a = ±c, b = ±d)
const target = new SignState(6, 4, 2, 8);
const nullConeDivisor = new SignState(1, 0, 1, 0); // 1 + ⊕
const { quotient, status } = target.divideSafe(nullConeDivisor);
// status === 'PSEUDOINVERSE_E1_ONLY', quotient === 2 + 3⊖ + 2⊕ + 3⊗
```

### 2. Zero-GC Vectorized DSP Streams (`SignStateBuffer`)

```ts
import { SignStateBuffer, ChannelMask } from 'sign-state-algebra';

// Pack Left (L = 3 + 2⊖) and Right (R = 1 + 4⊖) audio frames directly into (e₁, e₂) Float64Arrays
const stream = SignStateBuffer.fromStereo(
  new Float64Array([3]), // Left in-phase (1)
  new Float64Array([2]), // Left 90° phase (⊖)
  new Float64Array([1]), // Right in-phase (1)
  new Float64Array([4])  // Right 90° phase (⊖)
);

// Apply 90° phase shift + symmetric cross-feed F = 2⊖ + ⊗ in place (zero allocations)
stream.mulConstantCanonicalInPlace(0, 2, 0, 1);

const { leftRe, leftIm, rightRe, rightIm } = stream.toStereo();
// L' = -8 + 7⊖, R' = -10 + 5⊖

// Fault-tolerant vectorized division with 2-bit channel validity masks
const masks = new Uint8Array(stream.length);
const divisor = SignStateBuffer.fromCanonical(
  new Float64Array([1]),
  new Float64Array([0]),
  new Float64Array([1]),
  new Float64Array([0])
);
stream.divideSafeBufferInPlace(divisor, 1e-12, masks);
// masks[0] === ChannelMask.PSEUDOINVERSE_E1_ONLY (0b01)
```

---

## Interactive Web App & Research Paper

- **2D / 4D Coordinate Explorer (`src/Visualizer.ts`):** Interactive canvas visualization of Circular (`⊖`) 90° rotations, Hyperbolic (`⊕`) 45° reflections and Lorentz boosts, `y = ±x` null light-cones, and 4D tessarine space.
- **Stereo DSP & 4-Way Benchmark (`src/Workbench.ts`):** Live stereo phase/cross-feed calculator, null-cone division lab, and real-time throughput comparison across **4×4 Real Matrix**, **Direct SignState Object**, **Scalar `(e₁, e₂)` Split**, and **Vectorized `SignStateBuffer` (`Float64Array` SoA)**.
- **LaTeX Manuscript (`paper/main.tex`):** Formal quotient ring construction (`ℝ[u, v] / ⟨u² + 1, v² - 1⟩`), exact isomorphism proofs to Cockle (1848) and Segre (1892), five progressive worked problems (Levels 0–4), and a 7-point structural bulletproofing matrix.

---

## Repository Structure

```text
sign-state-algebra/
├── index.html                      # Root HTML shell for Vite + TypeScript web app
├── package.json                    # Package exports, build, test & bundle scripts
├── tsconfig.json                   # Strict TypeScript compiler configuration
├── vite.config.ts                  # Vite bundler config for GitHub Pages web app
├── vite.lib.config.ts              # Vite Library Mode config (ESM + CJS + .d.ts)
├── CITATION.cff                    # Machine-readable academic citation metadata
├── LICENSE                         # MIT License
├── README.md                       # Project documentation & quickstart
├── .github/
│   └── workflows/
│       ├── build-pdf.yml           # Auto-compiles paper/main.tex into main.pdf
│       ├── deploy-pages.yml        # Builds & deploys Vite web app to GitHub Pages
│       └── ci-test.yml             # Runs Vitest suite & verifies library bundle
├── src/
│   ├── vite-env.d.ts               # Vite client type declarations
│   ├── style.css                   # Responsive mobile/desktop dark theme
│   ├── SignState.ts                # Parser (1m/1p/1mp & ⊖/⊕/⊗) + (e₁, e₂) split engine
│   ├── SignStateBuffer.ts          # Zero-GC Struct-of-Arrays (Float64Array) DSP engine
│   ├── lib.ts                      # DOM-free public library entry point for npm/Node
│   ├── Visualizer.ts               # 2D Circular/Lorentz, Light-Cone & 4D Canvas Explorer
│   ├── Workbench.ts                # Stereo Cross-Feed, Null-Cone Lab & 4-Way Benchmark
│   ├── App.ts                      # View switcher & Paper/Code notation toggle
│   └── main.ts                     # Web application entry point
├── tests/
│   ├── SignState.test.ts           # Vitest unit tests for axioms, roots & null-cones
│   └── SignStateBuffer.test.ts     # Vitest tests verifying SoA Float64Array accuracy
└── paper/
    ├── main.tex                    # LaTeX manuscript (axioms, proofs & benchmarks)
    ├── references.bib              # BibTeX citations (Cardano, Hamilton, Cockle, Segre, Pei)
    └── figures/                    # High-resolution diagrams for LaTeX compilation
```

---

## Development & Build Scripts

```bash
# Start local interactive web app
npm run dev

# Run Vitest unit & vectorized buffer test suite
npm test

# Type-check and build GitHub Pages web app (outputs to dist/)
npm run build

# Build dual ESM/CJS + .d.ts library package (outputs to dist-lib/)
npm run build:lib
```

### Automated Cloud Pipelines (GitHub Actions)
- **Web App (`deploy-pages.yml`):** Pushes to `main` outside `paper/` build and deploy the live app to [https://singhcodez.github.io/sign-state-algebra/](https://singhcodez.github.io/sign-state-algebra/).
- **CI Tests & Library (`ci-test.yml`):** Pushes touching `src/` or `tests/` execute `npm test` and `npm run build:lib`, uploading `sign-state-algebra-lib.zip` (`sign-state-algebra.es.js`, `sign-state-algebra.cjs`, and `lib.d.ts`).
- **LaTeX Manuscript (`build-pdf.yml`):** Pushes inside `paper/` compile `paper/main.tex` with `pdflatex` and attach `main.pdf` under the **Actions** tab.

---

## Citation

If you use this software, visualizer, or manuscript in your research, please cite:

```bibtex
@software{sign_state_algebra_2026,
  title   = {Sign-State Algebra ($\ominus, \oplus, \otimes$): A Visual Reformulation and Dual-Basis Computational Architecture for Commutative Tessarines},
  version = {1.2.0},
  year    = {2026},
  doi     = {10.5281/zenodo.24563087},
  url     = {https://doi.org/10.5281/zenodo.24563087}
}
```
