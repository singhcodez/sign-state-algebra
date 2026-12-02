/**
 * 2-bit channel-validity masks returned by {@link SignStateBuffer.divideSafeBufferInPlace}.
 * - `0b00` (0): Both channels collapsed (ZERO_DIVISOR_NULL)
 * - `0b01` (1): Channel e₁ active, e₂ muted on light-cone (PSEUDOINVERSE_E1_ONLY)
 * - `0b10` (2): Channel e₂ active, e₁ muted on light-cone (PSEUDOINVERSE_E2_ONLY)
 * - `0b11` (3): Both channels active (EXACT)
 */
export const ChannelMask = {
  ZERO_DIVISOR_NULL: 0b00,
  PSEUDOINVERSE_E1_ONLY: 0b01,
  PSEUDOINVERSE_E2_ONLY: 0b10,
  EXACT: 0b11,
} as const;

export type ChannelMaskCode = (typeof ChannelMask)[keyof typeof ChannelMask];

/**
 * Zero-allocation Struct-of-Arrays (SoA) buffer for bulk Sign-State Algebra (⊖, ⊕, ⊗)
 * signal processing. Stores samples directly in the orthogonal idempotent split basis:
 *
 *   Z = (u1 + v1·⊖)e₁ + (u2 + v2·⊖)e₂
 *
 * where e₁ = (1 + ⊕)/2 and e₂ = (1 - ⊕)/2.
 */
export class SignStateBuffer {
  /** Number of 4D Sign-State samples stored in this buffer. */
  public readonly length: number;

  /** Real part of idempotent channel e₁ (u1 = a + c). */
  public readonly u1: Float64Array;

  /** Circular (⊖) part of idempotent channel e₁ (v1 = b + d). */
  public readonly v1: Float64Array;

  /** Real part of idempotent channel e₂ (u2 = a - c). */
  public readonly u2: Float64Array;

  /** Circular (⊖) part of idempotent channel e₂ (v2 = b - d). */
  public readonly v2: Float64Array;

  constructor(
    length: number,
    u1?: Float64Array,
    v1?: Float64Array,
    u2?: Float64Array,
    v2?: Float64Array
  ) {
    if (!Number.isInteger(length) || length < 0) {
      throw new RangeError(`SignStateBuffer length must be a non-negative integer, got ${length}`);
    }
    this.length = length;
    this.u1 = u1 ?? new Float64Array(length);
    this.v1 = v1 ?? new Float64Array(length);
    this.u2 = u2 ?? new Float64Array(length);
    this.v2 = v2 ?? new Float64Array(length);

    if (
      this.u1.length !== length ||
      this.v1.length !== length ||
      this.u2.length !== length ||
      this.v2.length !== length
    ) {
      throw new RangeError('All four Float64Array tracks must match buffer length.');
    }
  }

  /** Allocates a zero-initialized buffer of `length` samples. */
  public static alloc(length: number): SignStateBuffer {
    return new SignStateBuffer(length);
  }

  /**
   * Builds a buffer from separate canonical `(a, b, c, d)` arrays where
   * `Z = a + b⊖ + c⊕ + d⊗`.
   */
  public static fromCanonical(
    a: ArrayLike<number>,
    b: ArrayLike<number>,
    c: ArrayLike<number>,
    d: ArrayLike<number>
  ): SignStateBuffer {
    const n = a.length;
    if (b.length !== n || c.length !== n || d.length !== n) {
      throw new RangeError('Canonical component arrays must have identical length.');
    }
    const buf = new SignStateBuffer(n);
    const { u1, v1, u2, v2 } = buf;
    for (let i = 0; i < n; i++) {
      const ai = a[i];
      const bi = b[i];
      const ci = c[i];
      const di = d[i];
      u1[i] = ai + ci;
      v1[i] = bi + di;
      u2[i] = ai - ci;
      v2[i] = bi - di;
    }
    return buf;
  }

