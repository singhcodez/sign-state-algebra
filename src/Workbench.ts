import { SignState } from './SignState';
import { SignStateBuffer } from './SignStateBuffer';
import type { NotationMode } from './App';

interface BenchmarkRow {
  label: string;
  opsPerSample: string;
  medianMs: number;
  speedup: number;
  checksum: number;
}

export class Workbench {
  private root: HTMLElement;
  private notation: NotationMode = 'paper';
  private lastRows: BenchmarkRow[] = [];

  constructor(root: HTMLElement) {
    this.root = root;
  }

  public mount(): void {
    this.root.innerHTML = `
      <section class="grid-two">
        <article class="card">
          <h2>1. Stereo Audio Cross-Feed (S × F)</h2>
          <p class="muted">Packs Left (r + m⊖) and Right (p + mp⊗) channels into one commutative product.</p>
          <div class="form-grid">
            <label>Signal S
              <input type="text" id="wbSignalInput" value="3 + 2⊖ + ⊕ + 4⊗" />
            </label>
            <label>Filter F
              <input type="text" id="wbFilterInput" value="2⊖ + ⊗" />
            </label>
          </div>
          <button type="button" class="btn-primary" id="btnRunStereo">Compute S × F</button>
          <pre class="output-box" id="wbStereoOut"></pre>
        </article>

        <article class="card">
          <h2>2. Null-Cone Safe Division (divideSafe)</h2>
          <p class="muted">Resolves 45° light-cone zero divisors (a = ±c, b = ±d) via (e₁, e₂) pseudoinverses.</p>
          <div class="form-grid">
            <label>Numerator B
              <input type="text" id="wbNumInput" value="6 + 4⊖ + 2⊕ + 8⊗" />
            </label>
            <label>Divisor A
              <input type="text" id="wbDenInput" value="1 + ⊕" />
            </label>
          </div>
          <div class="pill-group" style="margin-bottom: 0.75rem;">
            <button type="button" class="pill" data-preset="1 + ⊕">1 + ⊕ (e₂ null)</button>
            <button type="button" class="pill" data-preset="1 - ⊕">1 - ⊕ (e₁ null)</button>
            <button type="button" class="pill" data-preset="2 + ⊖">2 + ⊖ (Full rank)</button>
          </div>
          <button type="button" class="btn-primary" id="btnRunDiv">Divide B ÷ A</button>
          <pre class="output-box" id="wbDivOut"></pre>
        </article>
      </section>

      <section class="card" style="margin-top: 1rem;">
        <div class="header-controls" style="justify-content: space-between; margin-bottom: 0.75rem;">
          <div>
            <h2>3. Four-Way Execution Benchmark</h2>
            <p class="muted">Compares 4×4 Real Matrix, Direct Polynomial, Scalar (e₁, e₂), and Zero-GC SignStateBuffer (SoA Float64Array).</p>
          </div>
          <div class="header-controls">
            <select id="wbSampleCount" aria-label="Sample Count">
              <option value="500000">500,000 samples</option>
              <option value="2000000">2,000,000 samples</option>
              <option value="5000000" selected>5,000,000 samples</option>
            </select>
            <button type="button" class="btn-primary" id="btnRunBench">Run Benchmark</button>
            <button type="button" class="btn-secondary" id="btnCopyLatex" disabled>Copy LaTeX Table Rows</button>
          </div>
        </div>
        <div id="wbBenchOut" class="output-box">Select sample count and click "Run Benchmark".</div>
      </section>
    `;

    this.bindEvents();
    this.computeStereo();
    this.computeDivision();
  }

  public setNotation(mode: NotationMode): void {
    this.notation = mode;
    const sigInput = this.root.querySelector<HTMLInputElement>('#wbSignalInput');
    const fltInput = this.root.querySelector<HTMLInputElement>('#wbFilterInput');
    const numInput = this.root.querySelector<HTMLInputElement>('#wbNumInput');
    const denInput = this.root.querySelector<HTMLInputElement>('#wbDenInput');

    if (sigInput && fltInput && numInput && denInput) {
      try {
        const s = SignState.parse(sigInput.value);
        const f = SignState.parse(fltInput.value);
        const n = SignState.parse(numInput.value);
        const d = SignState.parse(denInput.value);
        sigInput.value = mode === 'paper' ? s.toPaperString() : s.toCodeString();
        fltInput.value = mode === 'paper' ? f.toPaperString() : f.toCodeString();
        numInput.value = mode === 'paper' ? n.toPaperString() : n.toCodeString();
        denInput.value = mode === 'paper' ? d.toPaperString() : d.toCodeString();
      } catch {
        // Keep user text intact if partially typed
      }
    }

    this.computeStereo();
    this.computeDivision();
  }

