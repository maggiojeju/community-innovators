// 모둠 발표문: 1~4주차에 모둠원이 낸 내용을 모아 발표 화면으로 만듭니다.
import { loadMembers } from "./members.js";
import { getDoc, getDocs, rosterRef, teamCol, presRef, respCol } from "./fb.js";
import { ACTS, ROLES } from "./deck.js";
import { el, safeUrl, safeImg } from "./ui.js";
import { nameOf } from "./results.js";

const SRC = { mapping: [1, "mapping"], autodraw: [1, "autodraw"], tm: [1, "tm-share"], tm3: [3, "tm-link-3"], tm4: [4, "ai-train"], kipris: [2, "kipris-demo"], roles: [2, "roles"],
  world: [2, "world-plan"], design: [2, "design-sheet"], tech: [3, "techniques"], model: [3, "model-3d"], record: [3, "record"], kz: [4, "kizzling"], scene: [4, "scene-cap"] };

export async function loadPres(t) {
  t = Number(t);
  const [rs, ts, ps] = await Promise.all([getDoc(rosterRef()), getDocs(teamCol()), getDoc(presRef(t))]);
  const roster = rs.exists() ? rs.data().list || [] : [];
  const teamMap = {}; ts.forEach((d) => (teamMap[d.id] = Number(d.data().t)));
  const nos = Object.keys(teamMap).filter((no) => teamMap[no] === t).sort((a, b) => a - b);
  const R = {};
  await Promise.all(Object.entries(SRC).map(async ([k, [w, act]]) => {
    try { const qs = await getDocs(respCol(w, act)); R[k] = qs.docs.filter((d) => nos.includes(d.id)).map((d) => ({ no: d.id, ...(d.data().data || {}) })); }
    catch { R[k] = []; }
  }));
  const p = ps.exists() ? ps.data() : {};
  const written = ((await loadMembers())[t] || "").split(/[,，、\s]+/).map((x) => x.trim()).filter(Boolean); // 학생이 쓴 모둠원 이름
  const imgs = (list, key = "img") => list.flatMap((x) => (Array.isArray(x[key]) ? x[key] : [])).map(safeImg).filter(Boolean);
  const roleOf = {}; R.roles.forEach((r) => (roleOf[r.no] = (Array.isArray(r.role) ? r.role : [r.role]).map((i) => ROLES[i]).filter(Boolean).join(" · ")));
  const notes = R.mapping.flatMap((m) => (m.items || []).map((it) => ({ ...it, img: (it.img || []).map(safeImg).filter(Boolean) })));
  const design = R.design;
  const names = design.map((d) => d.name).filter(Boolean);
  const steps = [p.s1, p.s2, p.s3].some(Boolean) ? [p.s1, p.s2, p.s3].filter(Boolean) : (design[0] ? [design[0].s1, design[0].s2, design[0].s3].filter(Boolean) : []);
  const modelLabels = ACTS[3]["model-3d"].fields[0].labels;
  const models = R.model.flatMap((m) => (m.img || []).map((s, i) => ({ src: safeImg(s), label: modelLabels[i] }))).filter((x) => x.src)
    .concat(imgs(R.record).map((src) => ({ src, label: "기록 사진" })));
  return {
    t,
    members: written.length ? written.map((name) => ({ name, role: "" })) : nos.map((no) => ({ no, name: nameOf(roster, no), role: roleOf[no] || "" })),
    title: p.title || names[0] || `${t}모둠 발명품`,
    intro: p.intro || "",
    icon: imgs(R.autodraw)[0] || null,
    reason: p.reason || "",
    notes: notes.filter((n) => n.color !== 2).concat(notes.filter((n) => n.color === 2)),
    patents: R.kipris,
    steps, designImgs: imgs(design),
    improves: R.tech,
    models,
    use: [p.use1, p.use2, p.use3].filter(Boolean), useImg: safeImg(p.useImg), sceneImgs: imgs(R.scene).filter((x) => x !== safeImg(p.useImg)).slice(0, 5),
    worldImg: imgs(R.world)[0] || null,
    slogan: p.slogan || "",
    tm: R.tm4.concat(R.tm3, R.tm).map((x) => ({ url: safeUrl(x.sent || x.url), what: x.what, name: nameOf(roster, x.no) })).filter((x) => x.url),
    video: R.kz.map((x) => ({ url: safeUrl(x.url), title: x.title })).filter((x) => x.url)
  };
}

const TECHS = ACTS[3].techniques.fields[1].opts;
const COLORS = ["위험", "불편", "좋은 점"];
const page = (cls, ...kids) => el("section", { class: "pp " + cls }, ...kids);
let _n = 0;
const head = (_, t) => el("div", { class: "pp-head" }, el("span", { class: "pp-n" }, String(++_n)), el("h2", {}, t));

