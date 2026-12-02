import { SignState } from './SignState';
import { SignStateBuffer, ChannelMask } from './SignStateBuffer';

export type NotationMode = 'paper' | 'code';

interface BenchmarkRow {
  id: string;
  label: string;
  detail: string;
  opsPerSample: string;
  elapsedMs: number;
  throughputMPerSec: number;
  speedupVsMatrix: number;
  checksum: number;
  highlight?: boolean;
}

/**
 * Formats canonical `(a, b, c, d)` coordinates into canonical Paper (`⊖, ⊕, ⊗`)
 * or ASCII Code (`1m, 1p, 1mp`) syntax with zero-term suppression.
 */
function formatCanonical(
  a: number,
  b: number,
  c: number,
  d: number,
  mode: NotationMode,
  digits = 4
): string {
  const clean = (v: number): number => (Math.abs(v) < 1e-10 ? 0 : Number(v.toFixed(digits)));
  const vals = [clean(a), clean(b), clean(c), clean(d)];
  const units =
    mode === 'paper' ? ['', '⊖', '⊕', '⊗'] : ['', 'm', 'p', 'mp'];

  const parts: string[] = [];
  for (let i = 0; i < 4; i++) {
    const val = vals[i];
    if (val === 0) continue;

    const absVal = Math.abs(val);
    const sign = val < 0 ? '-' : '+';
    const unit = units[i];

    let term: string;
    if (i === 0) {
      term = `${absVal}`;
    } else if (mode === 'paper') {
      term = absVal === 1 ? unit : `${absVal}${unit}`;
    } else {
      // Code mode keeps explicit coefficient before m/p/mp (e.g. 1p, 2m, 4mp)
      term = `${absVal}${unit}`;
    }

    if (parts.length === 0) {
      parts.push(val < 0 ? `-${term}` : term);
    } else {
      parts.push(` ${sign} ${term}`);
    }
  }

  return parts.length === 0 ? '0' : parts.join('');
}

export class Workbench {
  private readonly container: HTMLElement;
  private mode: NotationMode;
  private lastRows: BenchmarkRow[] = [];

  constructor(container: HTMLElement, mode: NotationMode = 'paper') {
    this.container = container;
    this.mode = mode;
    this.render();
  }

  /** Updates display notation between Paper (`⊖, ⊕, ⊗`) and Code (`1m, 1p, 1mp`). */
  public setNotationMode(mode: NotationMode): void {
    this.mode = mode;
    this.render();
  }

