import { BlochScene } from "./bloch-scene.js?v=protocol-wide-4";
import { QuantumState } from "./quantum-state.js";
import { renderLatex } from "./math-render.js";

const els = {
  canvas: document.querySelector("#superdense-canvas"),
  status: document.querySelector("#superdense-status"),
  stateFormula: document.querySelector("#superdense-state-formula"),
  note: document.querySelector("#superdense-note"),
  message: document.querySelector("#superdense-message"),
  reset: document.querySelector("#superdense-reset"),
  bell: document.querySelector("#superdense-bell"),
  encode: document.querySelector("#superdense-encode"),
  send: document.querySelector("#superdense-send"),
  cnot: document.querySelector("#superdense-cnot"),
  h: document.querySelector("#superdense-h"),
  measure: document.querySelector("#superdense-measure"),
  encoding: document.querySelector("#superdense-encoding"),
  eve: document.querySelector("#superdense-eve"),
  probabilities: document.querySelector("#superdense-probabilities"),
  result: document.querySelector("#superdense-result"),
};

const ENCODINGS = [
  { bits: "00", op: "identity", bell: "Φ⁺" },
  { bits: "01", op: "X(x)", bell: "Ψ⁺" },
  { bits: "10", op: "Z(x)", bell: "Φ⁻" },
  { bits: "11", op: "X(x), then Z(x)", bell: "Ψ⁻" },
];

const quantum = new QuantumState(2);
const sceneView = new BlochScene(els.canvas, {
  fov: 34,
  initialCamera: { x: 0, y: 1.15, z: 4.2 },
  spacingForCount: (n) => (n <= 2 ? 2.55 : 2.15),
  cameraForCount: (n) => (n > 2 ? { x: 0, y: 1.25, z: 4.9 } : { x: 0, y: 1.15, z: 4.2 }),
});
let stage = "initial";
let decodedBits = null;

function setNote(text) {
  els.note.textContent = text;
}

function resetProtocol() {
  quantum.reset(2);
  stage = "initial";
  decodedBits = null;
  setNote("Alice and Bob must first create or receive a shared Bell pair. Without that entanglement, superdense coding does not work.");
  renderAll();
}

function prepareBellPair() {
  if (stage !== "initial") return;
  quantum.applyH(0);
  sceneView.pulseQubit(0, 1200);
  quantum.applyCNOT(0, 1);
  stage = "bell";
  setNote("Alice has x and Bob has y in Φ⁺ = (|00⟩ + |11⟩)/√2.");
  renderAll();
}

function aliceEncode() {
  if (stage !== "bell") return;
  const bits = els.message.value;
  if (bits[1] === "1") quantum.applyX(0);
  if (bits[0] === "1") quantum.applyZ(0);
  sceneView.pulseQubit(0, 1200);
  stage = "encoded";
  setNote("Alice encoded her two classical bits using only operations on x. The shared pair is now one of the four Bell states; for 11 we use lecture order X then Z, with global phase ignored.");
  renderAll();
}

function sendQubit() {
  if (stage !== "encoded") return;
  stage = "sent";
  setNote("Alice sends the physical qubit x to Bob. Bob now has both x and y, so he can decode.");
  renderAll();
}

function bobCnot() {
  if (stage !== "sent") return;
  quantum.applyCNOT(0, 1);
  stage = "bob-cnot";
  setNote("Bob applies CNOT(x→y), the first half of the lecture decoding circuit.");
  renderAll();
}

function bobHadamard() {
  if (stage !== "bob-cnot") return;
  quantum.applyH(0);
  sceneView.pulseQubit(0, 1200);
  stage = "decoded";
  setNote("Bob applies H(x). The two qubits are now in the computational basis state matching Alice's message.");
  renderAll();
}

function measureDecodedBits() {
  if (stage !== "decoded") return;
  const x = quantum.measure(0);
  const y = quantum.measure(1);
  decodedBits = `${x.result}${y.result}`;
  stage = "measured";
  setNote("Bob measures x,y and recovers Alice's two classical bits. Alice sent one qubit, but only because entanglement was pre-shared.");
  renderAll();
}

function renderState() {
  renderLatex(els.stateFormula, quantum.latexFormula(), quantum.formula());
}

function renderEncodingTable() {
  els.encoding.replaceChildren();
  for (const row of ENCODINGS) {
    const tr = document.createElement("tr");
    tr.className = row.bits === els.message.value ? "active-row" : "";
    tr.innerHTML = `<td><code>${row.bits}</code></td><td>${row.op}</td><td>${row.bell}</td>`;
    els.encoding.append(tr);
  }
}

function renderEveView() {
  const x = quantum.reducedBloch(0);
  const usefulWarning = stage === "encoded" || stage === "sent";
  const context = usefulWarning
    ? "During transmission, Eve has only x. One half of the encoded Bell pair does not reveal Alice's two-bit message without Bob's y."
    : "The security-relevant interception window is after Alice encodes and before Bob receives x; outside that window this panel just shows q0's current reduced state.";
  els.eve.innerHTML = `
    <header>
      <strong>Intercepting x only</strong>
      <span class="badge ${usefulWarning ? "warn" : "good"}">Bloch length ${x.length.toFixed(3)}</span>
    </header>
    <p>
      Eve sees P(0)=${(x.p0 * 100).toFixed(1)}%, P(1)=${(x.p1 * 100).toFixed(1)}%.
      ${context}
    </p>
  `;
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

function renderResult() {
  if (!decodedBits) {
    els.result.textContent = "Not measured yet";
    return;
  }
  const ok = decodedBits === els.message.value;
  els.result.innerHTML = `Bob measured <strong>${decodedBits}</strong> ${ok ? "(matches Alice)" : "(unexpected mismatch)"}`;
}

function updateButtons() {
  els.message.disabled = stage !== "initial" && stage !== "bell";
  els.bell.disabled = stage !== "initial";
  els.encode.disabled = stage !== "bell";
  els.send.disabled = stage !== "encoded";
  els.cnot.disabled = stage !== "sent";
  els.h.disabled = stage !== "bob-cnot";
  els.measure.disabled = stage !== "decoded";
}

function updateStatus() {
  const special = quantum.specialEntangledState?.();
  const labels = {
    initial: "Ready",
    bell: "Shared Φ⁺ Bell pair",
    encoded: special ? `${special.symbol} encoded` : "Encoded",
    sent: "x sent to Bob",
    "bob-cnot": "Bob CNOT complete",
    decoded: "Ready to measure",
    measured: `Decoded ${decodedBits}`,
  };
  els.status.textContent = labels[stage];
  els.status.className = `status-pill ${stage === "measured" ? "badge good" : ""}`;
}

function renderAll() {
  renderState();
  renderEncodingTable();
  renderEveView();
  renderProbabilities();
  renderResult();
  updateButtons();
  updateStatus();
}

function bindUi() {
  els.message.addEventListener("change", renderAll);
  els.reset.addEventListener("click", resetProtocol);
  els.bell.addEventListener("click", prepareBellPair);
  els.encode.addEventListener("click", aliceEncode);
  els.send.addEventListener("click", sendQubit);
  els.cnot.addEventListener("click", bobCnot);
  els.h.addEventListener("click", bobHadamard);
  els.measure.addEventListener("click", measureDecodedBits);
}

function animate() {
  sceneView.frame(quantum);
  requestAnimationFrame(animate);
}

bindUi();
resetProtocol();
window.addEventListener("load", renderState);
animate();
