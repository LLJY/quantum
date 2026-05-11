import {
  abs2,
  add,
  clone,
  complex,
  conjMul,
  formatComplex,
  formatComplexLatex,
  isComplexNearZero,
  mul,
  scale,
  sub,
} from "./complex.js";

const INV_SQRT_2 = 1 / Math.sqrt(2);
const EPS = 1e-12;

function assertQubit(n, q) {
  if (!Number.isInteger(q) || q < 0 || q >= n) {
    throw new RangeError(`Qubit index ${q} is outside 0..${n - 1}`);
  }
}

export function bitMask(n, q) {
  assertQubit(n, q);
  return 1 << (n - 1 - q);
}

export function bitOf(index, n, q) {
  return (index & bitMask(n, q)) === 0 ? 0 : 1;
}

export function basisLabel(index, n) {
  return index.toString(2).padStart(n, "0");
}

function pauliAction(index, n, q, axis) {
  const bit = bitOf(index, n, q);
  const mask = bitMask(n, q);
  if (axis === "x") return { index: index ^ mask, phase: complex(1, 0) };
  if (axis === "y") return { index: index ^ mask, phase: bit === 0 ? complex(0, 1) : complex(0, -1) };
  if (axis === "z") return { index, phase: complex(bit === 0 ? 1 : -1, 0) };
  throw new Error(`Unknown Pauli axis: ${axis}`);
}

function relativePhaseSign(a, b, eps = 1e-6) {
  const denom = abs2(a);
  if (denom < eps) return null;

  const ratio = conjMul(a, b);
  const real = ratio.re / denom;
  const imag = ratio.im / denom;
  if (Math.abs(imag) > eps) return null;
  if (Math.abs(real - 1) < eps) return "+";
  if (Math.abs(real + 1) < eps) return "-";
  return null;
}

function hasOnlyEqualPairSupport(state, firstIndex, secondIndex, eps = 1e-6) {
  for (let i = 0; i < state.length; i += 1) {
    if (i !== firstIndex && i !== secondIndex && !isComplexNearZero(state[i], eps)) return false;
  }
  return Math.abs(abs2(state[firstIndex]) - 0.5) < eps && Math.abs(abs2(state[secondIndex]) - 0.5) < eps;
}

export class QuantumState {
  constructor(qubits = 2) {
    this.reset(qubits);
  }

  reset(qubits = this.n) {
    if (!Number.isInteger(qubits) || qubits < 1 || qubits > 4) {
      throw new RangeError("This visualizer supports 1 to 4 qubits.");
    }
    this.n = qubits;
    this.state = Array.from({ length: 2 ** qubits }, () => complex(0, 0));
    this.state[0] = complex(1, 0);
  }

  cloneState() {
    return this.state.map(clone);
  }

  applyX(q) {
    assertQubit(this.n, q);
    const mask = bitMask(this.n, q);
    for (let i = 0; i < this.state.length; i += 1) {
      if ((i & mask) === 0) {
        const j = i | mask;
        [this.state[i], this.state[j]] = [this.state[j], this.state[i]];
      }
    }
  }

  applyZ(q) {
    assertQubit(this.n, q);
    const mask = bitMask(this.n, q);
    for (let i = 0; i < this.state.length; i += 1) {
      if ((i & mask) !== 0) this.state[i] = scale(this.state[i], -1);
    }
  }

  applyH(q) {
    assertQubit(this.n, q);
    const mask = bitMask(this.n, q);
    for (let i = 0; i < this.state.length; i += 1) {
      if ((i & mask) === 0) {
        const j = i | mask;
        const a = this.state[i];
        const b = this.state[j];
        this.state[i] = scale(add(a, b), INV_SQRT_2);
        this.state[j] = scale(sub(a, b), INV_SQRT_2);
      }
    }
  }

  applyCNOT(control, target) {
    assertQubit(this.n, control);
    assertQubit(this.n, target);
    if (control === target) throw new Error("CNOT needs two different qubits.");

    const controlMask = bitMask(this.n, control);
    const targetMask = bitMask(this.n, target);
    for (let i = 0; i < this.state.length; i += 1) {
      if ((i & controlMask) !== 0 && (i & targetMask) === 0) {
        const j = i | targetMask;
        [this.state[i], this.state[j]] = [this.state[j], this.state[i]];
      }
    }
  }

  measurementProbabilities(q) {
    assertQubit(this.n, q);
    let p0 = 0;
    let p1 = 0;
    for (let i = 0; i < this.state.length; i += 1) {
      if (bitOf(i, this.n, q) === 0) p0 += abs2(this.state[i]);
      else p1 += abs2(this.state[i]);
    }
    return { p0, p1 };
  }

  measure(q, rng = Math.random) {
    const { p0, p1 } = this.measurementProbabilities(q);
    let result = rng() < p0 ? 0 : 1;
    let selectedProbability = result === 0 ? p0 : p1;

    if (selectedProbability < EPS) {
      result = 1 - result;
      selectedProbability = result === 0 ? p0 : p1;
    }

    const norm = selectedProbability > EPS ? 1 / Math.sqrt(selectedProbability) : 0;
    for (let i = 0; i < this.state.length; i += 1) {
      this.state[i] = bitOf(i, this.n, q) === result ? scale(this.state[i], norm) : complex(0, 0);
    }

    return { qubit: q, result, p0, p1 };
  }