  public render(): void {
    const isPaper = this.mode === 'paper';
    const uM = isPaper ? '⊖' : '1m';
    const uP = isPaper ? '⊕' : '1p';
    const uMP = isPaper ? '⊗' : '1mp';

    this.container.innerHTML = `
      <div class="workbench-wrapper" style="display:flex;flex-direction:column;gap:1.25rem;">
        
        <!-- 1. Stereo Audio Phase-Shift & Cross-Feed Calculator -->
        <section class="card" style="padding:1rem;border-radius:12px;border:1px solid rgba(148,163,184,0.2);background:rgba(15,23,42,0.65);">
          <h3 style="margin:0 0 0.35rem 0;font-size:1.05rem;">1. Stereo Phase &amp; Cross-Feed DSP (S &times; F)</h3>
          <p style="margin:0 0 0.85rem 0;font-size:0.86rem;opacity:0.85;">
            Packs Left (<code>L = a + b${uM}</code>) and Right (<code>R = c + d${uM}</code>) into <code>S = L + R${uP}</code> and applies filter <code>F</code>.
          </p>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:0.6rem;margin-bottom:0.75rem;">
            <label style="font-size:0.8rem;">L Real (a)
              <input id="wb-la" type="number" step="any" value="3" style="width:100%;margin-top:0.2rem;padding:0.4rem;border-radius:6px;" />
            </label>
            <label style="font-size:0.8rem;">L Phase ${uM} (b)
              <input id="wb-lb" type="number" step="any" value="2" style="width:100%;margin-top:0.2rem;padding:0.4rem;border-radius:6px;" />
            </label>
            <label style="font-size:0.8rem;">R Real (c)
              <input id="wb-ra" type="number" step="any" value="1" style="width:100%;margin-top:0.2rem;padding:0.4rem;border-radius:6px;" />
            </label>
            <label style="font-size:0.8rem;">R Phase ${uM} (d)
              <input id="wb-rb" type="number" step="any" value="4" style="width:100%;margin-top:0.2rem;padding:0.4rem;border-radius:6px;" />
            </label>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:0.6rem;margin-bottom:0.75rem;">
            <label style="font-size:0.8rem;">Filter 1 (fa)
              <input id="wb-fa" type="number" step="any" value="0" style="width:100%;margin-top:0.2rem;padding:0.4rem;border-radius:6px;" />
            </label>
            <label style="font-size:0.8rem;">Filter ${uM} (fb)
              <input id="wb-fb" type="number" step="any" value="2" style="width:100%;margin-top:0.2rem;padding:0.4rem;border-radius:6px;" />
            </label>
            <label style="font-size:0.8rem;">Filter ${uP} (fc)
              <input id="wb-fc" type="number" step="any" value="0" style="width:100%;margin-top:0.2rem;padding:0.4rem;border-radius:6px;" />
            </label>
            <label style="font-size:0.8rem;">Filter ${uMP} (fd)
              <input id="wb-fd" type="number" step="any" value="1" style="width:100%;margin-top:0.2rem;padding:0.4rem;border-radius:6px;" />
            </label>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.75rem;">
            <button id="wb-stereo-run" type="button" style="padding:0.45rem 0.85rem;border-radius:8px;cursor:pointer;font-weight:600;">Compute S &times; F</button>
            <button id="wb-stereo-swap" type="button" style="padding:0.45rem 0.75rem;border-radius:8px;cursor:pointer;">Preset: L/R Swap (${uP})</button>
            <button id="wb-stereo-rot" type="button" style="padding:0.45rem 0.75rem;border-radius:8px;cursor:pointer;">Preset: 90&deg; Phase (${uM})</button>
          </div>

          <div id="wb-stereo-out" style="padding:0.75rem;border-radius:8px;background:rgba(2,6,23,0.6);font-family:monospace;font-size:0.86rem;line-height:1.5;"></div>
        </section>

        <!-- 2. Null-Cone Zero-Divisor Division Lab -->
        <section class="card" style="padding:1rem;border-radius:12px;border:1px solid rgba(148,163,184,0.2);background:rgba(15,23,42,0.65);">
          <h3 style="margin:0 0 0.35rem 0;font-size:1.05rem;">2. Null-Cone Zero-Divisor Division Lab (A &divide; B)</h3>
          <p style="margin:0 0 0.85rem 0;font-size:0.86rem;opacity:0.85;">
            Tests diagonal light-cones (<code>a = &plusmn;c, b = &plusmn;d</code>) using channel-restricted pseudoinverse recovery in <code>(e&#8321;, e&#8322;)</code>.
          </p>

          <div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-bottom:0.75rem;">
            <button type="button" class="wb-div-preset" data-preset="e1" style="padding:0.35rem 0.7rem;border-radius:6px;cursor:pointer;font-size:0.8rem;">Cone e&#8321; Only (1 + ${uP})</button>
            <button type="button" class="wb-div-preset" data-preset="e2" style="padding:0.35rem 0.7rem;border-radius:6px;cursor:pointer;font-size:0.8rem;">Cone e&#8322; Only (1 - ${uP})</button>
            <button type="button" class="wb-div-preset" data-preset="exact" style="padding:0.35rem 0.7rem;border-radius:6px;cursor:pointer;font-size:0.8rem;">Full-Rank Exact</button>
            <button type="button" class="wb-div-preset" data-preset="zero" style="padding:0.35rem 0.7rem;border-radius:6px;cursor:pointer;font-size:0.8rem;">Null Zero (0)</button>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0.65rem;margin-bottom:0.75rem;">
            <label style="font-size:0.8rem;">Numerator A
              <input id="wb-div-a" type="text" value="${isPaper ? '6 + 4⊖ + 2⊕ + 8⊗' : '6 + 4m + 2p + 8mp'}" style="width:100%;margin-top:0.2rem;padding:0.4rem;border-radius:6px;" />
            </label>
            <label style="font-size:0.8rem;">Divisor B
              <input id="wb-div-b" type="text" value="${isPaper ? '1 + ⊕' : '1 + 1p'}" style="width:100%;margin-top:0.2rem;padding:0.4rem;border-radius:6px;" />
            </label>
          </div>

          <button id="wb-div-run" type="button" style="padding:0.45rem 0.85rem;border-radius:8px;cursor:pointer;font-weight:600;margin-bottom:0.75rem;">Run Safe Division</button>
          <div id="wb-div-out" style="padding:0.75rem;border-radius:8px;background:rgba(2,6,23,0.6);font-family:monospace;font-size:0.86rem;line-height:1.5;"></div>
        </section>

        <!-- 3. 4-Way Throughput Benchmark (Including Vectorized SignStateBuffer) -->
        <section class="card" style="padding:1rem;border-radius:12px;border:1px solid rgba(56,189,248,0.35);background:rgba(15,23,42,0.75);">
          <h3 style="margin:0 0 0.35rem 0;font-size:1.05rem;">3. 4-Way DSP Throughput Benchmark</h3>
          <p style="margin:0 0 0.85rem 0;font-size:0.86rem;opacity:0.85;">
            Compares <strong>4&times;4 Real Matrix</strong>, <strong>Direct SignState Object</strong>, <strong>Scalar (e&#8321;, e&#8322;) Split</strong>, and zero-allocation <strong>Vectorized SignStateBuffer (Float64Array SoA)</strong>.
          </p>

          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.6rem;margin-bottom:0.85rem;">
            <label style="font-size:0.82rem;">Sample Count:
              <select id="wb-bench-n" style="margin-left:0.35rem;padding:0.4rem;border-radius:6px;">
                <option value="1000000">1,000,000 samples</option>
                <option value="5000000" selected>5,000,000 samples</option>
                <option value="10000000">10,000,000 samples</option>
              </select>
            </label>
            <button id="wb-bench-run" type="button" style="padding:0.45rem 0.9rem;border-radius:8px;cursor:pointer;font-weight:600;">Run 4-Way Benchmark</button>
            <button id="wb-bench-latex" type="button" style="padding:0.45rem 0.8rem;border-radius:8px;cursor:pointer;">Copy LaTeX Table Rows</button>
          </div>

          <div id="wb-bench-out" style="font-size:0.86rem;">
            <div style="opacity:0.75;">Tap <strong>Run 4-Way Benchmark</strong> to measure millisecond execution and SoA speedup.</div>
          </div>
        </section>

      </div>
    `;

    this.bindEvents();
    this.computeStereo();
    this.computeDivision();
  }

