// 작은 DOM 도우미. 학생이 쓴 글은 항상 textContent로만 넣습니다.
export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "style") e.style.cssText = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "html") e.innerHTML = v; // 우리가 만든 문자열에만 사용
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) {
    if (c == null || c === false) continue;
    e.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
  }
  return e;
}
export const $ = (s, r = document) => r.querySelector(s);

export function toast(msg, ms = 2200) {
  let t = document.getElementById("toast");
  if (!t) { t = el("div", { id: "toast" }); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("on");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), ms);
}

export function safeUrl(u) {
  try { const x = new URL(String(u).trim()); return x.protocol === "https:" || x.protocol === "http:" ? x.href : null; } catch { return null; }
}
// 학생이 낸 사진은 우리가 만든 data:image 주소만 화면에 씁니다.
export const safeImg = (s) => (typeof s === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(s) ? s : null);

export async function resizeImage(file, max = 1000, q = 0.7) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    let m = max, out = "";
    for (let tries = 0; tries < 5; tries++) {
      const s = Math.min(1, m / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      out = c.toDataURL("image/jpeg", q);
      if (out.length < 240000) break;
      m = Math.round(m * 0.8);
    }
    return out;
  } finally { URL.revokeObjectURL(url); }
}

export async function copyText(t, msg = "복사했어요") {
  try { await navigator.clipboard.writeText(t); toast(msg); }
  catch { const a = el("textarea", {}, t); document.body.appendChild(a); a.select(); document.execCommand("copy"); a.remove(); toast(msg); }
}

// 이름 가리기: 김지원 → 김*원 (명단 엑셀과 같은 방식)
export function maskName(name) {
  const n = String(name || "").normalize("NFC").replace(/\s/g, "");
  if (n.includes("*")) return n;
  if (n.length <= 1) return n;
  if (n.length === 2) return n[0] + "*";
  return n[0] + "*" + n[n.length - 1];
}
// 가린 이름으로 만든 키. 서버에는 이름 대신 이 키만 문서 ID로 씁니다.
export async function nameKey(masked) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`ci-name-v1:${masked}`));
  return "N" + [...new Uint8Array(buf)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function lightbox(src) {
  const ok = safeImg(src); if (!ok) return;
  const b = el("div", { class: "lightbox", onclick: () => b.remove() }, el("img", { src: ok, alt: "크게 보기" }));
  document.body.appendChild(b);
}

export const TEAM_COLORS = ["#4A7C5B", "#3B6E9E", "#B0465A", "#8A6A12", "#6B4FA0", "#2A8C8C", "#C0612B", "#5C6B2E", "#9C3D7A", "#3F5A78", "#7A5230", "#2E7D5B"];
export const teamColor = (t) => TEAM_COLORS[(Number(t) - 1 + TEAM_COLORS.length) % TEAM_COLORS.length] || "#7A6A60";
