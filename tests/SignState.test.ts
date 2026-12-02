import { describe, expect, it } from 'vitest';
import { SignState } from '../src/SignState';

const ZERO = new SignState(0, 0, 0, 0);
const ONE = new SignState(1, 0, 0, 0);
const NEG_ONE = new SignState(-1, 0, 0, 0);
const UNIT_M = new SignState(0, 1, 0, 0);
const UNIT_P = new SignState(0, 0, 1, 0);
const UNIT_MP = new SignState(0, 0, 0, 1);

function expectStateClose(actual: SignState, expected: SignState, digits = 10): void {
  expect(actual).toBeDefined();
  expect(expected).toBeDefined();
  expect(actual.r).toBeCloseTo(expected.r, digits);
  expect(actual.m).toBeCloseTo(expected.m, digits);
  expect(actual.p).toBeCloseTo(expected.p, digits);
  expect(actual.mp).toBeCloseTo(expected.mp, digits);
}

describe('SignState Ring Axioms & Identities', () => {
  it('enforces unit squaring rules: ⊖² = -1, ⊕² = +1, ⊗² = -1', () => {
    expectStateClose(UNIT_M.mul(UNIT_M), NEG_ONE);
    expectStateClose(UNIT_P.mul(UNIT_P), ONE);
    expectStateClose(UNIT_MP.mul(UNIT_MP), NEG_ONE);
  });

  it('enforces commutative cross-products: ⊖⊕ = ⊕⊖ = ⊗', () => {
    expectStateClose(UNIT_M.mul(UNIT_P), UNIT_MP);
    expectStateClose(UNIT_P.mul(UNIT_M), UNIT_MP);
    expectStateClose(UNIT_M.mul(UNIT_MP), new SignState(0, 0, -1, 0));
    expectStateClose(UNIT_P.mul(UNIT_MP), UNIT_M);

    const x = new SignState(3.2, -1.5, 4.1, 2.7);
    const y = new SignState(-2.4, 5.0, -1.1, 3.8);
    expectStateClose(x.mul(y), y.mul(x));
  });

  it('verifies reciprocals: 1/⊖ = -⊖, 1/⊕ = +⊕, 1/⊗ = -⊗', () => {
    const invM = ONE.divideSafe(UNIT_M);
    expect(invM.status).toBe('EXACT');
    expectStateClose(invM.quotient, new SignState(0, -1, 0, 0));

    const invP = ONE.divideSafe(UNIT_P);
    expect(invP.status).toBe('EXACT');
    expectStateClose(invP.quotient, new SignState(0, 0, 1, 0));

    const invMP = ONE.divideSafe(UNIT_MP);
    expect(invMP.status).toBe('EXACT');
    expectStateClose(invMP.quotient, new SignState(0, 0, 0, -1));
  });

  it('verifies all 4 discrete roots of x² - 1 = 0: (+1, -1, +⊕, -⊕)', () => {
    const roots = [
      new SignState(1, 0, 0, 0),
      new SignState(-1, 0, 0, 0),
      new SignState(0, 0, 1, 0),
      new SignState(0, 0, -1, 0),
    ];
    for (const root of roots) {
      expectStateClose(root.mul(root), ONE);
    }
  });

  it('verifies all 4 discrete roots of x² + 1 = 0: (+⊖, -⊖, +⊗, -⊗)', () => {
    const roots = [
      new SignState(0, 1, 0, 0),
      new SignState(0, -1, 0, 0),
      new SignState(0, 0, 0, 1),
      new SignState(0, 0, 0, -1),
    ];
    for (const root of roots) {
      expectStateClose(root.mul(root), NEG_ONE);
    }
  });

  it('parses both ASCII suffixes (1m, 1p, 1mp) and glyphs (⊖, ⊕, ⊗)', () => {
    const fromCode = SignState.parse('3 + 2m + 1p + 4mp');
    const fromPaper = SignState.parse('3 + 2⊖ + ⊕ + 4⊗');
    const expected = new SignState(3, 2, 1, 4);

    expectStateClose(fromCode, expected);
    expectStateClose(fromPaper, expected);
  });

  it('reproduces the stereo phase-shift and cross-feed benchmark S × F', () => {
    const signal = new SignState(3, 2, 1, 4);
    const filter = new SignState(0, 2, 0, 1);
    const output = signal.mul(filter);

    expectStateClose(output, new SignState(-8, 7, -10, 5));
  });
});

describe('SignState Null-Cone Zero-Divisor Division (divideSafe)', () => {
  it('handles EXACT full-rank division off the 45° light-cones', () => {
    const expectedQuotient = new SignState(3, -1, 1, 2);
    const divisor = new SignState(2, 1, 0, 0);
    const product = expectedQuotient.mul(divisor);

    const res = product.divideSafe(divisor);
    expect(res.status).toBe('EXACT');
    expectStateClose(res.quotient, expectedQuotient);
  });

  it('triggers PSEUDOINVERSE_E1_ONLY when a = +c and b = +d (e₂ collapsed)', () => {
    const target = new SignState(6, 4, 2, 8);
    const nullConeE2 = new SignState(1, 0, 1, 0);

    const res = target.divideSafe(nullConeE2);
    expect(res.status).toBe('PSEUDOINVERSE_E1_ONLY');
    expectStateClose(res.quotient, new SignState(2, 3, 2, 3));
  });

  it('triggers PSEUDOINVERSE_E2_ONLY when a = -c and b = -d (e₁ collapsed)', () => {
    const target = new SignState(6, 4, 2, 8);
    const nullConeE1 = new SignState(1, 0, -1, 0);

    const res = target.divideSafe(nullConeE1);
    expect(res.status).toBe('PSEUDOINVERSE_E2_ONLY');
    expectStateClose(res.quotient, new SignState(1, -1, -1, 1));
  });

  it('triggers ZERO_DIVISOR_NULL when both channels collapse', () => {
    const target = new SignState(6, 4, 2, 8);
    const res = target.divideSafe(ZERO);

    expect(res.status).toBe('ZERO_DIVISOR_NULL');
    expectStateClose(res.quotient, ZERO);
  });
});
