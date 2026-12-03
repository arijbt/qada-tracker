/* Qada Tracker: prayers and fasts make-up tracker. No dependencies. */
(() => {
const VERSION = "2.0.0";
const LS = "qada-v1", LANGK = "qada-lang", LUNAR_MONTH = 29.53, BACKUP_NUDGE_DAYS = 30;
const P = ["fajr","dhuhr","asr","maghrib","isha","witr"];
const AR_NAMES = {fajr:"الفجر",dhuhr:"الظهر",asr:"العصر",maghrib:"المغرب",isha:"العشاء",witr:"الوتر"};

let S, lang = "en", ref = null, dl = null, cloud = false;
let undoStack = [], saveT = null, toastT = null, view = "prayers", pendingImport = null;
const $ = id => document.getElementById(id);

/* ---------- i18n helpers ---------- */
function t(k, v) {
  let s = I18N[lang][k] ?? I18N.en[k] ?? k;
  if (v && typeof s === "string") for (const x in v) s = s.split("{" + x + "}").join(v[x]);
  return s;
}
const loc = () => lang === "ar" ? "ar-u-nu-latn" : lang;
const fmt = n => new Intl.NumberFormat(loc()).format(Math.round(n));
const fmt1 = n => new Intl.NumberFormat(loc(), {maximumFractionDigits: 1}).format(n);
function unit(u, n) {
  const forms = I18N[lang].units[u], cat = new Intl.PluralRules(lang).select(n);
  return (forms[cat] || forms.other).replace("{n}", Number.isInteger(n) ? fmt(n) : fmt1(n));
}
function dur(days) {
  if (days < 60) return unit("days", Math.max(1, Math.ceil(days)));
  if (days < 730) return unit("months", Math.round(days / 30.44));
  return unit("years", Math.round(days / 365.25 * 10) / 10);
}
const pname = k => I18N[lang].prayers[k];
const dateStr = (d, o) => d.toLocaleDateString(loc(), o || {day: "numeric", month: "short", year: "numeric"});
function hijri() {
  try { return new Intl.DateTimeFormat(lang + "-u-ca-islamic-umalqura" + (lang === "ar" ? "-nu-latn" : ""), {day: "numeric", month: "long", year: "numeric"}).format(new Date()); }
  catch (e) { return ""; }
}

/* ---------- state ---------- */
const dkey = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const today = () => dkey(new Date());
const blank = () => ({v: 2, gender: null, period: 7, prayer: null, fast: null, onboarded: false, lastBackup: 0, updated: 0});
function migrate(v) {
  if (!v || typeof v !== "object") return null;
  if (v.v === 1) v = {v: 2, updated: v.updated || 0, gender: null, period: 7, prayer: {witr: !!v.witr, owed: v.owed, done: v.done, goal: v.goal, days: v.days || {}, started: v.started || today()}, fast: null};
  if (v.v !== 2) return null;
  const s = Object.assign(blank(), v);
  if (s.prayer && (typeof s.prayer.owed !== "object" || typeof s.prayer.done !== "object")) return null;
  if (s.fast && typeof s.fast.owed !== "number") return null;
  if (s.prayer || s.fast) s.onboarded = true;
  if (s.onboarded && !s.onboardedAt) s.onboardedAt = s.updated || Date.now();
  return s;
}
const actP = () => P.filter(k => k !== "witr" || S.prayer.witr);
function ptot() {
  let o = 0, d = 0;
  for (const k of actP()) { o += S.prayer.owed[k] || 0; d += Math.min(S.prayer.done[k] || 0, S.prayer.owed[k] || 0); }
  return {o, d, r: o - d};
}
function loadLocal() { try { return migrate(JSON.parse(localStorage.getItem(LS))); } catch (e) { return null; } }
function persist() {
  S.updated = Date.now();
  try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {}
  if (ref) {
    clearTimeout(saveT);
    saveT = setTimeout(async () => {
      try { await ref.set(JSON.parse(JSON.stringify(S))); $("sync").textContent = t("saveCloud"); }
      catch (e) { $("sync").textContent = t("syncFail"); }
    }, 700);
  }
}
function pushUndo(before) { undoStack.push(before); if (undoStack.length > 30) undoStack.shift(); }
function undo() { const u = undoStack.pop(); if (!u) return; S = JSON.parse(u); persist(); render(); $("toast").hidden = true; }
function pruneDays(days) { const ks = Object.keys(days).sort(); while (ks.length > 150) delete days[ks.shift()]; }

/* ---------- shared UI ---------- */
function toast(m, noUndo) {
  $("tmsg").textContent = m; $("tundo").hidden = !!noUndo; $("toast").hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => $("toast").hidden = true, 3200);
}
function arch(rem, label, pct, moon) {
  const y = 258 - pct * 252;
  return `<div class="arch"><svg viewBox="0 0 200 270" aria-hidden="true"><defs><clipPath id="ac"><path d="M22 262V122C22 64 66 34 100 8C134 34 178 64 178 122V262Z"/></clipPath>
  <linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9c35a"/><stop offset="1" stop-color="#b8891a"/></linearGradient></defs>
  <path d="M10 268V118C10 56 58 22 100 -4C142 22 190 56 190 118V268" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="3"/>
  <g clip-path="url(#ac)"><rect width="200" height="270" fill="rgba(255,255,255,.06)"/><rect class="fill" x="0" y="${y}" width="200" height="${270 - y}" fill="url(#wg)" opacity=".9"/></g>
  <path d="M22 262V122C22 64 66 34 100 8C134 34 178 64 178 122V262Z" fill="none" stroke="#e9c35a" stroke-width="2.5"/>
  ${moon ? '<path d="M106 30a12 12 0 1 0 0 22a9.5 9.5 0 1 1 0-22z" fill="#e9c35a"/>' : '<circle cx="100" cy="40" r="4" fill="#e9c35a"/>'}</svg>
  <div class="archtxt"><div class="big">${fmt(rem)}</div><small>${label}</small><small>${t("returned", {p: fmt1(pct * 100 < 10 ? Math.floor(pct * 1000) / 10 : Math.floor(pct * 100))})}</small></div></div>`;
}
function gridHTML(days, n, goal) {
  let h = "", first = "";
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const k = dkey(d), v = days[k] || 0, a = v ? Math.min(1, .3 + .7 * v / goal) : 0;
    if (i === n - 1) first = dateStr(d, {month: "short", day: "numeric"});
    h += `<div class="cell" title="${k}: ${v}" style="${v ? `background:color-mix(in srgb,var(--tile) ${Math.round(a * 100)}%,var(--line))` : ""}${v >= goal ? ";outline:2px solid var(--gold);outline-offset:-2px" : ""}"></div>`;
  }
  return `<div class="grid">${h}</div><div class="legend"><span>${first}</span><span>${t("today")}</span></div>`;
}
const eta = (r, perDay) => r <= 0 ? t("allDone") : perDay > 0 ? dur(r / perDay) : t("markFew");
function genderHTML() {
  const f = S.gender === "female";
  return `<div><label>${t("iAm")}</label><div class="seg">
    <label><input type="radio" name="gender" value="male" ${S.gender === "male" ? "checked" : ""}> ${t("male")}</label>
    <label><input type="radio" name="gender" value="female" ${f ? "checked" : ""}> ${t("female")}</label></div></div>
    <div class="sub2" id="femaleBox" ${f ? "" : "hidden"}><div><label for="period">${t("periodQ")}</label><input type="number" id="period" min="1" max="15" value="${S.period || 7}" inputmode="numeric">
    <p class="note" style="margin-top:6px">${t("periodNote")}</p></div></div>`;
}
function readGender() {
  const g = document.querySelector("[name=gender]:checked"), female = !!g && g.value === "female";
  const per = Math.max(0, Math.min(15, Math.round(+($("period")?.value) || 0)));
  return {g: g ? g.value : null, female, per};
}
function bindGender(calc) {
  document.querySelectorAll("[name=gender]").forEach(r => r.addEventListener("change", () => { $("femaleBox").hidden = !readGender().female; calc(); }));
}
const num = (id, min = 0) => Math.max(min, +$(id).value || 0);
function backupNudgeHTML() {
  const due = (S.prayer || S.fast) && Date.now() - (S.lastBackup || S.onboardedAt || Date.now()) > BACKUP_NUDGE_DAYS * 864e5;
  return due && !cloud ? `<div class="nudge"><span>${t("backupNudge")}</span><button class="gold" data-act="export">${t("backupNow")}</button></div>` : "";
}