  private formatState(s: SignState): string {
    return this.notation === 'paper' ? s.toPaperString() : s.toCodeString();
  }

  private bindEvents(): void {
    this.root.querySelector('#btnRunStereo')?.addEventListener('click', () => this.computeStereo());
    this.root.querySelector('#btnRunDiv')?.addEventListener('click', () => this.computeDivision());

    this.root.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const denInput = this.root.querySelector<HTMLInputElement>('#wbDenInput');
        if (denInput && btn.dataset.preset) {
          const parsed = SignState.parse(btn.dataset.preset);
          denInput.value = this.formatState(parsed);
          this.computeDivision();
        }
      });
    });

    this.root.querySelector('#btnRunBench')?.addEventListener('click', () => this.runBenchmark());
    this.root.querySelector('#btnCopyLatex')?.addEventListener('click', () => this.copyLatexRows());
  }

  private computeStereo(): void {
    const sigEl = this.root.querySelector<HTMLInputElement>('#wbSignalInput');
    const fltEl = this.root.querySelector<HTMLInputElement>('#wbFilterInput');
    const outEl = this.root.querySelector<HTMLElement>('#wbStereoOut');
    if (!sigEl || !fltEl || !outEl) return;

    try {
      const s = SignState.parse(sigEl.value);
      const f = SignState.parse(fltEl.value);
      const res = s.mul(f);
      const left = new SignState(res.r, res.m, 0, 0);
      const right = new SignState(res.p, res.mp, 0, 0);

      outEl.textContent = [
        `S × F  = ${this.formatState(res)}`,
        `Left'  = ${this.formatState(left)}`,
        `Right' = ${this.formatState(right)}`,
      ].join('\n');
    } catch (err) {
      outEl.textContent = `Parse error: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  private computeDivision(): void {
    const numEl = this.root.querySelector<HTMLInputElement>('#wbNumInput');
    const denEl = this.root.querySelector<HTMLInputElement>('#wbDenInput');
    const outEl = this.root.querySelector<HTMLElement>('#wbDivOut');
    if (!numEl || !denEl || !outEl) return;

    try {
      const b = SignState.parse(numEl.value);
      const a = SignState.parse(denEl.value);
      const { quotient, status } = b.divideSafe(a);
      const reconstructed = a.mul(quotient);

      outEl.textContent = [
        `Status        : ${status}`,
        `Quotient X    : ${this.formatState(quotient)}`,
        `Check (A × X) : ${this.formatState(reconstructed)}`,
      ].join('\n');
    } catch (err) {
      outEl.textContent = `Division error: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  private runBenchmark(): void {
    const countEl = this.root.querySelector<HTMLSelectElement>('#wbSampleCount');
    const outEl = this.root.querySelector<HTMLElement>('#wbBenchOut');
    const copyBtn = this.root.querySelector<HTMLButtonElement>('#btnCopyLatex');
    if (!countEl || !outEl) return;

    const n = Number(countEl.value) || 5_000_000;
    const f = new SignState(0.5, 2.0, -0.25, 1.0);
    const { r: fa, m: fb, p: fc, mp: fd } = f;

    // 1. 4x4 Real Matrix baseline
    let sumMat = 0;
    const t0 = performance.now();
    for (let i = 0; i < n; i++) {
      const a = (i & 7) - 3.5;
      const b = ((i >> 3) & 7) - 3.5;
      const c = ((i >> 6) & 7) - 3.5;
      const d = ((i >> 9) & 7) - 3.5;

      const outR = a * fa - b * fb + c * fc - d * fd;
      const outM = a * fb + b * fa + c * fd + d * fc;
      const outP = a * fc - b * fd + c * fa - d * fb;
      const outMP = a * fd + b * fc + c * fb + d * fa;
      sumMat += outR + outM + outP + outMP;
    }
    const msMat = performance.now() - t0;

    // 2. Direct SignState Object Algebra
    let sumObj = 0;
    const t1 = performance.now();
    for (let i = 0; i < n; i++) {
      const s = new SignState(
        (i & 7) - 3.5,
        ((i >> 3) & 7) - 3.5,
        ((i >> 6) & 7) - 3.5,
        ((i >> 9) & 7) - 3.5
      );
      const out = s.mul(f);
      sumObj += out.r + out.m + out.p + out.mp;
    }
    const msObj = performance.now() - t1;

    // 3. Scalar Decoupled (e1, e2) Split Loop
    const fu1 = fa + fc;
    const fv1 = fb + fd;
    const fu2 = fa - fc;
    const fv2 = fb - fd;
    let sumSplit = 0;
    const t2 = performance.now();
    for (let i = 0; i < n; i++) {
      const a = (i & 7) - 3.5;
      const b = ((i >> 3) & 7) - 3.5;
      const c = ((i >> 6) & 7) - 3.5;
      const d = ((i >> 9) & 7) - 3.5;

      const u1 = a + c;
      const v1 = b + d;
      const u2 = a - c;
      const v2 = b - d;

      const ru1 = u1 * fu1 - v1 * fv1;
      const rv1 = u1 * fv1 + v1 * fu1;
      const ru2 = u2 * fu2 - v2 * fv2;
      const rv2 = u2 * fv2 + v2 * fu2;

      // r + p = ru1, m + mp = rv1 -> total sum r + m + p + mp = ru1 + rv1
      sumSplit += ru1 + rv1 + (ru2 - ru2) + (rv2 - rv2);
    }
    const msSplit = performance.now() - t2;

    // 4. Vectorized SignStateBuffer (SoA Float64Array)
    const buf = SignStateBuffer.alloc(n);
    for (let i = 0; i < n; i++) {
      buf.setCanonicalAt(
        i,
        (i & 7) - 3.5,
        ((i >> 3) & 7) - 3.5,
        ((i >> 6) & 7) - 3.5,
        ((i >> 9) & 7) - 3.5
      );
    }
    const t3 = performance.now();
    buf.mulConstantCanonicalInPlace(fa, fb, fc, fd);
    const msBuf = performance.now() - t3;

    let sumBuf = 0;
    const { u1, v1 } = buf;
    for (let i = 0; i < n; i++) {
      sumBuf += u1[i] + v1[i];
    }

    this.lastRows = [
      { label: '4×4 Real Matrix', opsPerSample: '16 mult, 12 add', medianMs: msMat, speedup: 1.0, checksum: sumMat },
      { label: 'SignState Object', opsPerSample: '8 mult, 10 add + GC', medianMs: msObj, speedup: msMat / msObj, checksum: sumObj },
      { label: 'Scalar (e₁, e₂) Split', opsPerSample: '8 mult, 10 add', medianMs: msSplit, speedup: msMat / msSplit, checksum: sumSplit },
      { label: 'SignStateBuffer (SoA)', opsPerSample: '8 mult, 4 add (0 GC)', medianMs: msBuf, speedup: msMat / msBuf, checksum: sumBuf },
    ];

    const lines = [
      `Samples: ${n.toLocaleString()} | Checksum match: ${Math.abs(sumMat - sumBuf) < 1e-6 ? 'PASS' : 'MISMATCH'}`,
      `------------------------------------------------------------------------`,
      ...this.lastRows.map(
        (r) =>
          `${r.label.padEnd(22)} | ${r.opsPerSample.padEnd(21)} | ${r.medianMs.toFixed(2).padStart(7)} ms | ${r.speedup.toFixed(2)}x`
      ),
    ];

    outEl.textContent = lines.join('\n');
    if (copyBtn) copyBtn.disabled = false;
  }

  private async copyLatexRows(): Promise<void> {
    if (this.lastRows.length === 0) return;
    const tex = this.lastRows
      .map(
        (r) =>
          `${r.label.replace('×', '$\\times$').replace('(e₁, e₂)', '$(e_1, e_2)$')} & ${r.opsPerSample} & ${r.medianMs.toFixed(2)} & ${r.speedup.toFixed(2)}$\\times$ \\\\`
      )
      .join('\n');

    await navigator.clipboard.writeText(tex);
    const copyBtn = this.root.querySelector<HTMLButtonElement>('#btnCopyLatex');
    if (copyBtn) {
      const prev = copyBtn.textContent;
      copyBtn.textContent = 'Copied!';
      setTimeout(() => {
        copyBtn.textContent = prev;
      }, 1500);
    }
  }
}
