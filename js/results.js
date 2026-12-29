// 보드·강사 화면·학생 화면에서 함께 쓰는 결과 그리기
import { actOf } from "./deck.js";
import { el, safeUrl, safeImg, lightbox, teamColor } from "./ui.js";

const NOTE_BG = ["#FDE2E6", "#FFF3C4", "#DCEEFA"];
export const nameOf = (roster, no) => ((roster || []).find((r) => String(r.no) === String(no)) || {}).name || `${no}번`;

function groupByTeam(entries, teamMap, nTeams, onlyTeam) {
  const g = new Map();
  for (let t = 1; t <= nTeams; t++) g.set(t, []);
  for (const e of entries) {
    const t = Number(teamMap[e.no]) || 0;
    if (onlyTeam && t !== onlyTeam) continue;
    if (!g.has(t)) g.set(t, []);
    g.get(t).push(e);
  }
  if (onlyTeam) return [[onlyTeam, g.get(onlyTeam) || []]];
  return [...g.entries()].filter(([t, l]) => t !== 0 || l.length).sort((a, b) => (a[0] || 99) - (b[0] || 99));
}

function cardFor(a, d, who) {
  const fields = a.fields || [];
  const color = fields[0] && fields[0].id === "color" ? d.color : null;
  const c = el("div", { class: "rcard", style: color != null ? `background:${NOTE_BG[color] || "#fff"}` : "" });
  for (const f of fields) {
    const v = d[f.id];
    if (v == null || v === "") continue;
    if (f.k === "radio") { const vs = Array.isArray(v) ? v : [v]; if (vs.length) c.append(el("p", { class: "rtag" }, vs.map((i) => f.opts[i] || "").filter(Boolean).join(" · "))); }
    else if (f.k === "imgs") {
      const imgs = (Array.isArray(v) ? v : []).map(safeImg).filter(Boolean);
      if (imgs.length) c.append(el("div", { class: "rimgs" }, imgs.map((s) => el("img", { src: s, alt: f.label, onclick: () => lightbox(s) }))));
    } else if (f.k === "url") { const u = safeUrl(v); if (u) c.append(el("a", { class: "btn small", href: u, target: "_blank", rel: "noopener" }, f.btn || "열기 ↗")); }
    else c.append(el("p", { class: f.k === "area" ? "rtext" : "rline" }, fields.length > 1 && f.k !== "area" && f.id !== "place" ? `${f.label.replace(/\s*\(.*\)/, "").replace(/\?$/, "")}: ${v}` : v));
  }
  c.append(el("p", { class: "rwho" }, who));
  return c;
}

export function drawResults(host, w, id, docs, o = {}) {
  host.replaceChildren();
  if (!o.showTest) docs = docs.filter((d) => String(d.no) !== "99"); // 테스트 자리 제출은 강사 화면에서만
  const a = actOf(w, id) || (id === "mc-file" || id === "video" ? { type: "file" } : null); if (!a) return; // mc-file은 슬라이드가 아닌 고정 칸
  const roster = o.roster || [], nReal = roster.filter((r) => !r.test).length, teamMap = o.teamMap || {}, nTeams = o.nTeams || 0;
  if (a.type === "quiz") return drawQuiz(host, a, docs, o);
  if (a.type === "survey") {
    const n = docs.filter((d) => d.data && d.data.done).length;
    host.append(el("div", { class: "bignum" }, el("b", {}, `${n}`), el("span", {}, ` / ${nReal || "?"}명 완료`)));
    return;
  }
  if (a.type === "file") {
    const got = {}; docs.forEach((d) => (got[d.no] = d.data || {}));
    const g = el("div", { class: "pgrid" });
    roster.forEach((r) => { const f = got[r.no]; g.append(el("div", { class: "pcell" + (f ? " ok" : "") }, el("b", {}, r.name), el("span", {}, f ? `${f.name} · ${f.size >= 1048576 ? (f.size / 1048576).toFixed(1) + "MB" : Math.max(1, Math.round(f.size / 1024)) + "KB"}` : "아직"), el("i", {}, f ? "✓" : ""))); });
    host.append(el("p", { class: "muted" }, `${docs.filter((d) => d.no !== "99").length} / ${nReal}명 올림`), g);
    if (o.onDownload) host.append(el("p", { class: "flabel" }, "내려받기"), el("div", { class: "row wrap" }, docs.map((d) => el("button", { class: "btn small", onclick: () => o.onDownload(d) }, `⬇ ${nameOf(roster, d.no)}`))));
    if (o.onPlay && id === "video") host.append(el("p", { class: "flabel" }, "영상 틀기"), el("div", { class: "row wrap" }, docs.map((d) => el("button", { class: "btn small", onclick: () => o.onPlay(d) }, `▶ ${nameOf(roster, d.no)}`))));
    return;
  }
  if (a.type !== "form" && a.type !== "aitrain") return;
  const entries = [];
  for (const d of docs) {
    const data = d.data || {};
    if (a.multi) (data.items || []).forEach((it) => entries.push({ no: d.no, d: it }));
    else entries.push({ no: d.no, d: data });
  }
  if (!entries.length) { host.append(el("p", { class: "muted" }, "아직 제출이 없어요.")); return; }
  const groups = groupByTeam(entries, teamMap, nTeams, o.onlyTeam);
  const wrap = el("div", { class: "rgroups" + (o.compact ? " compact" : "") });
  for (const [t, list] of groups) {
    const col = el("div", { class: "rgroup" + (o.myTeam && o.myTeam === t ? " mine" : "") },
      el("h3", { style: `background:${t ? teamColor(t) : "#7A6A60"}` }, t ? `${t}모둠` : "모둠 미정", el("span", {}, ` ${list.length}`)));
    list.forEach((e) => {
      const c = cardFor(a, e.d, nameOf(roster, e.no)); col.append(c);
      if (o.onSetTeam) { // 강사 화면: 이 학생의 모둠 바꾸기 (그 학생의 모든 제출이 함께 옮겨 가요)
        const cur = teamMap[e.no] || 0;
        c.append(el("select", { class: "sel small", title: "이 학생의 모둠", onchange: (ev) => o.onSetTeam(e.no, Number(ev.target.value)) },
          el("option", { value: "0", selected: !cur }, "모둠 미정"), ...Array.from({ length: nTeams }, (_, i) => el("option", { value: String(i + 1), selected: cur === i + 1 }, `${i + 1}모둠`))));
      }
    });
    wrap.append(col);
  }
  host.append(wrap);
}