/* ---------- onboarding ---------- */
function langButtons() {
  return `<div class="langs">${Object.keys(I18N).map(l => `<button data-lang="${l}" aria-pressed="${l === lang}" lang="${l}">${I18N[l].langName}</button>`).join("")}</div>`;
}
const tick = '<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="12" fill="#e9c35a"/><path d="M7.5 13.5l3.5 3.5 7.5-8" stroke="#0b3b33" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function welcomeView() {
  $("hero").innerHTML = `<div class="welcome"><h2>${t("welcomeTitle")}</h2>
    <ul class="promises">${t("welcome").map(w => `<li>${tick}<span>${w}</span></li>`).join("")}</ul>
    <div><label style="color:var(--bandink)">${t("chooseLang")}</label>${langButtons()}</div>
    <button class="primary gold" id="go">${t("getStarted")}</button></div>`;
  $("view").innerHTML = "";
  $("go").onclick = () => { S.onboarded = true; S.onboardedAt = Date.now(); persist(); setView("prayers"); };
}

/* ---------- prayers ---------- */
function prayerSetup() {
  $("hero").innerHTML = `<p class="intro">${t("introPrayers")}</p>`;
  $("view").innerHTML = `<section><div class="panel">
    <h2>${t("setupPrayersTitle")}</h2>
    <div class="f2"><div><label for="yrs">${t("years")}</label><input type="number" id="yrs" min="0" value="10" inputmode="decimal"></div>
    <div><label for="mos">${t("extraMonths")}</label><input type="number" id="mos" min="0" max="11" value="0" inputmode="numeric"></div></div>
    <div><label>${t("countYearsAs")}</label><div class="seg">
      <label><input type="radio" name="cal" value="365.25" checked> ${t("solar")}</label>
      <label><input type="radio" name="cal" value="354.37"> ${t("lunar")}</label></div></div>
    ${genderHTML()}
    <div class="sub2" id="nifasBox" ${S.gender === "female" ? "" : "hidden"}><div><label for="nifas">${t("nifasQ")}</label><input type="number" id="nifas" min="0" value="0" inputmode="numeric">
      <p class="note" style="margin-top:6px">${t("nifasNote")}</p></div></div>
    <label class="chk"><input type="checkbox" id="witr"> ${t("witr")}</label>
    <div><div class="calc" id="calc"></div><p class="sum" id="calcSum"></p><p class="note" id="calc2"></p></div>
    <div><label for="sgoal">${t("dailyGoal")}</label><input type="number" id="sgoal" min="1" value="10" inputmode="numeric"><p class="note" id="goalnote" style="margin-top:6px"></p></div>
    <button class="primary" id="start">${t("startPrayers")}</button>
    <p class="note">${t("setupNote")}</p>
  </div></section>`;
  const calc = () => {
    const y = num("yrs"), m = num("mos"), c = +document.querySelector("[name=cal]:checked").value;
    const all = Math.ceil(y * c + m * c / 12), G = readGender();
    $("nifasBox").hidden = !G.female;
    const nif = G.female ? Math.round(num("nifas")) : 0, per = G.female ? Math.round(all / LUNAR_MONTH * G.per) : 0;
    const days = Math.max(0, all - per - nif), n = $("witr").checked ? 6 : 5, g = num("sgoal", 1);
    $("calc").textContent = t("calcDaysPrayers", {x: unit("days", days), p: unit("prayers", days * n)});
    $("calcSum").textContent = G.female ? [unit("days", all), t("sumPer", {x: unit("days", per)})].concat(nif ? [t("sumNif", {x: unit("days", nif)})] : []).join(" − ") + " = " + unit("days", days) : "";
    $("calc2").textContent = t("eachPrayer", {n: fmt(days), list: P.slice(0, n).map(pname).join(lang === "ar" ? "، " : ", ")});
    $("goalnote").textContent = days ? t("goalNote", {g: fmt(g), t: dur(days * n / g)}) : "";
    return {days, G};
  };
  $("view").querySelectorAll("input").forEach(i => i.addEventListener("input", calc));
  bindGender(calc); calc();
  $("start").onclick = () => {
    const {days, G} = calc();
    if (!G.g) { toast(t("chooseGender"), true); return; }
    if (!days) return;
    S.gender = G.g; if (G.female) S.period = G.per;
    const w = $("witr").checked;
    S.prayer = {witr: w, owed: {}, done: {}, goal: Math.max(1, Math.round(num("sgoal", 1))), days: {}, started: today()};
    for (const k of P) { S.prayer.owed[k] = k === "witr" && !w ? 0 : days; S.prayer.done[k] = 0; }
    persist(); render();
  };
}
function prayerView() {
  const p = S.prayer, tt = ptot(), pct = tt.o ? tt.d / tt.o : 0, td = p.days[today()] || 0;
  const sum = Object.keys(p.days).sort().slice(-14).reduce((a, k) => a + p.days[k], 0);
  const span = Math.max(1, Math.min(14, Math.round((Date.now() - new Date(p.started + "T00:00").getTime()) / 864e5) + 1));
  const avg = sum / span;
  $("hero").innerHTML = `<div class="hero">${arch(tt.r, t("prayersLeft"), pct)}<div class="stats">
    <div class="stat"><span>${t("today")}</span><b>${fmt(td)} / ${fmt(p.goal)}</b><div class="meter"><i style="width:${Math.min(100, td / p.goal * 100)}%"></i></div></div>
    <div class="stat"><span>${t("returnedSoFar")}</span><b>${fmt(tt.d)}</b><span>${t("ofN", {n: fmt(tt.o)})}</span></div>
    <div class="stat"><span>${t("dailyAvg")}</span><b>${fmt1(avg)}</b><span>${t("lastN", {x: unit("days", span)})}</span></div>
    <div class="stat"><span>${t("finishPace")}</span><b class="wrapok">${eta(tt.r, avg)}</b></div></div></div>`;
  $("view").innerHTML = `${backupNudgeHTML() ? `<section style="padding-bottom:0">${backupNudgeHTML()}</section>` : ""}
    <section><h2>${t("markPrayer")}</h2><div class="rows">${actP().map(k => {
      const o = p.owed[k] || 0, d = Math.min(p.done[k] || 0, o), r = o - d, n = pname(k);
      return `<div class="row ${r === 0 ? "fin" : ""}"><div><div class="nm">${n}${lang === "ar" ? "" : `<em lang="ar">${AR_NAMES[k]}</em>`}</div>
        <div class="sub">${r === 0 ? t("complete") : t("leftDone", {r: fmt(r), d: fmt(d)})}</div><div class="bar"><i style="width:${o ? d / o * 100 : 0}%"></i></div></div>
        <div class="btns"><button class="minus" data-p="${k}" data-d="-1" aria-label="− ${n}">−</button><button class="plus" data-p="${k}" data-d="1" aria-label="+ ${n}" ${r === 0 ? "disabled" : ""}>+</button></div></div>`;
    }).join("")}</div>
    <div class="actions"><button class="primary" id="fullday">${t("fullDay")}</button><button class="ghost" data-act="undo" ${undoStack.length ? "" : "disabled"}>${t("undo")}</button></div></section>
    <section><h2>${t("last28")}</h2>${gridHTML(p.days, 28, p.goal)}</section>
    <section><div class="panel">
      <div><label for="goal">${t("goalLabel")}</label><input type="number" id="goal" min="1" max="200" value="${p.goal}" inputmode="numeric"></div>
      <details><summary>${t("adjustTotals")}</summary><p class="note">${t("adjustNote")}</p>
        <div class="f2" style="margin-top:12px">${actP().map(k => `<div><label for="ow-${k}">${pname(k)}</label><input type="number" min="0" id="ow-${k}" value="${p.owed[k]}" inputmode="numeric"></div>`).join("")}</div>
        <button style="margin-top:12px" id="saveOwed">${t("saveTotals")}</button></details>
      <details><summary class="danger">${t("startPrayersOver")}</summary><p class="note">${t("startPrayersOverNote")}</p>
        <button style="margin-top:10px" class="danger" id="reset">${t("clearPrayers")}</button></details></div></section>`;
  $("fullday").onclick = () => { const m = {}; for (const k of actP()) m[k] = 1; changeP(m, t("fullDayMarked")); };
  $("goal").onchange = () => { const g = Math.max(1, Math.round(+$("goal").value || 1)); if (g !== p.goal) { p.goal = g; persist(); render(); } };
  $("saveOwed").onclick = () => { pushUndo(JSON.stringify(S)); for (const k of actP()) p.owed[k] = Math.max(0, Math.round(+$("ow-" + k).value || 0)); persist(); render(); toast(t("totalsUpdated")); };
  $("reset").onclick = () => { pushUndo(JSON.stringify(S)); S.prayer = null; persist(); render(); toast(t("startPrayersOver")); };
}
function changeP(map, label) {
  const p = S.prayer, before = JSON.stringify(S); let n = 0;
  for (const k in map) { const o = p.owed[k] || 0, cur = p.done[k] || 0, nv = Math.max(0, Math.min(o, cur + map[k])); n += nv - cur; p.done[k] = nv; }
  if (!n) return;
  const td = today(); p.days[td] = Math.max(0, (p.days[td] || 0) + n); pruneDays(p.days);
  pushUndo(before); persist(); render(); toast(label);
}

