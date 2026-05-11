const els = {
  canvas: document.querySelector("#grover-canvas"),
  qubits: document.querySelector("#grover-qubits"),
  marked: document.querySelector("#marked-state"),
  oracle: document.querySelector("#oracle-step"),
  diffusion: document.querySelector("#diffusion-step"),
  iteration: document.querySelector("#iteration-step"),
  measure: document.querySelector("#measure-grover"),
  reset: document.querySelector("#reset-grover"),
  status: document.querySelector("#grover-status"),
  iterationCount: document.querySelector("#iteration-count"),
  explanation: document.querySelector("#grover-explanation"),
};

const ctx = els.canvas.getContext("2d");
let n = Number(els.qubits.value);
let marked = 0;
let amplitudes = [];
let phase = "ready";
let fullIterations = 0;

function label(index) {
  return index.toString(2).padStart(n, "0");
}

function populateMarkedStates() {
  els.marked.replaceChildren();
  for (let i = 0; i < 2 ** n; i += 1) {
    const option = document.createElement("option");
    option.value = String(i);
    option.textContent = `|${label(i)}⟩`;
    els.marked.append(option);
  }
  marked = Math.min(marked, 2 ** n - 1);
  els.marked.value = String(marked);
}

function reset() {
  const N = 2 ** n;
  amplitudes = Array.from({ length: N }, () => 1 / Math.sqrt(N));
  phase = "ready";
  fullIterations = 0;
  render();
}

function applyOracle() {
  amplitudes[marked] *= -1;
  phase = "oracle";
  render();
}

function applyDiffusion() {
  const average = amplitudes.reduce((sum, amp) => sum + amp, 0) / amplitudes.length;
  amplitudes = amplitudes.map((amp) => 2 * average - amp);
  if (phase === "oracle") fullIterations += 1;
  phase = "diffusion";
  render();
}

function applyIteration() {
  applyOracle();
  applyDiffusion();
}

function measure() {
  const r = Math.random();
  let cumulative = 0;
  let result = amplitudes.length - 1;
  for (let i = 0; i < amplitudes.length; i += 1) {
    cumulative += amplitudes[i] * amplitudes[i];
    if (r <= cumulative) {
      result = i;
      break;
    }
  }
  amplitudes = amplitudes.map((_, i) => (i === result ? 1 : 0));
  phase = "measured";
  els.status.textContent = `Measured |${label(result)}⟩`;
  render();
}

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = els.canvas.getBoundingClientRect();
  const width = Math.max(1, Math.floor(rect.width));
  const height = Math.max(1, Math.floor(rect.height));
  if (els.canvas.width !== Math.floor(width * dpr) || els.canvas.height !== Math.floor(height * dpr)) {
    els.canvas.width = Math.floor(width * dpr);
    els.canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  return { width, height };
}

function draw() {
  const { width, height } = resizeCanvas();
  ctx.clearRect(0, 0, width, height);

  const pad = 46;
  const axisY = height * 0.52;
  const maxAbs = Math.max(0.25, ...amplitudes.map((amp) => Math.abs(amp)));
  const scale = (height * 0.36) / maxAbs;
  const slot = (width - pad * 2) / amplitudes.length;
  const barWidth = Math.max(16, slot * 0.58);

  ctx.strokeStyle = "rgba(220,232,255,0.28)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad * 0.7, axisY);
  ctx.lineTo(width - pad * 0.4, axisY);
  ctx.stroke();

  ctx.fillStyle = "rgba(220,232,255,0.72)";
  ctx.font = "13px system-ui, sans-serif";
  ctx.fillText("amplitude", 18, 28);
  ctx.fillText("probability = amplitude²", 18, height - 16);

  amplitudes.forEach((amp, index) => {
    const x = pad + index * slot + slot / 2;
    const barHeight = amp * scale;
    const top = amp >= 0 ? axisY - barHeight : axisY;
    const h = Math.abs(barHeight);
    const isMarked = index === marked;

    const gradient = ctx.createLinearGradient(0, top, 0, top + h);
    gradient.addColorStop(0, isMarked ? "#ffd166" : "#7cc7ff");
    gradient.addColorStop(1, isMarked ? "#ff7a90" : "#b88cff");
    ctx.fillStyle = gradient;
    ctx.fillRect(x - barWidth / 2, top, barWidth, Math.max(2, h));

    ctx.fillStyle = "rgba(236,243,255,0.9)";
    ctx.textAlign = "center";
    ctx.fillText(`|${label(index)}⟩`, x, axisY + 24);
    ctx.fillStyle = isMarked ? "#ffd166" : "rgba(168,183,216,0.9)";
    ctx.fillText(`${(amp * amp * 100).toFixed(0)}%`, x, height - 38);

    if (amp < 0) {
      ctx.fillStyle = "#ff7a90";
      ctx.fillText("−", x, axisY - 8);
    }
  });
  ctx.textAlign = "start";
}

function renderText() {
  const N = 2 ** n;
  const raw = (Math.PI * Math.sqrt(N)) / 4;
  const rounded = Math.round(raw);
  const markedProbability = amplitudes[marked] * amplitudes[marked];
  els.iterationCount.textContent = `${fullIterations} full iteration${fullIterations === 1 ? "" : "s"}`;

  if (phase !== "measured") {
    els.status.textContent = `P(marked |${label(marked)}⟩) = ${(markedProbability * 100).toFixed(1)}%`;
  }

  const special = N === 4 ? " For N=4, the lecture notes point out this tiny case is special: one iteration already reaches the marked state exactly." : "";
  els.explanation.textContent =
    `Grover repeats U then G. U negates only |w⟩; G = 2|s⟩⟨s| − I reflects amplitudes about their average. ` +
    `The lecture rule of thumb is r ≈ π√N/4 = ${raw.toFixed(2)}, nearest integer ${rounded}.` +
    special;
}

function render() {
  draw();
  renderText();
}

els.qubits.addEventListener("change", () => {
  n = Number(els.qubits.value);
  populateMarkedStates();
  reset();
});
els.marked.addEventListener("change", () => {
  marked = Number(els.marked.value);
  reset();
});
els.oracle.addEventListener("click", applyOracle);
els.diffusion.addEventListener("click", applyDiffusion);
els.iteration.addEventListener("click", applyIteration);
els.measure.addEventListener("click", measure);
els.reset.addEventListener("click", reset);
window.addEventListener("resize", render);

populateMarkedStates();
reset();