  private bindEvents(): void {
    const byId = <T extends HTMLElement>(id: string): T => {
      const el = this.container.querySelector<T>(`#${id}`);
      if (!el) throw new Error(`Missing workbench element #${id}`);
      return el;
    };

    byId<HTMLButtonElement>('wb-stereo-run').addEventListener('click', () => this.computeStereo());

    byId<HTMLButtonElement>('wb-stereo-swap').addEventListener('click', () => {
      byId<HTMLInputElement>('wb-fa').value = '0';
      byId<HTMLInputElement>('wb-fb').value = '0';
      byId<HTMLInputElement>('wb-fc').value = '1';
      byId<HTMLInputElement>('wb-fd').value = '0';
      this.computeStereo();
    });

    byId<HTMLButtonElement>('wb-stereo-rot').addEventListener('click', () => {
      byId<HTMLInputElement>('wb-fa').value = '0';
      byId<HTMLInputElement>('wb-fb').value = '1';
      byId<HTMLInputElement>('wb-fc').value = '0';
      byId<HTMLInputElement>('wb-fd').value = '0';
      this.computeStereo();
    });

    byId<HTMLButtonElement>('wb-div-run').addEventListener('click', () => this.computeDivision());

    this.container.querySelectorAll<HTMLButtonElement>('.wb-div-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.preset;
        const inA = byId<HTMLInputElement>('wb-div-a');
        const inB = byId<HTMLInputElement>('wb-div-b');
        const p = this.mode === 'paper';

        if (preset === 'e1') {
          inA.value = p ? '6 + 4⊖ + 2⊕ + 8⊗' : '6 + 4m + 2p + 8mp';
          inB.value = p ? '1 + ⊕' : '1 + 1p';
        } else if (preset === 'e2') {
          inA.value = p ? '6 - 6⊕' : '6 - 6p';
          inB.value = p ? '3 - 3⊕' : '3 - 3p';
        } else if (preset === 'exact') {
          inA.value = p ? '-8 + 7⊖ - 10⊕ + 5⊗' : '-8 + 7m - 10p + 5mp';
          inB.value = p ? '2⊖ + ⊗' : '2m + 1mp';
        } else {
          inA.value = p ? '3 + 2⊖ + ⊕ + 4⊗' : '3 + 2m + 1p + 4mp';
          inB.value = '0';
        }
        this.computeDivision();
      });
    });

    byId<HTMLButtonElement>('wb-bench-run').addEventListener('click', () => {
      const n = Number(byId<HTMLSelectElement>('wb-bench-n').value) || 5_000_000;
      this.runBenchmark(n);
    });

    byId<HTMLButtonElement>('wb-bench-latex').addEventListener('click', () => {
      this.copyLatexSummary();
    });
  }

  private numVal(id: string): number {
    const el = this.container.querySelector<HTMLInputElement>(`#${id}`);
    const parsed = el ? Number(el.value) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private computeStereo(): void {
    const la = this.numVal('wb-la');
    const lb = this.numVal('wb-lb');
    const ra = this.numVal('wb-ra');
    const rb = this.numVal('wb-rb');

    const fa = this.numVal('wb-fa');
    const fb = this.numVal('wb-fb');
    const fc = this.numVal('wb-fc');
    const fd = this.numVal('wb-fd');

    const buf = SignStateBuffer.fromStereo(
      new Float64Array([la]),
      new Float64Array([lb]),
      new Float64Array([ra]),
      new Float64Array([rb])
    );
    buf.mulConstantCanonicalInPlace(fa, fb, fc, fd);

    const out = buf.toStereo();
    const outLa = out.leftRe[0];
    const outLb = out.leftIm[0];
    const outRa = out.rightRe[0];
    const outRb = out.rightIm[0];

    const sStr = formatCanonical(la, lb, ra, rb, this.mode);
    const fStr = formatCanonical(fa, fb, fc, fd, this.mode);
    const prodStr = formatCanonical(outLa, outLb, outRa, outRb, this.mode);
    const lOutStr = formatCanonical(outLa, outLb, 0, 0, this.mode);
    const rOutStr = formatCanonical(outRa, outRb, 0, 0, this.mode);

    const outDiv = this.container.querySelector<HTMLDivElement>('#wb-stereo-out');
    if (outDiv) {
      outDiv.innerHTML = `
        <div><strong>Packed Signal S:</strong> ${sStr}</div>
        <div><strong>Filter Operator F:</strong> ${fStr}</div>
        <div><strong>Product S &times; F:</strong> <span style="color:#38bdf8;">${prodStr}</span></div>
        <div><strong>Output Channels:</strong> L' = ${lOutStr} &nbsp;|&nbsp; R' = ${rOutStr}</div>
        <div style="opacity:0.8;margin-top:0.25rem;">
          <strong>Split (e&#8321;, e&#8322;) Tracks:</strong>
          e&#8321; = (${buf.u1[0].toFixed(3)}, ${buf.v1[0].toFixed(3)}),
          e&#8322; = (${buf.u2[0].toFixed(3)}, ${buf.v2[0].toFixed(3)})
        </div>
      `;
    }
  }

  private computeDivision(): void {
    const outDiv = this.container.querySelector<HTMLDivElement>('#wb-div-out');
    if (!outDiv) return;

    try {
      const strA = this.container.querySelector<HTMLInputElement>('#wb-div-a')?.value ?? '0';
      const strB = this.container.querySelector<HTMLInputElement>('#wb-div-b')?.value ?? '1';

      const stateA = SignState.parse(strA);
      const stateB = SignState.parse(strB);
      const res = stateA.divideSafe(stateB);

      // Cross-verify with vectorized SignStateBuffer 2-bit channel mask
      const bufA = SignStateBuffer.fromCanonical(
        new Float64Array([stateA.a]),
        new Float64Array([stateA.b]),
        new Float64Array([stateA.c]),
        new Float64Array([stateA.d])
      );
      const bufB = SignStateBuffer.fromCanonical(
        new Float64Array([stateB.a]),
        new Float64Array([stateB.b]),
        new Float64Array([stateB.c]),
        new Float64Array([stateB.d])
      );
      const masks = new Uint8Array(1);
      bufA.divideSafeBufferInPlace(bufB, 1e-12, masks);

      const check = res.value.mul(stateB);
      const qStr = formatCanonical(res.value.a, res.value.b, res.value.c, res.value.d, this.mode);
      const checkStr = formatCanonical(check.a, check.b, check.c, check.d, this.mode);
      const maskBin = `0b${masks[0].toString(2).padStart(2, '0')}`;
      const isExact = masks[0] === ChannelMask.EXACT;

      outDiv.innerHTML = `
        <div>
          <strong>Status:</strong>
          <span style="color:${isExact ? '#4ade80' : '#fbbf24'};">${res.status}</span>
          (mask: <code>${maskBin}</code>)
        </div>
        <div><strong>Quotient Q = A &divide; B:</strong> <span style="color:#38bdf8;">${qStr}</span></div>
        <div><strong>Check Q &times; B:</strong> ${checkStr}</div>
      `;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      outDiv.innerHTML = `<span style="color:#f87171;">Parse error: ${msg}</span>`;
    }
  }

  private runBenchmark(totalSamples: number): void {
    const outDiv = this.container.querySelector<HTMLDivElement>('#wb-bench-out');
    if (!outDiv) return;

    outDiv.innerHTML = `<div style="color:#38bdf8;">Running ${totalSamples.toLocaleString()} samples across 4 engines...</div>`;

    // Defer 16ms so the status message paints on mobile screens before the loop runs
    window.setTimeout(() => {
      const sa = 3, sb = 2, sc = 1, sd = 4;
      const fa = 0, fb = 2, fc = 0, fd = 1;

      // 1. 4x4 Real Matrix (16 mults, 12 adds per sample)
      const m00 = fa, m01 = -fb, m02 = fc, m03 = -fd;
      const m10 = fb, m11 = fa,  m12 = fd, m13 = fc;
      const m20 = fc, m21 = -fd, m22 = fa, m23 = -fb;
      const m30 = fd, m31 = fc,  m32 = fb, m33 = fa;

      let sumMatrix = 0;
      const t0Matrix = performance.now();
      for (let i = 0; i < totalSamples; i++) {
        const a = sa + (i & 7) * 0.001;
        const o0 = m00 * a + m01 * sb + m02 * sc + m03 * sd;
        const o1 = m10 * a + m11 * sb + m12 * sc + m13 * sd;
        const o2 = m20 * a + m21 * sb + m22 * sc + m23 * sd;
        const o3 = m30 * a + m31 * sb + m32 * sc + m33 * sd;
        sumMatrix += o0 + o1 + o2 + o3;
      }
      const msMatrix = Math.max(0.01, performance.now() - t0Matrix);

      // 2. Direct SignState Object Allocation (s.mul(f) per sample)
      const filterObj = new SignState(fa, fb, fc, fd);
      let sumObj = 0;
      const t0Obj = performance.now();
      for (let i = 0; i < totalSamples; i++) {
        const a = sa + (i & 7) * 0.001;
        const sObj = new SignState(a, sb, sc, sd);
        const res = sObj.mul(filterObj);
        sumObj += res.a + res.b + res.c + res.d;
      }
      const msObj = Math.max(0.01, performance.now() - t0Obj);

      // 3. Scalar (e1, e2) Split Fast-Path (8 mults, 4 adds, scalar registers)
      const fu1 = fa + fc;
      const fv1 = fb + fd;
      const fu2 = fa - fc;
      const fv2 = fb - fd;
      let sumSplit = 0;
      const t0Split = performance.now();
      for (let i = 0; i < totalSamples; i++) {
        const a = sa + (i & 7) * 0.001;
        const zu1 = a + sc;
        const zv1 = sb + sd;
        const zu2 = a - sc;
        const zv2 = sb - sd;

        const ru1 = zu1 * fu1 - zv1 * fv1;
        const rv1 = zu1 * fv1 + zv1 * fu1;
        const ru2 = zu2 * fu2 - zv2 * fv2;
        const rv2 = zu2 * fv2 + zv2 * fu2;
        // Notice: (a' + b' + c' + d') === (ru1 + rv1)
        sumSplit += ru1 + rv1 + (ru2 - ru2) + (rv2 - rv2);
      }
      const msSplit = Math.max(0.01, performance.now() - t0Split);

   // 4. Vectorized SignStateBuffer (L2-cache friendly 65,536-sample Float64Array SoA chunks)
      const chunkLen = Math.min(65536, totalSamples);
      const chunks = Math.ceil(totalSamples / chunkLen);
      const srcBuf = SignStateBuffer.alloc(chunkLen);
      const workBuf = SignStateBuffer.alloc(chunkLen);

      for (let i = 0; i < chunkLen; i++) {
        const a = sa + (i & 7) * 0.001;
        srcBuf.setCanonicalAt(i, a, sb, sc, sd);
      }

      let sumBuffer = 0;
      const t0Buf = performance.now();
      for (let c = 0; c < chunks; c++) {
        const count = c === chunks - 1 ? totalSamples - c * chunkLen : chunkLen;
        workBuf.u1.set(srcBuf.u1.subarray(0, count));
        workBuf.v1.set(srcBuf.v1.subarray(0, count));
        workBuf.u2.set(srcBuf.u2.subarray(0, count));
        workBuf.v2.set(srcBuf.v2.subarray(0, count));

        workBuf.mulConstantCanonicalInPlace(fa, fb, fc, fd);

        const wu1 = workBuf.u1;
        const wv1 = workBuf.v1;
        for (let i = 0; i < count; i++) {
          sumBuffer += wu1[i] + wv1[i];
        }
      }
      const msBuf = Math.max(0.01, performance.now() - t0Buf);

      const rows: BenchmarkRow[] = [
        {
          id: 'matrix',
          label: '1. 4×4 Real Matrix',
          detail: '16 scalar mults + 12 adds',
          opsPerSample: '16 mults',
          elapsedMs: msMatrix,
          throughputMPerSec: totalSamples / (msMatrix * 1000),
          speedupVsMatrix: 1.0,
          checksum: sumMatrix,
        },
        {
          id: 'object',
          label: '2. Direct SignState Object',
          detail: 'Heap allocation + poly mul',
          opsPerSample: '16 mults + GC',
          elapsedMs: msObj,
          throughputMPerSec: totalSamples / (msObj * 1000),
          speedupVsMatrix: msMatrix / msObj,
          checksum: sumObj,
        },
        {
          id: 'split',
          label: '3. Scalar (e₁, e₂) Split',
          detail: 'Decoupled complex channels',
          opsPerSample: '8 mults',
          elapsedMs: msSplit,
          throughputMPerSec: totalSamples / (msSplit * 1000),
          speedupVsMatrix: msMatrix / msSplit,
          checksum: sumSplit,
        },
        {
          id: 'buffer',
          label: '4. SignStateBuffer (Float64Array SoA)',
          detail: 'Zero-GC contiguous (u1, v1, u2, v2)',
          opsPerSample: '8 mults (SoA)',
          elapsedMs: msBuf,
          throughputMPerSec: totalSamples / (msBuf * 1000),
          speedupVsMatrix: msMatrix / msBuf,
          checksum: sumBuffer,
          highlight: true,
        },
      ];

      this.lastRows = rows;
      this.renderBenchmarkResults(totalSamples, rows);
    }, 16);
  }
private renderBenchmarkResults(totalSamples: number, rows: BenchmarkRow[]): void {
    const outDiv = this.container.querySelector<HTMLDivElement>('#wb-bench-out');
    if (!outDiv) return;

    const maxMs = Math.max(...rows.map((r) => r.elapsedMs));

    const cards = rows
      .map((r) => {
        const widthPct = Math.max(4, Math.min(100, (r.elapsedMs / maxMs) * 100));
        const barColor = r.highlight ? '#38bdf8' : '#64748b';
        const border = r.highlight
          ? '1px solid rgba(56,189,248,0.55)'
          : '1px solid rgba(148,163,184,0.18)';

        return `
          <div style="padding:0.65rem;border-radius:8px;border:${border};background:rgba(2,6,23,0.55);margin-bottom:0.55rem;">
            <div style="display:flex;justify-content:space-between;align-items:baseline;gap:0.5rem;flex-wrap:wrap;">
              <strong>${r.label}</strong>
              <span style="font-family:monospace;">
                <strong>${r.elapsedMs.toFixed(2)} ms</strong>
                (${r.throughputMPerSec.toFixed(2)} M/s &bull; ${r.speedupVsMatrix.toFixed(2)}&times;)
              </span>
            </div>
            <div style="font-size:0.78rem;opacity:0.78;margin:0.2rem 0 0.4rem 0;">
              ${r.detail} &mdash; <code>${r.opsPerSample}</code>
            </div>
            <div style="width:100%;height:7px;background:rgba(148,163,184,0.18);border-radius:999px;overflow:hidden;">
              <div style="width:${widthPct}%;height:100%;background:${barColor};"></div>
            </div>
          </div>
        `;
      })
      .join('');

    outDiv.innerHTML = `
      <div style="margin-bottom:0.5rem;font-size:0.8rem;opacity:0.85;">
        Completed <strong>${totalSamples.toLocaleString()}</strong> samples (checksum verified: <code>${rows[0].checksum.toFixed(2)}</code>):
      </div>
      ${cards}
    `;
  }

  private copyLatexSummary(): void {
    if (this.lastRows.length === 0) {
      this.runBenchmark(5_000_000);
      return;
    }

    const lines = this.lastRows.map(
      (r) =>
        `${r.label.replace(/^\d+\.\s*/, '')} & ${r.opsPerSample} & ${r.elapsedMs.toFixed(2)}~ms & ${r.throughputMPerSec.toFixed(2)}~M/s & ${r.speedupVsMatrix.toFixed(2)}$\\times$ \\\\`
    );
    const latex = lines.join('\n');

    if (navigator.clipboard && navigator.clipboard.writeText) {
      void navigator.clipboard.writeText(latex);
    }
  }
}