/* ---------- fasts ---------- */
function fastSetup() {
  $("hero").innerHTML = `<p class="intro">${t("introFasts")}</p>`;
  $("view").innerHTML = `<section><div class="panel">
    <h2>${t("setupFastsTitle")}</h2>
    <div class="f2"><div><label for="fr">${t("ramadansMissed")}</label><input type="number" id="fr" min="0" value="0" inputmode="numeric"></div>
    <div><label for="fo">${t("otherDays")}</label><input type="number" id="fo" min="0" value="0" inputmode="numeric"></div></div>
    <div><label>${t("countRamadanAs")}</label><div class="seg"><label><input type="radio" name="dpr" value="30" checked> ${t("d30")}</label><label><input type="radio" name="dpr" value="29"> ${t("d29")}</label></div></div>
    ${genderHTML()}
    <div class="sub2" id="fBox" ${S.gender === "female" ? "" : "hidden"}><p class="note">${t("periodFastNote")}</p>
      <div class="f2"><div><label for="fp">${t("oneP")}</label><input type="number" id="fp" min="0" value="0" inputmode="numeric"></div>
      <div><label for="fp2">${t("twoP")}</label><input type="number" id="fp2" min="0" value="0" inputmode="numeric"></div></div>
      <p class="note">${t("twoPNote")}</p></div>
    <p class="note">${t("otherNote")}</p>
    <div><div class="calc" id="fcalc"></div><p class="sum" id="fsum"></p></div>
    <div><label for="fgoal">${t("weekGoal")}</label><input type="number" id="fgoal" min="1" max="7" value="2" inputmode="numeric"><p class="note" id="fgoalnote" style="margin-top:6px"></p></div>
    <button class="primary" id="fstart">${t("startFasts")}</button>
    <p class="note">${t("kaffarah")}</p>
  </div></section>`;
  const calc = () => {
    const G = readGender(); $("fBox").hidden = !G.female;
    const r = num("fr"), o = Math.round(num("fo")), dpr = +document.querySelector("[name=dpr]:checked").value;
    const fp = G.female ? num("fp") : 0, fp2 = G.female ? num("fp2") : 0;
    const p1 = Math.min(G.per, dpr), p2 = Math.min(2 * G.per, dpr);
    const a = Math.round(r * dpr), b1 = Math.round(fp * p1), b2 = Math.round(fp2 * p2), tot = a + b1 + b2 + o;
    const g = Math.min(7, num("fgoal", 1));
    $("fcalc").textContent = t("fastsToMake", {x: unit("fasts", tot)});
    const parts = [];
    if (a) parts.push(t("sumR", {n: fmt(r), d: dpr, t: fmt(a)}));
    if (b1) parts.push(t("sumP1", {n: fmt(fp), p: p1, t: fmt(b1)}));
    if (b2) parts.push(t("sumP2", {n: fmt(fp2), p: p2, t: fmt(b2)}));
    if (o) parts.push(t("sumO", {n: fmt(o)}));
    $("fsum").textContent = parts.join(" · ");
    $("fgoalnote").textContent = tot ? t("weekGoalNote", {g: fmt(g), t: dur(tot / g * 7)}) : "";
    return {tot, G};
  };
  $("view").querySelectorAll("input").forEach(i => i.addEventListener("input", calc));
  bindGender(calc); calc();
  $("fstart").onclick = () => {
    const {tot, G} = calc();
    if (!G.g) { toast(t("chooseGender"), true); return; }
    if (!tot) { toast(t("enterOne"), true); return; }
    S.gender = G.g; if (G.female) S.period = G.per;
    S.fast = {owed: tot, done: 0, goal: Math.max(1, Math.min(7, Math.round(num("fgoal", 1)))), days: {}, started: today()};
    persist(); render();
  };
}
function fastView() {
  const f = S.fast, d = Math.min(f.done, f.owed), r = f.owed - d, pct = f.owed ? d / f.owed : 0, td = f.days[today()] || 0;
  const now = new Date(), mk = dkey(now).slice(0, 7);
  const month = Object.keys(f.days).filter(k => k.startsWith(mk)).reduce((a, k) => a + f.days[k], 0);
  const last = Object.keys(f.days).filter(k => f.days[k] > 0).sort().pop();
  $("hero").innerHTML = `<div class="hero">${arch(r, t("fastsLeft"), pct, true)}<div class="stats">
    <div class="stat"><span>${t("madeUp")}</span><b>${fmt(d)}</b><span>${t("ofN", {n: fmt(f.owed)})}</span></div>
    <div class="stat"><span>${t("thisMonth")}</span><b>${fmt(month)}</b><span>${dateStr(now, {month: "long"})}</span></div>
    <div class="stat"><span>${t("lastFast")}</span><b class="wrapok">${last ? dateStr(new Date(last + "T00:00"), {month: "short", day: "numeric"}) : t("none")}</b></div>
    <div class="stat"><span>${t("finishAt", {g: fmt(f.goal)})}</span><b class="wrapok">${eta(r, f.goal / 7)}</b></div></div></div>`;
  $("view").innerHTML = `${backupNudgeHTML() ? `<section style="padding-bottom:0">${backupNudgeHTML()}</section>` : ""}
    <section><h2>${t("markFast")}</h2>
    <button class="primary" id="fastToday" ${r === 0 || td > 0 ? "disabled" : ""}>${td > 0 ? t("todayMarked") : t("fastToday")}</button>
    <div class="rows" style="margin-top:12px"><div class="row ${r === 0 ? "fin" : ""}"><div><div class="nm">${t("makeupFasts")}${lang === "ar" ? "" : '<em lang="ar">صيام القضاء</em>'}</div>
      <div class="sub">${r === 0 ? t("complete") : t("leftDone", {r: fmt(r), d: fmt(d)})}</div><div class="bar"><i style="width:${pct * 100}%"></i></div></div>
      <div class="btns"><button class="minus" data-f="-1" aria-label="−">−</button><button class="plus" data-f="1" aria-label="+" ${r === 0 ? "disabled" : ""}>+</button></div></div></div>
    <div class="actions" style="grid-template-columns:1fr"><button class="ghost" data-act="undo" ${undoStack.length ? "" : "disabled"}>${t("undoLast")}</button></div>
    <p class="note" style="margin-top:10px">${t("fastsHelp")}</p></section>
    <section><h2>${t("last12")}</h2>${gridHTML(f.days, 84, 1)}</section>
    <section><div class="panel">
      <div><label for="fgoal2">${t("weekGoal")}</label><input type="number" id="fgoal2" min="1" max="7" value="${f.goal}" inputmode="numeric"></div>
      <details><summary>${t("adjustTotal")}</summary><p class="note">${t("adjustTotalNote")}</p>
        <div style="margin-top:12px"><label for="fow">${t("owedTotal")}</label><input type="number" min="0" id="fow" value="${f.owed}" inputmode="numeric"></div>
        <button style="margin-top:12px" id="saveFow">${t("saveTotal")}</button></details>
      <details><summary class="danger">${t("startFastsOver")}</summary><p class="note">${t("startFastsOverNote")}</p>
        <button style="margin-top:10px" class="danger" id="freset">${t("clearFasts")}</button></details></div></section>`;
  $("fastToday").onclick = () => changeF(1, t("fastMarked"));
  $("fgoal2").onchange = () => { const g = Math.max(1, Math.min(7, Math.round(+$("fgoal2").value || 1))); if (g !== f.goal) { f.goal = g; persist(); render(); } };
  $("saveFow").onclick = () => { pushUndo(JSON.stringify(S)); f.owed = Math.max(0, Math.round(+$("fow").value || 0)); persist(); render(); toast(t("totalUpdated")); };
  $("freset").onclick = () => { pushUndo(JSON.stringify(S)); S.fast = null; persist(); render(); toast(t("startFastsOver")); };
}
function changeF(n, label) {
  const f = S.fast, before = JSON.stringify(S), nv = Math.max(0, Math.min(f.owed, f.done + n)), dn = nv - f.done;
  if (!dn) return;
  f.done = nv; const td = today(); f.days[td] = Math.max(0, (f.days[td] || 0) + dn); pruneDays(f.days);
  pushUndo(before); persist(); render(); toast(label);
}

