import { BlochScene } from "./bloch-scene.js?v=protocol-wide-4";
import { QuantumState } from "./quantum-state.js";
import { renderLatex } from "./math-render.js";

const els = {
  canvas: document.querySelector("#teleport-canvas"),
  status: document.querySelector("#teleport-status"),
  stateFormula: document.querySelector("#teleport-state-formula"),
  note: document.querySelector("#teleport-note"),
  input: document.querySelector("#teleport-input"),
  reset: document.querySelector("#teleport-reset"),
  bell: document.querySelector("#teleport-bell"),
  cnot: document.querySelector("#teleport-cnot"),
  h: document.querySelector("#teleport-h"),
  measure: document.querySelector("#teleport-measure"),
  send: document.querySelector("#teleport-send"),
  correct: document.querySelector("#teleport-correct"),
  classical: document.querySelector("#teleport-classical"),
  corrections: document.querySelector("#teleport-corrections"),
  probabilities: document.querySelector("#teleport-probabilities"),
  qubits: document.querySelector("#teleport-qubits"),
};

const quantum = new QuantumState(3);
const sceneView = new BlochScene(els.canvas, {
  fov: 34,
  initialCamera: { x: 0, y: 1.25, z: 4.9 },
  spacingForCount: (n) => (n <= 2 ? 2.55 : 2.15),
  cameraForCount: (n) => (n > 2 ? { x: 0, y: 1.25, z: 4.9 } : { x: 0, y: 1.15, z: 4.2 }),
});

const CORRECTIONS = [
  { bits: "00", op: "identity", meaning: "Bob already has the original state." },
  { bits: "01", op: "X(y)", meaning: "Alice's x bit tells Bob to bit-flip y." },
  { bits: "10", op: "Z(y)", meaning: "Alice's z bit tells Bob to phase-flip y." },
  { bits: "11", op: "X(y), then Z(y)", meaning: "Lecture order; reversing differs by global phase." },
];

const QUBIT_LABELS = [
  { name: "q0 = z", role: "Alice input / measured" },
  { name: "q1 = x", role: "Alice Bell half / measured" },
  { name: "q2 = y", role: "Bob output" },
];

let stage = "input";
let classicalBits = null;

function setNote(text) {
  els.note.textContent = text;
}

function prepareInput() {
  quantum.reset(3);
  classicalBits = null;
  stage = "input";

  if (els.input.value === "1") quantum.applyX(0);
  if (els.input.value === "plus") quantum.applyH(0);
  if (els.input.value === "minus") {
    quantum.applyX(0);
    quantum.applyH(0);
  }

  if (els.input.value === "plus" || els.input.value === "minus") sceneView.pulseQubit(0, 1200);
  setNote("Alice prepares z using a sample preset state. The teleportation protocol is general, but no copying happens: this input is consumed by Alice's later measurement.");
  renderAll();
}

function prepareBellPair() {
  if (stage !== "input") return;
  quantum.applyH(2);
  sceneView.pulseQubit(2, 1200);
  quantum.applyCNOT(2, 1);
  stage = "bell";
  setNote("Shared entanglement created between Alice's x and Bob's y: (|00⟩ + |11⟩)/√2 on x,y.");
  renderAll();
}

function aliceCnot() {
  if (stage !== "bell") return;
  quantum.applyCNOT(0, 1);
  stage = "alice-cnot";
  setNote("Alice applies CNOT(z→x), coupling her selected input state to her half of the Bell pair.");
  renderAll();
}

function aliceHadamard() {
  if (stage !== "alice-cnot") return;
  quantum.applyH(0);
  sceneView.pulseQubit(0, 1200);
  stage = "alice-h";
  setNote("Alice applies H(z). The information is now arranged so two classical measurement bits select Bob's correction.");
  renderAll();
}

function measureAliceBits() {
  if (stage !== "alice-h") return;
  const z = quantum.measure(0);
  const x = quantum.measure(1);
  classicalBits = { z: z.result, x: x.result };
  stage = "measured";
  setNote("Alice measures z and x. This destroys the original qubit state. Bob's local outcome is not controllable or useful until the two classical bits arrive.");
  renderAll();
}

function sendClassicalBits() {
  if (stage !== "measured") return;
  stage = "sent";
  setNote("Alice sends the two ordinary classical bits to Bob. Entanglement alone cannot send a controllable message or finish the protocol.");
  renderAll();
}

