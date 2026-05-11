const els = {
  length: document.querySelector("#bb84-length"),
  eve: document.querySelector("#eve-toggle"),
  run: document.querySelector("#run-bb84"),
  summary: document.querySelector("#bb84-summary"),
  table: document.querySelector("#bb84-table"),
};

const BASIS_LABEL = {
  standard: "standard (s)",
  diagonal: "diagonal (d)",
};

function randomBit() {
  return Math.random() < 0.5 ? 0 : 1;
}

function randomBasis() {
  return Math.random() < 0.5 ? "standard" : "diagonal";
}

function qubitLabel(bit, basis) {
  if (basis === "standard") return bit === 0 ? "|0⟩" : "|1⟩";
  return bit === 0 ? "|+⟩" : "|−⟩";
}

function measure(preparedBit, preparedBasis, measurementBasis) {
  if (preparedBasis === measurementBasis) {
    return { bit: preparedBit, collapsedBasis: measurementBasis };
  }
  return { bit: randomBit(), collapsedBasis: measurementBasis };
}

function runProtocol() {
  const length = Number(els.length.value);
  const useEve = els.eve.checked;
  const rows = [];

  for (let i = 0; i < length; i += 1) {
    const aliceBit = randomBit();
    const aliceBasis = randomBasis();
    const bobBasis = randomBasis();
    let transmittedBit = aliceBit;
    let transmittedBasis = aliceBasis;
    let eveBasis = null;
    let eveBit = null;

    if (useEve) {
      eveBasis = randomBasis();
      const eveMeasurement = measure(aliceBit, aliceBasis, eveBasis);
      eveBit = eveMeasurement.bit;
      transmittedBit = eveMeasurement.bit;
      transmittedBasis = eveMeasurement.collapsedBasis;
    }

    const bobMeasurement = measure(transmittedBit, transmittedBasis, bobBasis);
    const matchedBasis = aliceBasis === bobBasis;
    const sifted = matchedBasis;
    const error = sifted && bobMeasurement.bit !== aliceBit;

    rows.push({
      i,
      aliceBit,
      aliceBasis,
      bobBasis,
      bobBit: bobMeasurement.bit,
      qubit: qubitLabel(aliceBit, aliceBasis),
      eveBasis,
      eveBit,
      sifted,
      error,
    });
  }

  render(rows, useEve);
}

function render(rows, useEve) {
  const sifted = rows.filter((row) => row.sifted);
  const errors = sifted.filter((row) => row.error);
  const testCount = Math.max(1, Math.floor(sifted.length / 4));
  const testBits = sifted.slice(0, testCount);
  const finalKey = sifted.slice(testCount).map((row) => row.aliceBit).join("") || "∅";
  const bobKey = sifted.slice(testCount).map((row) => row.bobBit).join("") || "∅";
  const detectedInSample = testBits.some((row) => row.error);

  els.summary.replaceChildren();
  const cards = [
    ["Sifted positions", `${sifted.length}/${rows.length}`, "Alice and Bob publicly keep only matching bases."],
    ["Observed errors", `${errors.length}/${Math.max(1, sifted.length)}`, useEve ? "Eve can disturb matching-basis bits." : "No eavesdropper: errors should be zero in this ideal demo."],
    ["Test sample", detectedInSample ? "attack/noise detected" : "sample passed", "A real protocol sacrifices public test bits before using the key."],
    ["Final key", finalKey, `Bob's remaining bits: ${bobKey}`],
  ];

  for (const [title, value, text] of cards) {
    const card = document.createElement("article");
    card.className = "summary-card";
    card.innerHTML = `<header><strong>${title}</strong><span class="badge ${title === "Observed errors" && errors.length ? "warn" : "good"}">${value}</span></header><p>${text}</p>`;
    els.summary.append(card);
  }

  els.table.replaceChildren();
  for (const row of rows) {
    const tr = document.createElement("tr");
    const eveText = row.eveBasis ? `${row.eveBit} in ${row.eveBasis[0]}` : "—";
    tr.innerHTML = `
      <td>${row.i}</td>
      <td>${row.aliceBit}</td>
      <td>${BASIS_LABEL[row.aliceBasis]}</td>
      <td><code>${row.qubit}</code></td>
      <td>${eveText}</td>
      <td>${BASIS_LABEL[row.bobBasis]}</td>
      <td class="${row.error ? "error" : row.sifted ? "match" : ""}">${row.bobBit}</td>
      <td class="${row.error ? "error" : row.sifted ? "match" : ""}">${row.sifted ? (row.error ? "keep, mismatch" : "keep") : "discard"}</td>
    `;
    els.table.append(tr);
  }
}

els.run.addEventListener("click", runProtocol);
els.length.addEventListener("change", runProtocol);
els.eve.addEventListener("change", runProtocol);

runProtocol();