// 발표 장면 목록. 비어 있는 장면은 건너뜁니다(편집 화면에서는 안내를 보여 줌).
export function buildPages(m, { showEmpty = false } = {}) {
  const P = []; _n = 0;
  const empty = (msg) => (showEmpty ? el("p", { class: "pp-empty" }, msg) : null);
  P.push(page("cover", el("div", { class: "pp-cover" },
    el("div", {}, el("p", { class: "pp-eyebrow" }, `우리마을 발명탐정단 · ${m.t}모둠`), el("h1", {}, m.title), m.intro ? el("p", { class: "pp-intro" }, m.intro) : empty("4주차 '발표문 다듬기'에서 한 줄 소개를 써요"),
      el("div", { class: "pp-members" }, m.members.map((x) => el("span", {}, x.name, x.role ? el("i", {}, x.role.replace(/[①-⑤]\s*/g, "")) : null)))),
    m.icon ? el("img", { class: "pp-icon", src: m.icon, alt: "발명품 아이콘" }) : null)));
  if (m.reason || m.notes.length || showEmpty) P.push(page("reason", head("1", "발명한 이유"),
    m.reason ? el("p", { class: "pp-big" }, m.reason) : null,
    m.notes.length ? el("div", { class: "pp-notes" }, m.notes.slice(0, 4).map((n) => el("div", { class: `pp-note c${n.color}` },
      el("b", {}, COLORS[n.color] || ""), el("p", {}, [n.place, n.who].filter(Boolean).join(" → ")), el("p", { class: "pp-how" }, n.how || ""), n.img[0] ? el("img", { src: n.img[0], alt: "캡처" }) : null))) : empty("1주차 '불편함 찾기' 쪽지가 여기에 들어와요")));
  if (m.patents.length || showEmpty) P.push(page("patent", head("2", "비슷한 특허와 다른 점"),
    m.patents.length ? el("div", { class: "pp-cards" }, m.patents.slice(0, 3).map((x) => el("div", { class: "pp-card" }, el("p", { class: "pp-kw" }, `🔎 ${x.kw || ""}`), el("h3", {}, x.name || ""), el("p", {}, x.diff || "")))) : empty("2주차 '특허 탐정 수첩'이 여기에 들어와요")));
  if (m.steps.length || m.designImgs.length || showEmpty) P.push(page("how", head("3", "우리 발명 · 작동 원리"),
    el("div", { class: "pp-split" },
      m.steps.length ? el("ol", { class: "pp-steps" }, m.steps.map((s) => el("li", {}, s))) : empty("2주차 '도안과 작동 원리'가 여기에 들어와요"),
      m.designImgs.length ? el("div", { class: "pp-imgs" }, m.designImgs.slice(0, 2).map((s) => el("img", { src: s, alt: "발명품 도안" }))) : null)));
  if (m.improves.length || showEmpty) P.push(page("improve", head("4", "더 좋게 바꾼 점"),
    m.improves.length ? el("div", { class: "pp-cards" }, m.improves.slice(0, 3).map((x) => el("div", { class: "pp-card" }, el("p", { class: "pp-kw" }, TECHS[x.tech] || ""), el("p", { class: "pp-weak" }, `아쉬운 점: ${x.weak || ""}`), el("h3", {}, x.idea || "")))) : empty("3주차 '발명 기법' 아이디어가 여기에 들어와요")));
  if (m.models.length || showEmpty) P.push(page("model", head("5", "마인크래프트 모형"),
    m.models.length ? el("div", { class: "pp-gallery" }, m.models.slice(0, 3).map((x) => el("figure", {}, el("img", { src: x.src, alt: x.label }), el("figcaption", {}, x.label)))) : empty("3주차 '3D 모형 3장면' 캡처가 여기에 들어와요")));
  const useImgs = [m.useImg, ...(m.sceneImgs || [])].filter(Boolean).slice(0, 6);
  if (m.use.length || useImgs.length || showEmpty) P.push(page("use", head("6", "이렇게 사용해요"),
    el("div", { class: "pp-split" },
      m.use.length ? el("ol", { class: "pp-steps" }, m.use.map((s) => el("li", {}, s))) : empty("4주차 '발표문 다듬기'에서 사용법 1-2-3을 써요"),
      useImgs.length ? el("div", { class: "pp-imgs", style: useImgs.length > 2 ? "display:grid;grid-template-columns:repeat(2,1fr);grid-auto-rows:minmax(0,1fr)" : "" }, useImgs.map((src) => el("img", { src, alt: "사용 장면" }))) : null)));
  P.push(page("world", head("7", "우리 월드와 한마디"),
    el("div", { class: "pp-split" },
      el("div", { class: "pp-col" },
        m.slogan ? el("p", { class: "pp-slogan" }, `“${m.slogan}”`) : empty("4주차에 마지막 한마디를 써요"),
        m.tm.length ? el("div", { class: "pp-links" }, el("p", { class: "pp-kw" }, "우리가 가르친 AI"), m.tm.map((x) => el("a", { href: x.url, target: "_blank", rel: "noopener" }, `🤖 ${x.what || "모델"} (${x.name})`))) : null,
        m.video.length ? el("div", { class: "pp-links" }, m.video.map((x) => el("a", { href: x.url, target: "_blank", rel: "noopener" }, `🎬 ${x.title || "월드 영상"}`))) : null),
      m.worldImg ? el("div", { class: "pp-imgs" }, el("img", { src: m.worldImg, alt: "월드 배치도" })) : null)));
  return P;
}
