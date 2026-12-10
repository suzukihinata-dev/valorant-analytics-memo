/** ホバーの吹き出しをすぐ出す(ブラウザ標準の title は表示まで約1秒かかるため)。title 属性と SVG の <title> を拾う。 */
const attached = new WeakSet<Element>();
let tipEl: HTMLElement | null = null;

function tip(): HTMLElement {
  if (tipEl === null || !tipEl.isConnected) {
    tipEl = document.createElement("div");
    tipEl.className = "mm-tooltip";
    tipEl.style.display = "none";
    document.body.append(tipEl);
  }
  return tipEl;
}
export function hideTooltip(): void {
  if (tipEl !== null) tipEl.style.display = "none";
}
/** 要素(とその親)の吹き出しの文章。title 属性・SVG の <title> は、標準の遅い表示を避けるため data-tip に移す。 */
function textOf(start: Element, root: Element): string | null {
  for (let n: Element | null = start; n !== null; n = n.parentElement) {
    const data = n.getAttribute("data-tip");
    if (data !== null && data !== "") return data;
    const title = n.getAttribute("title");
    if (title !== null && title !== "") {
      n.setAttribute("data-tip", title);
      n.removeAttribute("title");
      return title;
    }
    const svgTitle = Array.from(n.children).find((c) => c.localName === "title");
    if (svgTitle !== undefined) {
      const t = svgTitle.textContent ?? "";
      n.setAttribute("data-tip", t);
      svgTitle.remove();
      if (t !== "") return t;
    }
    if (n === root) break;
  }
  return null;
}
function place(e: MouseEvent): void {
  const t = tip();
  const w = t.offsetWidth;
  let left = e.clientX + 12;
  if (w > 0 && left + w > window.innerWidth) left = Math.max(0, e.clientX - w - 12);
  t.style.left = `${left}px`;
  t.style.top = `${e.clientY + 12}px`;
}
/** root の中の要素にカーソルを載せると、すぐ吹き出しを出す。同じ root に何度呼んでも1回だけ付く。 */
export function attachFastTooltip(root: HTMLElement): void {
  if (attached.has(root)) return;
  attached.add(root);
  root.addEventListener("mouseover", (e) => {
    const text = textOf(e.target as Element, root);
    if (text === null) { hideTooltip(); return; }
    const t = tip();
    t.textContent = text;
    t.style.display = "block";
    place(e as MouseEvent);
  });
  root.addEventListener("mousemove", (e) => { if (tipEl !== null && tipEl.style.display !== "none") place(e as MouseEvent); });
  root.addEventListener("mouseout", () => hideTooltip());
}
