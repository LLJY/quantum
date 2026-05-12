const lastLatexByElement = new WeakMap();

export function renderLatex(element, latex, fallbackText = latex) {
  element.setAttribute("aria-label", fallbackText);

  if (!globalThis.MathJax?.typesetPromise) {
    element.textContent = fallbackText;
    lastLatexByElement.delete(element);
    return;
  }

  if (lastLatexByElement.get(element) === latex) return;
  lastLatexByElement.set(element, latex);

  globalThis.MathJax.typesetClear?.([element]);
  element.innerHTML = `\\(${latex}\\)`;
  globalThis.MathJax.typesetPromise([element]).catch(() => {
    element.textContent = fallbackText;
    lastLatexByElement.delete(element);
  });
}
