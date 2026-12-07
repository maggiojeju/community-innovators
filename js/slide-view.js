// 슬라이드 한 장을 1920×1080 iframe으로 그리고 상자 크기에 맞춰 축소합니다.
// step: 지금까지 보여줄 조각(fragment) 수. null이면 모두 보여 줍니다.
const BASE = new URL("../", import.meta.url).href;

export function slideDoc(css, body) {
  return `<!doctype html><html><head><meta charset="utf-8"><base href="${BASE}" target="_blank">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=Noto+Sans+KR:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>${css}
html,body{margin:0;padding:0;overflow:hidden;background:#D0E3DF}
section{position:relative;width:1920px;height:1080px;box-sizing:border-box;overflow:hidden}
section *{box-sizing:border-box}
section>*{position:relative}
h1,h2,h3,h4,p{margin:0}
.fragment{transition:none}
</style></head><body>${body}</body></html>`;
}

export class SlideView {
  constructor(host) {
    this.host = host;
    host.classList.add("slide-host");
    this.frame = document.createElement("iframe");
    this.frame.className = "slide-frame";
    this.frame.setAttribute("title", "슬라이드");
    this.frame.setAttribute("sandbox", "allow-same-origin allow-popups allow-popups-to-escape-sandbox");
    host.appendChild(this.frame);
    this.frame.addEventListener("load", () => this.applyStep());
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(host);
    this.key = null; this.step = null;
  }
  show(css, slide, step = null) {
    this.step = step;
    const key = slide ? slide.id : "";
    if (key !== this.key) {
      this.key = key;
      this.frame.srcdoc = slideDoc(css, slide ? slide.body : "<section></section>");
    } else this.applyStep();
    this.fit();
  }
  applyStep() {
    const d = this.frame.contentDocument; if (!d) return;
    d.querySelectorAll(".fragment").forEach((f) => {
      const i = Number(f.getAttribute("data-fragment-index") || 0);
      f.classList.toggle("visible", this.step == null || i <= this.step);
    });
  }
  fit() {
    const w = this.host.clientWidth, h = this.host.clientHeight || w * 9 / 16;
    const s = Math.min(w / 1920, h / 1080);
    this.frame.style.transform = `scale(${s})`;
    this.frame.style.left = `${(w - 1920 * s) / 2}px`;
    this.frame.style.top = `${(h - 1080 * s) / 2}px`;
  }
}