  /**
   * Builds a buffer from a flat interleaved `[a0, b0, c0, d0, a1, b1, c1, d1, ...]` array.
   */
  public static fromInterleaved(abcd: ArrayLike<number>): SignStateBuffer {
    if (abcd.length % 4 !== 0) {
      throw new RangeError('Interleaved array length must be a multiple of 4.');
    }
    const n = abcd.length / 4;
    const buf = new SignStateBuffer(n);
    const { u1, v1, u2, v2 } = buf;
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      const a = abcd[j];
      const b = abcd[j + 1];
      const c = abcd[j + 2];
      const d = abcd[j + 3];
      u1[i] = a + c;
      v1[i] = b + d;
      u2[i] = a - c;
      v2[i] = b - d;
    }
    return buf;
  }

  /**
   * Packs stereo wave channels `L = leftRe + leftIm·⊖` and `R = rightRe + rightIm·⊖`
   * into `S = L + R⊕` directly in `(e₁, e₂)` split coordinates.
   */
  public static fromStereo(
    leftRe: ArrayLike<number>,
    leftIm: ArrayLike<number>,
    rightRe: ArrayLike<number>,
    rightIm: ArrayLike<number>
  ): SignStateBuffer {
    return SignStateBuffer.fromCanonical(leftRe, leftIm, rightRe, rightIm);
  }

  /** Reads canonical `(a, b, c, d)` values at sample `index`. */
  public getCanonicalAt(index: number): [number, number, number, number] {
    const u1 = this.u1[index];
    const v1 = this.v1[index];
    const u2 = this.u2[index];
    const v2 = this.v2[index];
    return [0.5 * (u1 + u2), 0.5 * (v1 + v2), 0.5 * (u1 - u2), 0.5 * (v1 - v2)];
  }

  /** Writes canonical `(a, b, c, d)` values into sample `index` without allocation. */
  public setCanonicalAt(index: number, a: number, b: number, c: number, d: number): void {
    this.u1[index] = a + c;
    this.v1[index] = b + d;
    this.u2[index] = a - c;
    this.v2[index] = b - d;
  }

  /** Converts split channels back into separate `(a, b, c, d)` `Float64Array` tracks. */
  public toCanonical(
    outA = new Float64Array(this.length),
    outB = new Float64Array(this.length),
    outC = new Float64Array(this.length),
    outD = new Float64Array(this.length)
  ): { a: Float64Array; b: Float64Array; c: Float64Array; d: Float64Array } {
    const n = this.length;
    const { u1, v1, u2, v2 } = this;
    for (let i = 0; i < n; i++) {
      outA[i] = 0.5 * (u1[i] + u2[i]);
      outB[i] = 0.5 * (v1[i] + v2[i]);
      outC[i] = 0.5 * (u1[i] - u2[i]);
      outD[i] = 0.5 * (v1[i] - v2[i]);
    }
    return { a: outA, b: outB, c: outC, d: outD };
  }

  /** Unpacks split channels into `[a0, b0, c0, d0, ...]` interleaved layout. */
  public toInterleaved(out = new Float64Array(this.length * 4)): Float64Array {
    const n = this.length;
    const { u1, v1, u2, v2 } = this;
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      out[j] = 0.5 * (u1[i] + u2[i]);
      out[j + 1] = 0.5 * (v1[i] + v2[i]);
      out[j + 2] = 0.5 * (u1[i] - u2[i]);
      out[j + 3] = 0.5 * (v1[i] - v2[i]);
    }
    return out;
  }

  /** Unpacks stereo wave channels `L = leftRe + leftIm·⊖` and `R = rightRe + rightIm·⊖`. */
  public toStereo(
    outLeftRe = new Float64Array(this.length),
    outLeftIm = new Float64Array(this.length),
    outRightRe = new Float64Array(this.length),
    outRightIm = new Float64Array(this.length)
  ): {
    leftRe: Float64Array;
    leftIm: Float64Array;
    rightRe: Float64Array;
    rightIm: Float64Array;
  } {
    const { a, b, c, d } = this.toCanonical(outLeftRe, outLeftIm, outRightRe, outRightIm);
    return { leftRe: a, leftIm: b, rightRe: c, rightIm: d };
  }

  /** Adds `other` into `this` buffer in place (`this += other`). */
  public addInPlace(other: SignStateBuffer): this {
    this.assertSameLength(other);
    const n = this.length;
    const { u1, v1, u2, v2 } = this;
    const { u1: ou1, v1: ov1, u2: ou2, v2: ov2 } = other;
    for (let i = 0; i < n; i++) {
      u1[i] += ou1[i];
      v1[i] += ov1[i];
      u2[i] += ou2[i];
      v2[i] += ov2[i];
    }
    return this;
  }

  /** Subtracts `other` from `this` buffer in place (`this -= other`). */
  public subInPlace(other: SignStateBuffer): this {
    this.assertSameLength(other);
    const n = this.length;
    const { u1, v1, u2, v2 } = this;
    const { u1: ou1, v1: ov1, u2: ou2, v2: ov2 } = other;
    for (let i = 0; i < n; i++) {
      u1[i] -= ou1[i];
      v1[i] -= ov1[i];
      u2[i] -= ou2[i];
      v2[i] -= ov2[i];
    }
    return this;
  }

  /**
   * Multiplies every sample in place by a constant Sign-State filter `F = a + b⊖ + c⊕ + d⊗`.
   * Compiles `F` into `(e₁, e₂)` once outside the loop, executing only 8 multiplications
   * and 4 additions per sample.
   */
  public mulConstantCanonicalInPlace(a: number, b: number, c: number, d: number): this {
    const fu1 = a + c;
    const fv1 = b + d;
    const fu2 = a - c;
    const fv2 = b - d;

    const n = this.length;
    const { u1, v1, u2, v2 } = this;
    for (let i = 0; i < n; i++) {
      const zu1 = u1[i];
      const zv1 = v1[i];
      const zu2 = u2[i];
      const zv2 = v2[i];

      u1[i] = zu1 * fu1 - zv1 * fv1;
      v1[i] = zu1 * fv1 + zv1 * fu1;
      u2[i] = zu2 * fu2 - zv2 * fv2;
      v2[i] = zu2 * fv2 + zv2 * fu2;
    }
    return this;
  }

  /**
   * Element-wise multiplication `this[i] *= other[i]` in `(e₁, e₂)` split layout
   * (8 real multiplications per sample, zero cross-channel interference).
   */
  public mulBufferInPlace(other: SignStateBuffer): this {
    this.assertSameLength(other);
    const n = this.length;
    const { u1, v1, u2, v2 } = this;
    const { u1: wu1, v1: wv1, u2: wu2, v2: wv2 } = other;
    for (let i = 0; i < n; i++) {
      const zu1 = u1[i];
      const zv1 = v1[i];
      const zu2 = u2[i];
      const zv2 = v2[i];

      const xu1 = wu1[i];
      const yv1 = wv1[i];
      const xu2 = wu2[i];
      const yv2 = wv2[i];

      u1[i] = zu1 * xu1 - zv1 * yv1;
      v1[i] = zu1 * yv1 + zv1 * xu1;
      u2[i] = zu2 * xu2 - zv2 * yv2;
      v2[i] = zu2 * yv2 + zv2 * xu2;
    }
    return this;
  }

  /**
   * Fault-tolerant element-wise division `this[i] /= divisor[i]` with channel-restricted
   * pseudoinverse recovery on `45°` null-cone zero divisors (`a = ±c, b = ±d`).
   *
   * @param divisor Denominator buffer
   * @param eps Relative/minimum squared-magnitude threshold (default `1e-12`)
   * @param outMask Optional `Uint8Array` receiving 2-bit {@link ChannelMask} flags per sample
   */
  public divideSafeBufferInPlace(
    divisor: SignStateBuffer,
    eps = 1e-12,
    outMask?: Uint8Array
  ): this {
    this.assertSameLength(divisor);
    if (outMask && outMask.length !== this.length) {
      throw new RangeError('outMask length must match SignStateBuffer length.');
    }

    const n = this.length;
    const { u1, v1, u2, v2 } = this;
    const { u1: wu1, v1: wv1, u2: wu2, v2: wv2 } = divisor;

    for (let i = 0; i < n; i++) {
      const xu1 = wu1[i];
      const yv1 = wv1[i];
      const xu2 = wu2[i];
      const yv2 = wv2[i];

      const norm1 = xu1 * xu1 + yv1 * yv1;
      const norm2 = xu2 * xu2 + yv2 * yv2;
      const cutoff = Math.max(eps, eps * Math.max(norm1, norm2));

      let mask = 0;

      if (norm1 > cutoff) {
        const inv1 = 1 / norm1;
        const zu1 = u1[i];
        const zv1 = v1[i];
        u1[i] = (zu1 * xu1 + zv1 * yv1) * inv1;
        v1[i] = (zv1 * xu1 - zu1 * yv1) * inv1;
        mask |= ChannelMask.PSEUDOINVERSE_E1_ONLY;
      } else {
        u1[i] = 0;
        v1[i] = 0;
      }

      if (norm2 > cutoff) {
        const inv2 = 1 / norm2;
        const zu2 = u2[i];
        const zv2 = v2[i];
        u2[i] = (zu2 * xu2 + zv2 * yv2) * inv2;
        v2[i] = (zv2 * xu2 - zu2 * yv2) * inv2;
        mask |= ChannelMask.PSEUDOINVERSE_E2_ONLY;
      } else {
        u2[i] = 0;
        v2[i] = 0;
      }

      if (outMask) {
        outMask[i] = mask;
      }
    }
    return this;
  }

  /**
   * Smooth Tikhonov (ridge) damped division `z_k * conj(w_k) / (|w_k|^2 + lambda^2)`.
   * Eliminates discontinuous switching clicks near `45°` light-cones in real-time audio/sensor streams.
   */
  public divideTikhonovBufferInPlace(divisor: SignStateBuffer, lambda = 1e-6): this {
    this.assertSameLength(divisor);
    const lambdaSq = lambda * lambda;
    const n = this.length;
    const { u1, v1, u2, v2 } = this;
    const { u1: wu1, v1: wv1, u2: wu2, v2: wv2 } = divisor;

    for (let i = 0; i < n; i++) {
      const xu1 = wu1[i];
      const yv1 = wv1[i];
      const xu2 = wu2[i];
      const yv2 = wv2[i];

      const inv1 = 1 / (xu1 * xu1 + yv1 * yv1 + lambdaSq);
      const inv2 = 1 / (xu2 * xu2 + yv2 * yv2 + lambdaSq);

      const zu1 = u1[i];
      const zv1 = v1[i];
      const zu2 = u2[i];
      const zv2 = v2[i];

      u1[i] = (zu1 * xu1 + zv1 * yv1) * inv1;
      v1[i] = (zv1 * xu1 - zu1 * yv1) * inv1;
      u2[i] = (zu2 * xu2 + zv2 * yv2) * inv2;
      v2[i] = (zv2 * xu2 - zu2 * yv2) * inv2;
    }
    return this;
  }

  /**
   * Applies a circular phase rotation `e^(⊖·theta) = cos(theta) + ⊖·sin(theta)` across all samples.
   */
  public applyCircularRotationInPlace(theta: number): this {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const n = this.length;
    const { u1, v1, u2, v2 } = this;
    for (let i = 0; i < n; i++) {
      const zu1 = u1[i];
      const zv1 = v1[i];
      const zu2 = u2[i];
      const zv2 = v2[i];

      u1[i] = zu1 * c - zv1 * s;
      v1[i] = zu1 * s + zv1 * c;
      u2[i] = zu2 * c - zv2 * s;
      v2[i] = zu2 * s + zv2 * c;
    }
    return this;
  }

  /**
   * Applies a hyperbolic Lorentz boost `e^(⊕·phi) = cosh(phi) + ⊕·sinh(phi)` across all samples.
   * In `(e₁, e₂)` coordinates, this scales `e₁` by `e^phi` and `e₂` by `e^-phi` (4 multiplications/sample).
   */
  public applyLorentzBoostInPlace(phi: number): this {
    const scale1 = Math.exp(phi);
    const scale2 = Math.exp(-phi);
    const n = this.length;
    const { u1, v1, u2, v2 } = this;
    for (let i = 0; i < n; i++) {
      u1[i] *= scale1;
      v1[i] *= scale1;
      u2[i] *= scale2;
      v2[i] *= scale2;
    }
    return this;
  }

  /**
   * Computes the positive-definite Euclidean split norm `||Z|| = sqrt(a^2 + b^2 + c^2 + d^2)`
   * for each sample into `out`.
   */
  public energyInto(out = new Float64Array(this.length)): Float64Array {
    if (out.length !== this.length) {
      throw new RangeError('Output array length must match SignStateBuffer length.');
    }
    const n = this.length;
    const { u1, v1, u2, v2 } = this;
    for (let i = 0; i < n; i++) {
      const mag1Sq = u1[i] * u1[i] + v1[i] * v1[i];
      const mag2Sq = u2[i] * u2[i] + v2[i] * v2[i];
      out[i] = Math.sqrt(0.5 * (mag1Sq + mag2Sq));
    }
    return out;
  }

  private assertSameLength(other: SignStateBuffer): void {
    if (other.length !== this.length) {
      throw new RangeError(
        `Buffer length mismatch: expected ${this.length}, received ${other.length}.`
      );
    }
  }
}
