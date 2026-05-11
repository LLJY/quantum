import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { QuantumState } from "./quantum-state.js";

const COLORS = [0x7cc7ff, 0xb88cff, 0x67f0c5, 0xffd166];
const MIXED_COLOR = 0xc9d4ef;
const ENTANGLE_COLOR = 0xff79c6;

const els = {
  canvas: document.querySelector("#bloch-canvas"),
  qubitCount: document.querySelector("#qubit-count"),
  reset: document.querySelector("#reset"),
  gateTarget: document.querySelector("#gate-target"),
  cnotControl: document.querySelector("#cnot-control"),
  cnotTarget: document.querySelector("#cnot-target"),
  applyCnot: document.querySelector("#apply-cnot"),
  measureTarget: document.querySelector("#measure-target"),
  measure: document.querySelector("#measure"),
  bellDemo: document.querySelector("#bell-demo"),
  ghzDemo: document.querySelector("#ghz-demo"),
  stateFormula: document.querySelector("#state-formula"),
  probabilities: document.querySelector("#probabilities"),
  qubitCards: document.querySelector("#qubit-cards"),
  log: document.querySelector("#event-log"),
  note: document.querySelector("#bloch-note"),
  entanglementStatus: document.querySelector("#entanglement-status"),
};

const quantum = new QuantumState(Number(els.qubitCount.value));
const scene = new THREE.Scene();
const renderer = new THREE.WebGLRenderer({ canvas: els.canvas, antialias: true, alpha: true });
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
const controls = new OrbitControls(camera, renderer.domElement);

let qubitObjects = [];
let connectors = [];
let connectorKey = "";
let specialStateLabel = null;
let specialStateKey = "";
let spinUntil = new Map();
let demoRunning = false;
let lastStateLatex = "";

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
camera.position.set(0, 4.4, 9.6);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.target.set(0, 0, 0);

scene.add(new THREE.HemisphereLight(0xbfdcff, 0x0b1024, 1.9));
const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
keyLight.position.set(4, 7, 5);
scene.add(keyLight);
const fillLight = new THREE.PointLight(0xb88cff, 35, 22);
fillLight.position.set(-5, 2, 4);
scene.add(fillLight);

function log(message) {
  const item = document.createElement("li");
  item.innerHTML = message;
  els.log.prepend(item);
  while (els.log.children.length > 9) els.log.lastElementChild.remove();
}

function setNote(html) {
  els.note.innerHTML = html;
}

function qubitOption(q) {
  const option = document.createElement("option");
  option.value = String(q);
  option.textContent = `q${q}`;
  return option;
}

function populateQubitSelects() {
  const selects = [els.gateTarget, els.cnotControl, els.cnotTarget, els.measureTarget];
  for (const select of selects) select.replaceChildren();

  for (let q = 0; q < quantum.n; q += 1) {
    for (const select of selects) select.append(qubitOption(q));
  }
  els.cnotTarget.value = quantum.n > 1 ? "1" : "0";
}

function disposeObject(object) {
  object.traverse?.((child) => {
    child.geometry?.dispose?.();
    const disposeMaterial = (material) => {
      material.map?.dispose?.();
      material.dispose?.();
    };
    if (Array.isArray(child.material)) child.material.forEach(disposeMaterial);
    else if (child.material) disposeMaterial(child.material);
  });
}

function makeAxis(points, color, opacity = 0.35) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  return new THREE.Line(geometry, material);
}

