import { anon, onSnapshot, stateRef, sessRef, respCol, rosterRef, teamCol, presCol } from "./fb.js";
import { loadDeck, actOf, responds, srcOf, syncSess } from "./deck.js";
import { SlideView } from "./slide-view.js";
import { drawResults, drawParticipation, drawTeams } from "./results.js";
import { $, el, teamColor } from "./ui.js";

const S = { week: 1, nTeams: 0, sess: { current: 0 }, mode: "auto", tmode: null, docs: [], key: null, unsub: () => {}, unsess: () => {}, roster: [], teamMap: {}, pres: {} };

async function main() {
  const [deck] = await Promise.all([loadDeck(), anon()]);
  S.deck = deck;
  S.sv = new SlideView($("#bslide"));
  onSnapshot(stateRef(), (s) => {
    const st = s.exists() ? s.data() : {};
    S.nTeams = Number(st.teams) || 0;
    const bv = st.boardView;
    if (bv && bv.t !== S.tmode) { S.tmode = bv.t; S.mode = bv.mode || "auto"; }
    const w = Number(st.week) || 1;
    if (w !== S.week || !S.on) { S.week = w; S.on = true; S.unsess(); S.unsess = onSnapshot(sessRef(w), (x) => { const raw = x.exists() ? x.data() : { current: 0 }; const sy = syncSess(raw, S.deck ? S.deck.weeks[S.week] || [] : []); if (!sy) return; S.sess = sy; follow(); }); }
    draw();
  });
  onSnapshot(rosterRef(), (s) => { S.roster = s.exists() ? s.data().list || [] : []; draw(); }, () => {});
  onSnapshot(teamCol(), (qs) => { const m = {}; qs.forEach((d) => (m[d.id] = Number(d.data().t))); S.teamMap = m; draw(); }, () => {});
  onSnapshot(presCol(), (qs) => { const m = {}; qs.forEach((d) => (m[d.id] = d.data())); S.pres = m; draw(); }, () => {});
  document.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => { S.mode = b.dataset.mode; draw(); }));
  $("#fs").onclick = () => document.documentElement.requestFullscreen?.();
}

const slides = () => S.deck.weeks[S.week] || [];

function follow() {
  const list = slides(); if (!list.length) return;
  const cur = Math.min(S.sess.current || 0, list.length - 1), slide = list[cur];
  S.sv.show(S.deck.css, slide, S.sess.step || 0);
  $("#bpos").textContent = `${S.week}주차 · ${cur + 1} / ${list.length}`;
  const a = actOf(S.week, slide.id);
  const src = srcOf(S.week, slide.id);
  const key = `${S.week}|${slide.id}`;
  if (key !== S.key) {
    S.key = key; S.unsub(); S.docs = []; S.src = src;
    S.unsub = src ? onSnapshot(respCol(src[0], src[1]), (qs) => { S.docs = qs.docs.map((d) => ({ no: d.id, ...d.data() })); draw(); }) : () => {};
  }
  draw();
}

function draw() {
  if (!S.deck) return;
  document.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("on", b.dataset.mode === S.mode));
  const main = $("#bmain"), res = $("#bres"), full = $("#bfull");
  const src = S.src, o = { roster: S.roster, teamMap: S.teamMap, nTeams: S.nTeams, revealed: !!(S.sess.reveal || {})[S.key && S.key.split("|")[1]] };
  if (["part", "teams", "pres"].includes(S.mode) || (S.mode === "res" && src)) {
    main.hidden = true; full.hidden = false;
    if (S.mode === "part") src ? drawParticipation(full, src[0], src[1], S.docs, S.roster, S.teamMap) : full.replaceChildren(el("p", { class: "muted pad" }, "이 화면에는 제출 칸이 없어요."));
    else if (S.mode === "teams") drawTeams(full, S.roster, S.teamMap, S.nTeams);
    else if (S.mode === "pres") drawPresGrid(full);
    else drawResults(full, src[0], src[1], S.docs, o);
    return;
  }
  main.hidden = false; full.hidden = true;
  const showRes = S.mode === "auto" && !!src;
  main.classList.toggle("with-res", showRes);
  res.hidden = !showRes;
  if (showRes) drawResults(res, src[0], src[1], S.docs, { ...o, compact: true });
  S.sv.fit();
}

function drawPresGrid(host) {
  host.replaceChildren(el("h2", { class: "ptitle" }, "모둠 발표문"));
  const g = el("div", { class: "presgrid" });
  for (let t = 1; t <= S.nTeams; t++) {
    const p = S.pres[t] || {};
    g.append(el("a", { class: "prescard", href: `p.html?t=${t}`, target: "_blank", style: `border-color:${teamColor(t)}` },
      el("span", { class: "pn", style: `background:${teamColor(t)}` }, `${t}모둠`), el("b", {}, p.title || "발명품 이름 미정"), el("p", {}, p.intro || "")));
  }
  host.append(g);
}

main().catch((e) => { console.error(e); document.body.appendChild(el("p", { style: "padding:40px" }, "불러오지 못했습니다. 새로고침해 주세요.")); });
