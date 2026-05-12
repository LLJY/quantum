import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const COLORS = [0x7cc7ff, 0xb88cff, 0x67f0c5, 0xffd166];
const MIXED_COLOR = 0xc9d4ef;
const ENTANGLE_COLOR = 0xff79c6;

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
  if (typeof ctx.roundRect === "function") ctx.roundRect(2, 2, canvas.width - 4, canvas.height - 4, 18);
  else ctx.rect(2, 2, canvas.width - 4, canvas.height - 4);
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

function blochToThree({ x, y, z }) {
  return new THREE.Vector3(x, z, y);
}

function setArrowColor(arrow, color) {
  arrow.setColor(new THREE.Color(color));
}

export class BlochScene {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.spacingForCount = options.spacingForCount ?? ((n) => (n <= 2 ? 3.4 : 2.75));
    this.cameraForCount = options.cameraForCount ?? ((n) => (n > 2 ? { x: 0, y: 5.2, z: 10.8 } : { x: 0, y: 4.4, z: 9.3 }));
    this.initialCamera = options.initialCamera ?? { x: 0, y: 4.4, z: 9.6 };
    this.scene = new THREE.Scene();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.camera = new THREE.PerspectiveCamera(options.fov ?? 42, 1, 0.1, 120);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.qubitObjects = [];
    this.connectors = [];
    this.connectorKey = "";
    this.specialStateLabel = null;
    this.specialStateKey = "";
    this.spinUntil = new Map();
    this.qubitCount = 0;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.camera.position.set(this.initialCamera.x, this.initialCamera.y, this.initialCamera.z);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.target.set(0, 0, 0);

    this.scene.add(new THREE.HemisphereLight(0xbfdcff, 0x0b1024, 1.9));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
    keyLight.position.set(4, 7, 5);
    this.scene.add(keyLight);
    const fillLight = new THREE.PointLight(0xb88cff, 35, 22);
    fillLight.position.set(-5, 2, 4);
    this.scene.add(fillLight);
  }

  setQubitCount(n) {
    if (this.qubitCount === n) return;
    for (const object of this.qubitObjects) {
      this.scene.remove(object.group);
      disposeObject(object.group);
    }
    this.qubitObjects = [];
    this.clearConnectors();
    this.clearSpecialStateLabel();
    this.qubitCount = n;

    const spacing = this.spacingForCount(n);
    for (let q = 0; q < n; q += 1) {
      const x = (q - (n - 1) / 2) * spacing;
      this.qubitObjects.push(this.makeQubitGroup(q, x));
    }
    const camera = this.cameraForCount(n);
    this.camera.position.set(camera.x, camera.y, camera.z);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  pulseQubit(q, duration = 1500) {
    this.spinUntil.set(q, performance.now() + duration);
  }

  makeQubitGroup(q, x) {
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

    this.scene.add(group);
    return { q, group, arrow, halo, mixedCore, sphere, wire };
  }

  clearConnectors() {
    for (const connector of this.connectors) {
      this.scene.remove(connector);
      disposeObject(connector);
    }
    this.connectors = [];
    this.connectorKey = "";
  }

  clearSpecialStateLabel() {
    if (!this.specialStateLabel) return;
    this.scene.remove(this.specialStateLabel);
    disposeObject(this.specialStateLabel);
    this.specialStateLabel = null;
    this.specialStateKey = "";
  }

  addEntanglementConnector(a, b) {
    const start = this.qubitObjects[a].group.position.clone();
    const end = this.qubitObjects[b].group.position.clone();
    const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
    const line = new THREE.Line(
      geometry,
      new THREE.LineBasicMaterial({ color: ENTANGLE_COLOR, transparent: true, opacity: 0.78 }),
    );
    this.scene.add(line);
    this.connectors.push(line);

    const midpoint = start.clone().add(end).multiplyScalar(0.5);
    const blob = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 32, 18),
      new THREE.MeshBasicMaterial({ color: ENTANGLE_COLOR, transparent: true, opacity: 0.16 }),
    );
    blob.position.copy(midpoint);
    this.scene.add(blob);
    this.connectors.push(blob);
  }

  updateConnectors(links) {
    const nextKey = links.map(([a, b]) => `${a}-${b}`).join(",");
    if (nextKey === this.connectorKey) return;
    for (const connector of this.connectors) {
      this.scene.remove(connector);
      disposeObject(connector);
    }
    this.connectors = [];
    this.connectorKey = nextKey;
    for (const [a, b] of links) this.addEntanglementConnector(a, b);
  }

  updateSpecialStateLabel(quantum) {
    const special = quantum.specialEntangledState?.() ?? null;
    const nextKey = special?.key ?? "";
    if (nextKey === this.specialStateKey) return special;

    if (this.specialStateLabel) {
      this.scene.remove(this.specialStateLabel);
      disposeObject(this.specialStateLabel);
      this.specialStateLabel = null;
    }
    this.specialStateKey = nextKey;
    if (!special) return null;

    this.specialStateLabel = makeLabelSprite(special.display, {
      color: special.kind === "bell" ? "#ffd166" : "#67f0c5",
      accent: special.kind === "bell" ? "rgba(255,209,102,0.72)" : "rgba(103,240,197,0.72)",
      fontSize: 88,
      scale: 0.0062,
    });
    this.specialStateLabel.position.set(0, 2.12, 0);
    this.scene.add(this.specialStateLabel);
    return special;
  }

  update(quantum) {
    this.setQubitCount(quantum.n);
    const reduced = Array.from({ length: quantum.n }, (_, q) => quantum.reducedBloch(q));
    const now = performance.now();

    reduced.forEach((vector, q) => {
      const object = this.qubitObjects[q];
      const length = vector.length;
      const threeVector = blochToThree(vector);
      const direction = length > 0.035 ? threeVector.normalize() : new THREE.Vector3(0, 1, 0);
      object.arrow.setDirection(direction);
      object.arrow.setLength(Math.max(0.12, 0.92 * length), 0.22, 0.12);
      setArrowColor(object.arrow, length < 0.985 ? MIXED_COLOR : COLORS[q % COLORS.length]);

      const isSuperposition = vector.p0 > 0.04 && vector.p1 > 0.04 && length > 0.985;
      const isSpinning = (this.spinUntil.get(q) ?? 0) > now;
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
    this.updateConnectors(links);

    const special = this.updateSpecialStateLabel(quantum);
    const entangled = quantum.hasReducedMixedQubits?.() ?? false;
    return { entangled, special, links };
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    if (this.canvas.width !== Math.floor(width * this.renderer.getPixelRatio()) || this.canvas.height !== Math.floor(height * this.renderer.getPixelRatio())) {
      this.renderer.setSize(width, height, false);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }
  }

  frame(quantum) {
    this.resize();
    const status = this.update(quantum);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    return status;
  }
}