function makeLabelSprite(
  text,
  { color = "#ecf3ff", accent = "rgba(124,199,255,0.45)", fontSize = 56, scale = 0.0036 } = {},
) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const padX = 20;
  const padY = 12;
  ctx.font = `800 ${fontSize}px Inter, system-ui, sans-serif`;
  const metrics = ctx.measureText(text);
  canvas.width = Math.ceil(metrics.width + padX * 2);
  canvas.height = fontSize + padY * 2;

  ctx.font = `800 ${fontSize}px Inter, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(5, 9, 24, 0.78)";
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.roundRect(2, 2, canvas.width - 4, canvas.height - 4, 18);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false }),
  );
  sprite.scale.set(canvas.width * scale, canvas.height * scale, 1);
  sprite.renderOrder = 20;
  return sprite;
}

function addLabel(group, text, position, options) {
  const label = makeLabelSprite(text, options);
  label.position.copy(position);
  group.add(label);
  return label;
}

function makeQubitGroup(q, x) {
  const group = new THREE.Group();
  group.position.set(x, 0, 0);

  const color = COLORS[q % COLORS.length];
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 24),
    new THREE.MeshPhongMaterial({ color, transparent: true, opacity: 0.14, shininess: 90 }),
  );
  group.add(sphere);

  const wire = new THREE.Mesh(
    new THREE.SphereGeometry(1.004, 32, 16),
    new THREE.MeshBasicMaterial({ color: 0xd9e8ff, wireframe: true, transparent: true, opacity: 0.16 }),
  );
  group.add(wire);

  const equator = new THREE.Mesh(
    new THREE.TorusGeometry(1.01, 0.007, 8, 96),
    new THREE.MeshBasicMaterial({ color: 0x91aaff, transparent: true, opacity: 0.36 }),
  );
  equator.rotation.x = Math.PI / 2;
  group.add(equator);

  const meridian = new THREE.Mesh(
    new THREE.TorusGeometry(1.012, 0.005, 8, 96),
    new THREE.MeshBasicMaterial({ color: 0x91aaff, transparent: true, opacity: 0.18 }),
  );
  group.add(meridian);

  group.add(makeAxis([new THREE.Vector3(0, -1.18, 0), new THREE.Vector3(0, 1.18, 0)], 0xdce8ff, 0.34));
  group.add(makeAxis([new THREE.Vector3(-1.16, 0, 0), new THREE.Vector3(1.16, 0, 0)], 0x7cc7ff, 0.24));
  group.add(makeAxis([new THREE.Vector3(0, 0, -1.16), new THREE.Vector3(0, 0, 1.16)], 0xb88cff, 0.24));

  addLabel(group, "|0⟩", new THREE.Vector3(0, 1.36, 0), {
    color: "#80f2a5",
    accent: "rgba(128,242,165,0.58)",
  });
  addLabel(group, "|1⟩", new THREE.Vector3(0, -1.36, 0), {
    color: "#ffb4c1",
    accent: "rgba(255,122,144,0.52)",
  });
  addLabel(group, "|+⟩", new THREE.Vector3(1.34, 0, 0), {
    color: "#7cc7ff",
    accent: "rgba(124,199,255,0.58)",
  });
  addLabel(group, "|−⟩", new THREE.Vector3(-1.34, 0, 0), {
    color: "#7cc7ff",
    accent: "rgba(124,199,255,0.42)",
  });

  const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 0), 0.92, color, 0.22, 0.12);
  group.add(arrow);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(1.17, 0.025, 10, 120),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.0 }),
  );
  halo.rotation.x = Math.PI / 2;
  group.add(halo);

  const mixedCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 24, 16),
    new THREE.MeshBasicMaterial({ color: MIXED_COLOR, transparent: true, opacity: 0.0 }),
  );
  group.add(mixedCore);

  scene.add(group);
  return { q, group, arrow, halo, mixedCore, sphere, wire };
}

function rebuildSceneObjects() {
  for (const object of qubitObjects) {
    scene.remove(object.group);
    disposeObject(object.group);
  }
  qubitObjects = [];
  clearConnectors();
  clearSpecialStateLabel();

  const spacing = quantum.n <= 2 ? 3.4 : 2.75;
  for (let q = 0; q < quantum.n; q += 1) {
    const x = (q - (quantum.n - 1) / 2) * spacing;
    qubitObjects.push(makeQubitGroup(q, x));
  }
  camera.position.set(0, quantum.n > 2 ? 5.2 : 4.4, quantum.n > 2 ? 10.8 : 9.3);
  controls.target.set(0, 0, 0);
  controls.update();
}

function blochToThree({ x, y, z }) {
  return new THREE.Vector3(x, z, y);
}

function setArrowColor(arrow, color) {
  arrow.setColor(new THREE.Color(color));
}

function clearConnectors() {
  for (const connector of connectors) {
    scene.remove(connector);
    disposeObject(connector);
  }
  connectors = [];
}

function clearSpecialStateLabel() {
  if (!specialStateLabel) return;
  scene.remove(specialStateLabel);
  disposeObject(specialStateLabel);
  specialStateLabel = null;
}

function updateSpecialStateLabel() {
  const special = quantum.specialEntangledState();
  const nextKey = special?.key ?? "";
  if (nextKey === specialStateKey) return special;

  specialStateKey = nextKey;
  clearSpecialStateLabel();

  if (!special) return null;

  specialStateLabel = makeLabelSprite(special.display, {
    color: special.kind === "bell" ? "#ffd166" : "#67f0c5",
    accent: special.kind === "bell" ? "rgba(255,209,102,0.72)" : "rgba(103,240,197,0.72)",
    fontSize: 88,
    scale: 0.0062,
  });
  specialStateLabel.position.set(0, 2.12, 0);
  scene.add(specialStateLabel);
  return special;
}

function updateConnectors(links) {
  const nextKey = links.map(([a, b]) => `${a}-${b}`).join(",");
  if (nextKey === connectorKey) return;
  connectorKey = nextKey;
  clearConnectors();

  for (const [a, b] of links) {
    addEntanglementConnector(a, b);
  }
}

function addEntanglementConnector(a, b) {
  const start = qubitObjects[a].group.position.clone();
  const end = qubitObjects[b].group.position.clone();
  const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
  const line = new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({ color: ENTANGLE_COLOR, transparent: true, opacity: 0.78 }),
  );
  scene.add(line);
  connectors.push(line);

  const midpoint = start.clone().add(end).multiplyScalar(0.5);
  const blob = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 32, 18),
    new THREE.MeshBasicMaterial({ color: ENTANGLE_COLOR, transparent: true, opacity: 0.16 }),
  );
  blob.position.copy(midpoint);
  scene.add(blob);
  connectors.push(blob);
}

function updateThreeObjects() {
  const reduced = Array.from({ length: quantum.n }, (_, q) => quantum.reducedBloch(q));
  const now = performance.now();

  reduced.forEach((vector, q) => {
    const object = qubitObjects[q];
    const length = vector.length;
    const threeVector = blochToThree(vector);
    const direction = length > 0.035 ? threeVector.normalize() : new THREE.Vector3(0, 1, 0);
    object.arrow.setDirection(direction);
    object.arrow.setLength(Math.max(0.12, 0.92 * length), 0.22, 0.12);
    setArrowColor(object.arrow, length < 0.985 ? MIXED_COLOR : COLORS[q % COLORS.length]);

    const isSuperposition = vector.p0 > 0.04 && vector.p1 > 0.04 && length > 0.985;
    const isSpinning = (spinUntil.get(q) ?? 0) > now;
    object.halo.material.opacity = isSuperposition || isSpinning ? 0.52 : length < 0.985 ? 0.18 : 0.0;
    object.halo.rotation.y += isSpinning ? 0.32 : 0.015;
    object.halo.rotation.z += isSpinning ? 0.18 : 0.006;

    object.mixedCore.material.opacity = length < 0.985 ? 0.72 - 0.42 * length : 0.0;
    object.sphere.material.opacity = length < 0.985 ? 0.22 : 0.14;
  });

  const links = [];
  for (let a = 0; a < quantum.n; a += 1) {
    for (let b = a + 1; b < quantum.n; b += 1) {
      if (reduced[a].length < 0.985 && reduced[b].length < 0.985 && quantum.pairCorrelation(a, b) > 0.08) {
        links.push([a, b]);
      }
    }
  }
  updateConnectors(links);

  const special = updateSpecialStateLabel();

  const entangled = quantum.hasReducedMixedQubits();
  els.entanglementStatus.textContent = special?.display ?? (entangled ? "Entangled/reduced state" : "Product or pure local state");
  els.entanglementStatus.className = `status-pill ${entangled ? "badge warn" : "badge good"}`;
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

function renderQubitCards() {
  els.qubitCards.replaceChildren();
  for (let q = 0; q < quantum.n; q += 1) {
    const vector = quantum.reducedBloch(q);
    const card = document.createElement("article");
    card.className = "qubit-card";
    const pure = vector.length >= 0.985;
    card.innerHTML = `
      <header>
        <strong>q${q}</strong>
        <span class="badge ${pure ? "good" : "warn"}">${pure ? "pure Bloch vector" : "reduced/mixed"}</span>
      </header>
      <div class="metric-grid">
        <span><strong>${vector.length.toFixed(3)}</strong>arrow length</span>
        <span><strong>${(vector.p0 * 100).toFixed(1)}%</strong>P(measure 0)</span>
        <span><strong>(${vector.x.toFixed(2)}, ${vector.y.toFixed(2)}, ${vector.z.toFixed(2)})</strong>Bloch (x,y,z)</span>
        <span><strong>${(vector.p1 * 100).toFixed(1)}%</strong>P(measure 1)</span>
      </div>
    `;
    els.qubitCards.append(card);
  }
}

function renderStateFormula() {
  const plainFormula = quantum.formula();
  const latexFormula = quantum.latexFormula();
  els.stateFormula.setAttribute("aria-label", plainFormula);

  if (!globalThis.MathJax?.typesetPromise) {
    els.stateFormula.textContent = plainFormula;
    lastStateLatex = "";
    return;
  }

  if (lastStateLatex === latexFormula) return;
  lastStateLatex = latexFormula;
  globalThis.MathJax.typesetClear?.([els.stateFormula]);
  els.stateFormula.innerHTML = `\\(${latexFormula}\\)`;
  globalThis.MathJax.typesetPromise([els.stateFormula]).catch(() => {
    els.stateFormula.textContent = plainFormula;
    lastStateLatex = "";
  });
}

function renderDom() {
  renderStateFormula();
  renderProbabilities();
  renderQubitCards();
}

function renderAll() {
  updateThreeObjects();
  renderDom();
}

function applySingleGate(gate) {
  const q = Number(els.gateTarget.value);
  if (gate === "X") {
    quantum.applyX(q);
    log(`<strong>X(q${q})</strong>: bit flip, |0⟩ ↔ |1⟩.`);
    setNote("X is the Pauli bit flip. On the Bloch sphere it is a 180° rotation about the x-axis.");
  } else if (gate === "Z") {
    quantum.applyZ(q);
    log(`<strong>Z(q${q})</strong>: phase flip, |1⟩ gets a minus sign.`);
    setNote("Z can look unchanged on |0⟩ or |1⟩ because global/basis phase is not directly visible; on |+⟩ it maps to |−⟩.");
  } else if (gate === "H") {
    quantum.applyH(q);
    spinUntil.set(q, performance.now() + 1500);
    log(`<strong>H(q${q})</strong>: basis state ↔ diagonal-basis superposition.`);
    setNote("The spinning halo is a visual metaphor for superposition/phase. The state is not random until measurement collapses it.");
  }
  renderAll();
}

function applyCnot() {
  const control = Number(els.cnotControl.value);
  const target = Number(els.cnotTarget.value);
  if (control === target) {
    log("<strong>CNOT skipped</strong>: choose different control and target qubits.");
    return;
  }
  quantum.applyCNOT(control, target);
  log(`<strong>CNOT(q${control}→q${target})</strong>: flips target only when control is 1.`);
  if (quantum.hasReducedMixedQubits()) {
    setNote("Entanglement detected: single-qubit Bloch arrows shrink because each qubit alone is now a reduced mixed state. Pink links mark pairwise Pauli correlations, not faster-than-light control.");
  } else {
    setNote("CNOT is reversible. It only creates entanglement when the control/target amplitudes cannot still be factored into independent qubits.");
  }
  renderAll();
}

function measureSelected() {
  const q = Number(els.measureTarget.value);
  const outcome = quantum.measure(q);
  log(
    `<strong>Measured q${q} = ${outcome.result}</strong> ` +
      `(before collapse: P(0)=${(outcome.p0 * 100).toFixed(1)}%, P(1)=${(outcome.p1 * 100).toFixed(1)}%).`,
  );
  setNote("Measurement keeps only the parts of the superposition consistent with the result, then renormalizes. In a Bell state, measuring one qubit collapses the partner into the correlated value.");
  renderAll();
}

function reset(qubits = Number(els.qubitCount.value)) {
  quantum.reset(qubits);
  populateQubitSelects();
  rebuildSceneObjects();
  els.log.replaceChildren();
  log(`<strong>Reset</strong>: state is |${"0".repeat(quantum.n)}⟩.`);
  setNote("Start at a stable computational-basis state: every Bloch arrow points up for |0⟩.");
  renderAll();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runBellDemo() {
  if (demoRunning) return;
  demoRunning = true;
  if (quantum.n < 2) els.qubitCount.value = "2";
  reset(Math.max(2, Number(els.qubitCount.value)));
  await sleep(350);
  quantum.applyH(0);
  spinUntil.set(0, performance.now() + 1400);
  const zeros = "0".repeat(quantum.n);
  const afterH = `1${"0".repeat(quantum.n - 1)}`;
  const afterCnot = `11${"0".repeat(Math.max(0, quantum.n - 2))}`;
  log(`<strong>Bell demo step 1</strong>: H(q0) gives (|${zeros}⟩ + |${afterH}⟩)/√2.`);
  setNote("q0 is now in the diagonal basis. Measuring q0 would give 0 or 1 with equal probability.");
  renderAll();
  await sleep(950);
  quantum.applyCNOT(0, 1);
  log(`<strong>Bell demo step 2</strong>: CNOT(q0→q1) gives (|${zeros}⟩ + |${afterCnot}⟩)/√2.`);
  setNote("q0 and q1 are now Bell-correlated. Their individual Bloch arrows shrink into the center, while the pair has strong shared correlations.");
  renderAll();
  demoRunning = false;
}

async function runGhzDemo() {
  if (demoRunning) return;
  demoRunning = true;
  const count = Math.max(2, Number(els.qubitCount.value));
  els.qubitCount.value = String(count);
  reset(count);
  await sleep(300);
  quantum.applyH(0);
  spinUntil.set(0, performance.now() + 1400);
  log(`<strong>GHZ demo</strong>: H(q0) starts a ${count}-qubit cat-like superposition.`);
  renderAll();
  await sleep(850);
  for (let q = 1; q < quantum.n; q += 1) {
    quantum.applyCNOT(q - 1, q);
    log(`<strong>GHZ link</strong>: CNOT(q${q - 1}→q${q}).`);
    setNote(`GHZ chain: after the links, the state is (|${"0".repeat(quantum.n)}⟩ + |${"1".repeat(quantum.n)}⟩)/√2.`);
    renderAll();
    await sleep(650);
  }
  demoRunning = false;
}

function bindUi() {
  els.qubitCount.addEventListener("change", () => reset(Number(els.qubitCount.value)));
  els.reset.addEventListener("click", () => reset(Number(els.qubitCount.value)));
  document.querySelectorAll("[data-gate]").forEach((button) => {
    button.addEventListener("click", () => applySingleGate(button.dataset.gate));
  });
  els.applyCnot.addEventListener("click", applyCnot);
  els.measure.addEventListener("click", measureSelected);
  els.bellDemo.addEventListener("click", runBellDemo);
  els.ghzDemo.addEventListener("click", runGhzDemo);
}

function resizeRenderer() {
  const rect = els.canvas.getBoundingClientRect();
  const width = Math.max(1, Math.floor(rect.width));
  const height = Math.max(1, Math.floor(rect.height));
  if (els.canvas.width !== Math.floor(width * renderer.getPixelRatio()) || els.canvas.height !== Math.floor(height * renderer.getPixelRatio())) {
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
}

function animate() {
  resizeRenderer();
  updateThreeObjects();
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

bindUi();
reset();
window.addEventListener("load", renderStateFormula);
animate();
