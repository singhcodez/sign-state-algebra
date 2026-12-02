import { describe, it, expect } from 'vitest';
import { SignState } from '../src/SignState';
import { SignStateBuffer, ChannelMask } from '../src/SignStateBuffer';

describe('SignStateBuffer Vectorized SoA Engine', () => {
  it('round-trips canonical, interleaved, and stereo layouts without loss', () => {
    const a = new Float64Array([3, -1, 0.5]);
    const b = new Float64Array([2, 4, -2.5]);
    const c = new Float64Array([1, 0, 3.25]);
    const d = new Float64Array([4, -3, 1.75]);

    const buf = SignStateBuffer.fromCanonical(a, b, c, d);
    expect(buf.length).toBe(3);

    const interleaved = buf.toInterleaved();
    const fromInter = SignStateBuffer.fromInterleaved(interleaved);
    const back = fromInter.toCanonical();

    for (let i = 0; i < 3; i++) {
      expect(back.a[i]).toBeCloseTo(a[i], 12);
      expect(back.b[i]).toBeCloseTo(b[i], 12);
      expect(back.c[i]).toBeCloseTo(c[i], 12);
      expect(back.d[i]).toBeCloseTo(d[i], 12);
    }
  });

  it('matches scalar SignState multiplication across bulk buffers', () => {
    const count = 256;
    const bufA = SignStateBuffer.alloc(count);
    const bufB = SignStateBuffer.alloc(count);

    for (let i = 0; i < count; i++) {
      bufA.setCanonicalAt(i, Math.sin(i), Math.cos(i), i * 0.01, -i * 0.02);
      bufB.setCanonicalAt(i, 1.5, -0.5, 0.25, 2.0);
    }

    const expected: SignState[] = [];
    for (let i = 0; i < count; i++) {
      const [a1, b1, c1, d1] = bufA.getCanonicalAt(i);
      const [a2, b2, c2, d2] = bufB.getCanonicalAt(i);
      expected.push(new SignState(a1, b1, c1, d1).mul(new SignState(a2, b2, c2, d2)));
    }

    bufA.mulBufferInPlace(bufB);

    for (let i = 0; i < count; i++) {
      const [ra, rb, rc, rd] = bufA.getCanonicalAt(i);
      expect(ra).toBeCloseTo(expected[i].a, 10);
      expect(rb).toBeCloseTo(expected[i].b, 10);
      expect(rc).toBeCloseTo(expected[i].c, 10);
      expect(rd).toBeCloseTo(expected[i].d, 10);
    }
  });

  it('executes constant stereo filter F = 2⊖ + ⊗ via mulConstantCanonicalInPlace', () => {
    const stereo = SignStateBuffer.fromStereo(
      new Float64Array([3]),
      new Float64Array([2]),
      new Float64Array([1]),
      new Float64Array([4])
    );

    stereo.mulConstantCanonicalInPlace(0, 2, 0, 1);
    const out = stereo.toStereo();

    expect(out.leftRe[0]).toBeCloseTo(-8, 12);
    expect(out.leftIm[0]).toBeCloseTo(7, 12);
    expect(out.rightRe[0]).toBeCloseTo(-10, 12);
    expect(out.rightIm[0]).toBeCloseTo(5, 12);
  });

  it('isolates null-cone zero divisors with 2-bit channel masks and Tikhonov damping', () => {
    const num = SignStateBuffer.fromCanonical(
      new Float64Array([10, 6, 4, 3]),
      new Float64Array([0, 0, 2, 2]),
      new Float64Array([10, -6, 1, 1]),
      new Float64Array([0, 0, 3, 4])
    );
    const den = SignStateBuffer.fromCanonical(
      new Float64Array([5, 3, 2, 0]),
      new Float64Array([0, 0, 1, 0]),
      new Float64Array([5, -3, 0.5, 0]),
      new Float64Array([0, 0, -0.5, 0])
    );

    const masks = new Uint8Array(4);
    const safeCopy = SignStateBuffer.fromInterleaved(num.toInterleaved());
    safeCopy.divideSafeBufferInPlace(den, 1e-12, masks);

    expect(masks[0]).toBe(ChannelMask.PSEUDOINVERSE_E1_ONLY);
    expect(masks[1]).toBe(ChannelMask.PSEUDOINVERSE_E2_ONLY);
    expect(masks[2]).toBe(ChannelMask.EXACT);
    expect(masks[3]).toBe(ChannelMask.ZERO_DIVISOR_NULL);

    expect(safeCopy.getCanonicalAt(0)).toEqual([1, 0, 1, 0]);
    expect(safeCopy.getCanonicalAt(1)).toEqual([1, 0, -1, 0]);
    expect(safeCopy.getCanonicalAt(3)).toEqual([0, 0, 0, 0]);

    // Tikhonov damping stays finite and smooth on zero denominators
    const tikhonovCopy = SignStateBuffer.fromInterleaved(num.toInterleaved());
    tikhonovCopy.divideTikhonovBufferInPlace(den, 1e-4);
    const [a3, b3, c3, d3] = tikhonovCopy.getCanonicalAt(3);
    expect(Number.isFinite(a3)).toBe(true);
    expect(Number.isFinite(b3)).toBe(true);
    expect(Number.isFinite(c3)).toBe(true);
    expect(Number.isFinite(d3)).toBe(true);
  });

  it('preserves hyperbolic split invariant |z1|*|z2| under Lorentz boosts', () => {
    const buf = SignStateBuffer.fromCanonical(
      new Float64Array([5]),
      new Float64Array([0]),
      new Float64Array([3]),
      new Float64Array([0])
    );

    buf.applyLorentzBoostInPlace(0.85);
    const [t, , x] = buf.getCanonicalAt(0);
    // Spacetime interval t^2 - x^2 = 5^2 - 3^2 = 16 remains invariant
    expect(t * t - x * x).toBeCloseTo(16, 10);
  });
});