/* ---------- more: language, backup, method, privacy, pro ---------- */
function moreView() {
  $("hero").innerHTML = `<p class="intro">${t("moreIntro")}</p>`;
  const lb = S.lastBackup ? t("lastBackup", {date: dateStr(new Date(S.lastBackup))}) : t("neverBackup");
  $("view").innerHTML = `
    <section><div class="panel"><h2>${t("language")}</h2>${langButtons()}</div></section>
    <section style="padding-top:0"><div class="panel"><h2>${t("backupTitle")}</h2><p class="note">${t("backupNote")}</p>
      ${pendingImport ? `<div class="nudge"><span>${t("importConfirm", {date: dateStr(new Date(pendingImport.date))})}</span>
        <span class="btns"><button class="gold" data-act="confirmImport">${t("replace")}</button><button data-act="cancelImport">${t("cancel")}</button></span></div>` : ""}
      <div class="f2"><button class="primary" data-act="export">${t("exportBtn")}</button>
        <label class="btn" style="margin:0;min-height:52px">${t("importBtn")}<input type="file" id="importFile" accept="application/json,.json" class="vh"></label></div>
      <p class="note">${lb}</p></div></section>
    <section style="padding-top:0"><div class="panel prose"><h2>${t("methodTitle")}</h2>${t("method").map(x => `<p>${x}</p>`).join("")}</div></section>
    <section style="padding-top:0"><div class="panel prose"><h2>${t("privacyTitle")}</h2>${t("privacy").map(x => `<p>${x}</p>`).join("")}${cloud ? `<p>${t("cloudNote")}</p>` : ""}</div></section>
    <section style="padding-top:0"><div class="panel pro"><h2>${t("proTitle")}<span class="badge">${t("soon")}</span></h2><p class="note">${t("proNote")}</p>
      <ul>${t("proList").map(x => `<li>${x}</li>`).join("")}</ul></div></section>
    <p class="note">${t("version", {v: VERSION})}</p>`;
  $("importFile").onchange = e => {
    const file = e.target.files && e.target.files[0]; if (!file) return;
    file.text().then(txt => {
      let obj = null; try { obj = JSON.parse(txt); } catch (err) {}
      const st = obj && migrate(obj.app === "qada-tracker" ? obj.state : obj);
      if (!st) { toast(t("importBad"), true); return; }
      pendingImport = {state: st, date: obj.exported || st.updated || Date.now()}; render();
    });
    e.target.value = "";
  };
}
async function exportBackup() {
  const data = JSON.stringify({app: "qada-tracker", version: VERSION, exported: new Date().toISOString(), state: S}, null, 2);
  const filename = "qada-backup-" + today() + ".json";
  try {
    if (dl) await dl.save({filename, data});
    else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([data], {type: "application/json"}));
      a.download = filename; document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    }
    S.lastBackup = Date.now(); persist(); render(); toast(t("backupDone"), true);
  } catch (e) { toast(t("backupFail"), true); }
}

