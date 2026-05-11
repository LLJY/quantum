const EPS = 1e-10;

export function complex(re = 0, im = 0) {
  return { re, im };
}

export function clone(a) {
  return complex(a.re, a.im);
}

export function add(a, b) {
  return complex(a.re + b.re, a.im + b.im);
}

export function sub(a, b) {
  return complex(a.re - b.re, a.im - b.im);
}

export function scale(a, k) {
  return complex(a.re * k, a.im * k);
}

export function mul(a, b) {
  return complex(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
}

export function conj(a) {
  return complex(a.re, -a.im);
}

export function conjMul(a, b) {
  return mul(conj(a), b);
}

export function abs2(a) {
  return a.re * a.re + a.im * a.im;
}

export function isNearZero(value, eps = EPS) {
  return Math.abs(value) < eps;
}

export function isComplexNearZero(a, eps = EPS) {
  return abs2(a) < eps * eps;
}

function trimNumber(value) {
  if (isNearZero(value)) return "0";
  return value.toFixed(3).replace(/\.?0+$/, "");
}

function formatReal(value) {
  const sign = value < 0 ? "−" : "";
  const x = Math.abs(value);
  const known = [
    [1, "1"],
    [1 / Math.sqrt(2), "1/√2"],
    [0.5, "1/2"],
    [1 / (2 * Math.sqrt(2)), "1/(2√2)"],
    [0.25, "1/4"],
  ];

  for (const [target, label] of known) {
    if (Math.abs(x - target) < 1e-6) return `${sign}${label}`;
  }
  return `${sign}${trimNumber(x)}`;
}

function formatRealLatex(value) {
  const sign = value < 0 ? "-" : "";
  const x = Math.abs(value);
  const known = [
    [1, "1"],
    [1 / Math.sqrt(2), "\\frac{1}{\\sqrt{2}}"],
    [0.5, "\\frac{1}{2}"],
    [1 / (2 * Math.sqrt(2)), "\\frac{1}{2\\sqrt{2}}"],
    [0.25, "\\frac{1}{4}"],
  ];

  for (const [target, label] of known) {
    if (Math.abs(x - target) < 1e-6) return `${sign}${label}`;
  }
  return `${sign}${trimNumber(x)}`;
}

export function formatComplex(a) {
  const reZero = isNearZero(a.re);
  const imZero = isNearZero(a.im);
  if (reZero && imZero) return "0";
  if (imZero) return formatReal(a.re);
  if (reZero) {
    if (Math.abs(Math.abs(a.im) - 1) < 1e-6) return `${a.im < 0 ? "−" : ""}i`;
    return `${formatReal(a.im)}i`;
  }
  const imSign = a.im < 0 ? " − " : " + ";
  const imAbs = Math.abs(a.im);
  const imLabel = Math.abs(imAbs - 1) < 1e-6 ? "i" : `${formatReal(imAbs)}i`;
  return `${formatReal(a.re)}${imSign}${imLabel}`;
}

export function formatComplexLatex(a) {
  const reZero = isNearZero(a.re);
  const imZero = isNearZero(a.im);
  if (reZero && imZero) return "0";
  if (imZero) return formatRealLatex(a.re);
  if (reZero) {
    if (Math.abs(Math.abs(a.im) - 1) < 1e-6) return `${a.im < 0 ? "-" : ""}i`;
    return `${formatRealLatex(a.im)}i`;
  }
  const imSign = a.im < 0 ? " - " : " + ";
  const imAbs = Math.abs(a.im);
  const imLabel = Math.abs(imAbs - 1) < 1e-6 ? "i" : `${formatRealLatex(imAbs)}i`;
  return `${formatRealLatex(a.re)}${imSign}${imLabel}`;
}