  basisProbabilities() {
    return this.state.map((amp, index) => ({
      index,
      label: basisLabel(index, this.n),
      amplitude: amp,
      probability: abs2(amp),
    }));
  }

  reducedBloch(q) {
    assertQubit(this.n, q);
    const mask = bitMask(this.n, q);
    let p0 = 0;
    let p1 = 0;
    let coherence = complex(0, 0);

    for (let i = 0; i < this.state.length; i += 1) {
      if ((i & mask) !== 0) continue;
      const j = i | mask;
      const a0 = this.state[i];
      const a1 = this.state[j];
      p0 += abs2(a0);
      p1 += abs2(a1);
      coherence = add(coherence, conjMul(a0, a1));
    }

    const x = 2 * coherence.re;
    const y = 2 * coherence.im;
    const z = p0 - p1;
    const length = Math.min(1, Math.sqrt(x * x + y * y + z * z));
    return { x, y, z, length, p0, p1 };
  }

  pauliExpectation(operators) {
    let total = complex(0, 0);
    for (let source = 0; source < this.state.length; source += 1) {
      let transformed = source;
      let phase = complex(1, 0);
      for (const { q, axis } of operators) {
        assertQubit(this.n, q);
        const action = pauliAction(transformed, this.n, q, axis);
        transformed = action.index;
        phase = mul(phase, action.phase);
      }
      total = add(total, conjMul(this.state[transformed], mul(phase, this.state[source])));
    }
    return Math.abs(total.re) < EPS ? 0 : total.re;
  }

  pairCorrelation(qA, qB) {
    assertQubit(this.n, qA);
    assertQubit(this.n, qB);
    if (qA === qB) return 0;

    const a = this.reducedBloch(qA);
    const b = this.reducedBloch(qB);
    const localA = { x: a.x, y: a.y, z: a.z };
    const localB = { x: b.x, y: b.y, z: b.z };
    let strength = 0;

    for (const axisA of ["x", "y", "z"]) {
      for (const axisB of ["x", "y", "z"]) {
        const joint = this.pauliExpectation([
          { q: qA, axis: axisA },
          { q: qB, axis: axisB },
        ]);
        strength = Math.max(strength, Math.abs(joint - localA[axisA] * localB[axisB]));
      }
    }
    return Math.min(1, strength);
  }

  hasReducedMixedQubits(threshold = 0.985) {
    if (this.n < 2) return false;
    return Array.from({ length: this.n }, (_, q) => this.reducedBloch(q)).some(
      (v) => v.length < threshold,
    );
  }

  specialEntangledState() {
    if (this.n === 2) {
      const bellPairs = [
        { firstIndex: 0, secondIndex: 3, family: "phi", plus: "Φ⁺", minus: "Φ⁻", latexBase: "\\Phi" },
        { firstIndex: 1, secondIndex: 2, family: "psi", plus: "Ψ⁺", minus: "Ψ⁻", latexBase: "\\Psi" },
      ];

      for (const pair of bellPairs) {
        if (!hasOnlyEqualPairSupport(this.state, pair.firstIndex, pair.secondIndex)) continue;
        const sign = relativePhaseSign(this.state[pair.firstIndex], this.state[pair.secondIndex]);
        if (!sign) continue;
        const symbol = sign === "+" ? pair.plus : pair.minus;
        const signLatex = sign === "+" ? "+" : "-";
        return {
          kind: "bell",
          key: `bell-${pair.family}-${sign}`,
          symbol,
          display: `${symbol} Bell state`,
          latexSymbol: `${pair.latexBase}^{${signLatex}}`,
        };
      }
    }

    if (this.n >= 3 && hasOnlyEqualPairSupport(this.state, 0, this.state.length - 1)) {
      const sign = relativePhaseSign(this.state[0], this.state[this.state.length - 1]);
      if (sign) {
        const signLatex = sign === "+" ? "+" : "-";
        return {
          kind: "ghz",
          key: `ghz-${this.n}-${sign}`,
          symbol: `GHZ${sign === "+" ? "⁺" : "⁻"}`,
          display: `GHZ${sign === "+" ? "⁺" : "⁻"} state`,
          latexSymbol: `\\mathrm{GHZ}^{${signLatex}}`,
        };
      }
    }

    return null;
  }

  formula() {
    const terms = [];
    for (let i = 0; i < this.state.length; i += 1) {
      const amp = this.state[i];
      if (isComplexNearZero(amp)) continue;
      const label = `|${basisLabel(i, this.n)}⟩`;
      const formatted = formatComplex(amp);
      if (formatted === "1") terms.push(label);
      else if (formatted === "−1") terms.push(`−${label}`);
      else terms.push(`${formatted}${label}`);
    }
    return terms.length === 0 ? "0" : terms.join(" + ").replace(/ \+ −/g, " − ");
  }

  latexFormula() {
    const terms = [];
    for (let i = 0; i < this.state.length; i += 1) {
      const amp = this.state[i];
      if (isComplexNearZero(amp)) continue;
      const ket = `\\lvert ${basisLabel(i, this.n)}\\rangle`;
      const formatted = formatComplexLatex(amp);
      if (formatted === "1") terms.push(ket);
      else if (formatted === "-1") terms.push(`-${ket}`);
      else terms.push(`${formatted}${ket}`);
    }
    return terms.length === 0 ? "0" : terms.join(" + ").replace(/ \+ -/g, " - ");
  }
}