/* ---------- app shell ---------- */
function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.title = t("appName");
  $("appName").textContent = t("appName");
  $("hijri").textContent = hijri();
  $("foot").textContent = t("footer");
  $("tundo").textContent = t("undo");
  if (!ref) $("sync").textContent = t("saveLocal");
}
function setLang(l) {
  if (!I18N[l] || l === lang) return;
  lang = l; try { localStorage.setItem(LANGK, l); } catch (e) {}
  applyLang(); render();
}
function render() {
  $("tabs").hidden = !S.onboarded;
  $("tabs").innerHTML = ["prayers", "fasts", "more"].map(v => `<button role="tab" data-view="${v}" aria-selected="${v === view}">${t("tab" + v[0].toUpperCase() + v.slice(1))}</button>`).join("");
  if (!S.onboarded) return welcomeView();
  if (view === "prayers") S.prayer ? prayerView() : prayerSetup();
  else if (view === "fasts") S.fast ? fastView() : fastSetup();
  else moreView();
}
function setView(v) {
  if (!["prayers", "fasts", "more"].includes(v)) return;
  view = v; if (location.hash !== "#" + v) history.replaceState(null, "", "#" + v);
  render(); window.scrollTo(0, 0);
}

document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.view) return setView(b.dataset.view);
  if (b.dataset.lang) return setLang(b.dataset.lang);
  if (b.dataset.p) { const d = +b.dataset.d, k = b.dataset.p; return changeP({[k]: d}, d > 0 ? t("markedPrayer", {name: pname(k)}) : t("removedPrayer", {name: pname(k)})); }
  if (b.dataset.f) { const d = +b.dataset.f; return changeF(d, d > 0 ? t("fastAdded") : t("fastRemoved")); }
  const act = b.dataset.act;
  if (act === "undo") undo();
  else if (act === "export") exportBackup();
  else if (act === "cancelImport") { pendingImport = null; render(); }
  else if (act === "confirmImport") { pushUndo(JSON.stringify(S)); S = pendingImport.state; S.onboarded = true; pendingImport = null; persist(); render(); toast(t("importOk")); }
});
$("tundo").onclick = undo;
window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if (h !== view) setView(h); });

