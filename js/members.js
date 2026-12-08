// 모둠원 이름: 학생이 모둠을 고른 뒤 직접 써요.
// 규칙을 바꾸지 않으려고 그 주차 응답 칸(resp/w{주차}__members/u/{번호})에 { t, names }로 저장하고,
// 1~4주차 칸을 모두 읽어 모둠마다 가장 최근에 저장한 것을 써요.
import { onSnapshot, setDoc, getDocs, serverTimestamp, respCol, respRef } from "./fb.js";

const ACT = "members";
const pick = (all) => {
  const best = {};
  for (const d of all) {
    const t = Number(d.data && d.data.t), ms = d.at && d.at.toMillis ? d.at.toMillis() : 0;
    if (!t || !d.data.names) continue;
    if (!best[t] || ms >= best[t].ms) best[t] = { names: String(d.data.names), ms };
  }
  const out = {}; for (const t in best) out[t] = best[t].names; return out;
};

export function watchMembers(cb) {
  const per = {};
  const offs = [1, 2, 3, 4].map((w) => onSnapshot(respCol(w, ACT), (qs) => { per[w] = qs.docs.map((x) => x.data()); cb(pick(Object.values(per).flat())); }, () => {}));
  return () => offs.forEach((f) => f());
}

export async function loadMembers() {
  const all = [];
  for (const w of [1, 2, 3, 4]) { try { (await getDocs(respCol(w, ACT))).forEach((x) => all.push(x.data())); } catch {} }
  return pick(all);
}

export const saveMembers = (week, no, t, names) =>
  setDoc(respRef(week, ACT, no), { no: String(no), data: { t, names: names.slice(0, 120) }, at: serverTimestamp() });
