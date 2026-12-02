// Короткие всплывающие подсказки.
export function makeToast(root) {
  return (text, ms = 2200) => {
    const el = document.createElement('div'); el.className = 'toast'; el.textContent = text;
    root.append(el);
    while (root.children.length > 3) root.firstChild.remove();
    setTimeout(() => el.classList.add('out'), ms);
    setTimeout(() => el.remove(), ms + 400);
  };
}