function bobCorrects() {
  if (stage !== "sent" || !classicalBits) return;
  if (classicalBits.x === 1) quantum.applyX(2);
  if (classicalBits.z === 1) quantum.applyZ(2);
  sceneView.pulseQubit(2, 1200);
  stage = "corrected";
  setNote("Bob applies X if Alice's x bit was 1, then Z if Alice's z bit was 1. Bob's y now matches Alice's original z.");
  renderAll();
}

function renderState() {
  renderLatex(els.stateFormula, quantum.latexFormula(), quantum.formula());
}

function renderProbabilities() {
  els.probabilities.replaceChildren();
  for (const item of quantum.basisProbabilities()) {
    const row = document.createElement("div");
    row.className = "prob-row";
    row.innerHTML = `
      <code>|${item.label}⟩</code>
      <span class="bar-track"><span class="bar-fill" style="width:${(item.probability * 100).toFixed(4)}%"></span></span>
      <span>${(item.probability * 100).toFixed(1)}%</span>
    `;
    els.probabilities.append(row);
  }
}

function renderCorrections() {
  const activeBits = classicalBits ? `${classicalBits.z}${classicalBits.x}` : "";
  els.corrections.replaceChildren();
  for (const row of CORRECTIONS) {
    const tr = document.createElement("tr");
    tr.className = row.bits === activeBits ? "active-row" : "";
    tr.innerHTML = `<td><code>${row.bits}</code></td><td>${row.op}</td><td>${row.meaning}</td>`;
    els.corrections.append(tr);
  }
}

function renderClassicalBits() {
  if (!classicalBits) {
    els.classical.textContent = "Not measured yet";
    return;
  }
  els.classical.innerHTML = `Alice measured <strong>z=${classicalBits.z}</strong>, <strong>x=${classicalBits.x}</strong> → bits <code>${classicalBits.z}${classicalBits.x}</code>`;
}

function renderQubits() {
  els.qubits.replaceChildren();
  for (let q = 0; q < quantum.n; q += 1) {
    const vector = quantum.reducedBloch(q);
    const card = document.createElement("article");
    card.className = "qubit-card";
    const pure = vector.length >= 0.985;
    const bobMatch = stage === "corrected" && q === 2 ? " · teleported output" : "";
    card.innerHTML = `
      <header>
        <strong>${QUBIT_LABELS[q].name}</strong>
        <span class="badge ${pure ? "good" : "warn"}">${pure ? "pure" : "reduced/mixed"}</span>
      </header>
      <p>${QUBIT_LABELS[q].role}${bobMatch}</p>
      <div class="metric-grid">
        <span><strong>${vector.length.toFixed(3)}</strong>arrow length</span>
        <span><strong>${(vector.p0 * 100).toFixed(1)}%</strong>P(0)</span>
        <span><strong>(${vector.x.toFixed(2)}, ${vector.y.toFixed(2)}, ${vector.z.toFixed(2)})</strong>Bloch</span>
        <span><strong>${(vector.p1 * 100).toFixed(1)}%</strong>P(1)</span>
      </div>
    `;
    els.qubits.append(card);
  }
}

function updateButtons() {
  els.bell.disabled = stage !== "input";
  els.cnot.disabled = stage !== "bell";
  els.h.disabled = stage !== "alice-cnot";
  els.measure.disabled = stage !== "alice-h";
  els.send.disabled = stage !== "measured";
  els.correct.disabled = stage !== "sent";
}

function updateStatus() {
  const labels = {
    input: "Input prepared",
    bell: "Bell pair shared",
    "alice-cnot": "Alice CNOT complete",
    "alice-h": "Ready to measure Alice bits",
    measured: "Alice measured z,x",
    sent: "Classical bits sent",
    corrected: "Teleportation complete",
  };
  els.status.textContent = labels[stage];
  els.status.className = `status-pill ${stage === "corrected" ? "badge good" : ""}`;
}

function renderAll() {
  renderState();
  renderProbabilities();
  renderCorrections();
  renderClassicalBits();
  renderQubits();
  updateButtons();
  updateStatus();
}

function bindUi() {
  els.input.addEventListener("change", prepareInput);
  els.reset.addEventListener("click", prepareInput);
  els.bell.addEventListener("click", prepareBellPair);
  els.cnot.addEventListener("click", aliceCnot);
  els.h.addEventListener("click", aliceHadamard);
  els.measure.addEventListener("click", measureAliceBits);
  els.send.addEventListener("click", sendClassicalBits);
  els.correct.addEventListener("click", bobCorrects);
}

function animate() {
  sceneView.frame(quantum);
  requestAnimationFrame(animate);
}

bindUi();
prepareInput();
window.addEventListener("load", renderState);
animate();
