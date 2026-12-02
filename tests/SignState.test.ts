import { describe, it, expect } from 'vitest';
import { SignState } from '../src/SignState';

const one = new SignState(1, 0, 0, 0);
const negOne = new SignState(-1, 0, 0, 0);
const minusUnit = new SignState(0, 1, 0, 0); // ⊖ (1m)
const plusUnit = new SignState(0, 0, 1, 0);  // ⊕ (1p)
const crossUnit = new SignState(0, 0, 0, 1); // ⊗ (1mp)

function expectStateClose(actual: SignState, expected: SignState, digits = 10) {
  expect(actual.a).toBeCloseTo(expected.a, digits);
  expect(actual.b).toBeCloseTo(expected.b, digits);
  expect(actual.c).toBeCloseTo(expected.c, digits);
  expect(actual.d).toBeCloseTo(expected.d, digits);
}

describe('SignState Ring Axioms & Identities', () => {
  it('enforces unit squaring rules: ⊖² = -1, ⊕² = +1, ⊗² = -1', () => {
    expectStateClose(minusUnit.mul(minusUnit), negOne);
    expectStateClose(plusUnit.mul(plusUnit), one);
    expectStateClose(crossUnit.mul(crossUnit), negOne);
  });

  it('enforces commutative cross-products: ⊖⊕ = ⊕⊖ = ⊗', () => {
    expectStateClose(minusUnit.mul(plusUnit), crossUnit);
    expectStateClose(plusUnit.mul(minusUnit), crossUnit);

    const z1 = new SignState(3, -2, 1.5, 4);
    const z2 = new SignState(-1, 5, -3, 2);
    expectStateClose(z1.mul(z2), z2.mul(z1));
  });

  it('verifies reciprocals: 1/⊖ = -⊖, 1/⊕ = +⊕, 1/⊗ = -⊗', () => {
    expectStateClose(one.divideSafe(minusUnit).value, new SignState(0, -1, 0, 0));
    expectStateClose(one.divideSafe(plusUnit).value, new SignState(0, 0, 1, 0));
    expectStateClose(one.divideSafe(crossUnit).value, new SignState(0, 0, 0, -1));
  });

  it('verifies all 4 discrete roots of x² - 1 = 0: {+1, -1, +⊕, -⊕}', () => {
    const rootsPlus = [
      new SignState(1, 0, 0, 0),
      new SignState(-1, 0, 0, 0),
      new SignState(0, 0, 1, 0),
      new SignState(0, 0, -1, 0),
    ];
    for (const r of rootsPlus) {
      expectStateClose(r.mul(r), one);
    }
  });

  it('verifies all 4 discrete roots of x² + 1 = 0: {+⊖, -⊖, +⊗, -⊗}', () => {
    const rootsMinus = [
      new SignState(0, 1, 0, 0),
      new SignState(0, -1, 0, 0),
      new SignState(0, 0, 0, 1),
      new SignState(0, 0, 0, -1),
    ];
    for (const r of rootsMinus) {
      expectStateClose(r.mul(r), negOne);
    }
  });

  it('parses both ASCII suffixes (1m, 1p, 1mp) and glyphs (⊖, ⊕, ⊗)', () => {
    const ascii = SignState.parse('3 + 2m + 1p + 4mp');
    const glyph = SignState.parse('3 + 2⊖ + ⊕ + 4⊗');
    const expected = new SignState(3, 2, 1, 4);
    expectStateClose(ascii, expected);
    expectStateClose(glyph, expected);
  });

  it('reproduces the stereo phase-shift and cross-feed benchmark S × F', () => {
    const S = new SignState(3, 2, 1, 4);
    const F = new SignState(0, 2, 0, 1); // ⊖(2 + ⊕) = 2⊖ + ⊗
    expectStateClose(S.mul(F), new SignState(-8, 7, -10, 5));
  });
});

describe('SignState Null-Cone Zero-Divisor Division (divideSafe)', () => {
  it('handles EXACT full-rank division off the 45° light-cones', () => {
    const num = new SignState(-8, 7, -10, 5);
    const den = new SignState(0, 2, 0, 1);
    const res = num.divideSafe(den);
    expect(res.status).toBe('EXACT');
    expectStateClose(res.value, new SignState(3, 2, 1, 4));
  });

  it('triggers PSEUDOINVERSE_E1_ONLY when a = +c and b = +d (e₂ collapsed)', () => {
    // (10 + 10⊕) / (5 + 5⊕) -> 2e₁ + 0e₂ = 1 + ⊕
    const num = new SignState(10, 0, 10, 0);
    const den = new SignState(5, 0, 5, 0);
    const res = num.divideSafe(den);
    expect(res.status).toBe('PSEUDOINVERSE_E1_ONLY');
    expectStateClose(res.value, new SignState(1, 0, 1, 0));
    expectStateClose(res.value.mul(den), num);
  });

  it('triggers PSEUDOINVERSE_E2_ONLY when a = -c and b = -d (e₁ collapsed)', () => {
    // (6 - 6⊕) / (3 - 3⊕) -> 0e₁ + 2e₂ = 1 - ⊕
    const num = new SignState(6, 0, -6, 0);
    const den = new SignState(3, 0, -3, 0);
    const res = num.divideSafe(den);
    expect(res.status).toBe('PSEUDOINVERSE_E2_ONLY');
    expectStateClose(res.value, new SignState(1, 0, -1, 0));
    expectStateClose(res.value.mul(den), num);
  });

  it('triggers ZERO_DIVISOR_NULL when dividing by 0 without NaN/Infinity', () => {
    const num = new SignState(3, 2, 1, 4);
    const zero = new SignState(0, 0, 0, 0);
    const res = num.divideSafe(zero);
    expect(res.status).toBe('ZERO_DIVISOR_NULL');
    expectStateClose(res.value, zero);
  });
});