function drawQuiz(host, a, docs, o) {
  const wrap = el("div", { class: "rquiz" });
  a.items.forEach((it, qi) => {
    const counts = it.opts.map(() => 0);
    docs.forEach((d) => { const v = ((d.data || {}).a || {})[qi]; if (v != null && counts[v] != null) counts[v]++; });
    const max = Math.max(1, ...counts);
    const box = el("div", { class: "rq" }, el("p", { class: "q" }, it.q));
    it.opts.forEach((op, oi) => box.append(el("div", { class: "bar" + (o.revealed && it.answer === oi ? " right" : "") },
      el("span", { class: "bl" }, op), el("span", { class: "bt" }, el("i", { style: `width:${(counts[oi] / max) * 100}%` })), el("b", {}, String(counts[oi])))));
    wrap.append(box);
  });
  host.append(el("p", { class: "muted" }, `${docs.length}명 응답`), wrap);
}

export function drawParticipation(host, w, id, docs, roster, teamMap) {
  host.replaceChildren();
  const got = new Set(docs.map((d) => String(d.no)));
  const a = actOf(w, id);
  const real = roster.filter((r) => !r.test), nGot = real.filter((r) => got.has(String(r.no))).length;
  host.append(el("h2", { class: "ptitle" }, a ? `${a.title} · 제출 ${nGot} / ${real.length}` : "제출 현황"));
  const g = el("div", { class: "pgrid" });
  [...roster].sort((x, y) => (teamMap[x.no] || 99) - (teamMap[y.no] || 99) || x.no - y.no).forEach((r) => {
    const t = teamMap[r.no];
    g.append(el("div", { class: "pcell" + (got.has(String(r.no)) ? " ok" : ""), style: t ? `border-color:${teamColor(t)}` : "" },
      el("b", {}, r.name), el("span", {}, t ? `${t}모둠` : "모둠 미정"), el("i", {}, got.has(String(r.no)) ? "✓" : "")));
  });
  host.append(g);
}

export function drawTeams(host, roster, teamMap, nTeams, roles = {}) {
  host.replaceChildren();
  const g = el("div", { class: "tgrid" });
  const none = roster.filter((r) => !(teamMap[r.no] >= 1 && teamMap[r.no] <= nTeams));
  for (let t = 1; t <= nTeams; t++) {
    const mem = roster.filter((r) => Number(teamMap[r.no]) === t);
    g.append(el("div", { class: "tcol", style: `border-color:${teamColor(t)}` }, el("h3", { style: `background:${teamColor(t)}` }, `${t}모둠`),
      mem.map((r) => el("p", {}, r.name, roles[r.no] ? el("span", { class: "muted" }, ` ${roles[r.no]}`) : null)), mem.length ? null : el("p", { class: "muted" }, "아직 없어요")));
  }
  if (none.length) g.append(el("div", { class: "tcol" }, el("h3", { style: "background:#7A6A60" }, "모둠 미정"), none.map((r) => el("p", {}, r.name))));
  host.append(g);
}