/* ---------- boot ---------- */
S = loadLocal() || blank();
let savedLang = null; try { savedLang = localStorage.getItem(LANGK); } catch (e) {}
const nav = (navigator.language || "en").slice(0, 2);
lang = I18N[savedLang] ? savedLang : I18N[nav] ? nav : "en";
const h = location.hash.slice(1);
view = ["prayers", "fasts", "more"].includes(h) ? h : "prayers";
applyLang(); render();

/* Optional: private sync and file saving when opened as a Claude artifact. */
(async () => {
  try {
    if (!window.claude || !window.claude.use) return;
    claude.use("downloads").then(x => { dl = x; }).catch(() => {});
    const [d, u] = await Promise.all([claude.use("db"), claude.use("user")]);
    if (!d || !u) return;
    const id = await u.id(); if (!id) return;
    ref = d.doc("data/users/" + id + "/tracker"); cloud = true;
    const sn = await ref.get();
    const remote = sn.exists ? migrate(JSON.parse(JSON.stringify(sn.data()))) : null;
    if (remote && (remote.updated || 0) >= (S.updated || 0)) {
      S = remote; try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {}
      if (!document.activeElement || document.activeElement.tagName !== "INPUT") render();
    } else if (S.updated) persist();
    $("sync").textContent = t("saveCloud");
  } catch (e) { ref = null; cloud = false; }
})();

/* Offline support for the hosted version. */
if ("serviceWorker" in navigator && location.protocol === "https:" && !window.claude) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
})();
