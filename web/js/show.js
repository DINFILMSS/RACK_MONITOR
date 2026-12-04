// RACK MONITOR BY DON — painel web · RELÓGIO/RUNDOWN, PÓS-PRODUÇÃO, CHECKLIST e SAÚDE
"use strict";
// ---------------- RELÓGIO / RUNDOWN ----------------
const mmss = s => { const neg = s < 0; s = Math.abs(Math.round(s)); const h = Math.floor(s / 3600); return (neg ? "−" : "") + (h ? h + ":" + pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ":" + pad(s % 60); };
let rdEdit = null, rdMode = "", rdEnd = "";
// ---- modo HORÁRIO: cada bloco tem hora de início do dia ----
const clkSec = v => { const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(v || "").trim()); return m && +m[1] < 24 && +m[2] < 60 && +(m[3] || 0) < 60 ? +m[1] * 3600 + +m[2] * 60 + +(m[3] || 0) : null; };
const clkFmt = s => { s = ((Math.round(s) % 86400) + 86400) % 86400; return pad(Math.floor(s / 3600)) + ":" + pad(Math.floor(s / 60) % 60) + (s % 60 ? ":" + pad(s % 60) : ""); };
// aceita "20", "2015", "20:15", "20h15", "20.15", "20:15:30"
window.parseAt = v => {
  v = String(v || "").trim().toLowerCase().replace(/[h.]/g, ":").replace(/:$/, "");
  if (!v) return "";
  if (/^\d{1,2}$/.test(v)) v += ":00";
  else if (/^\d{3,4}$/.test(v)) v = v.slice(0, -2) + ":" + v.slice(-2);
  const t = clkSec(v);
  return t === null ? null : clkFmt(t);
};
const gapSec = (a, b) => ((b - a) % 86400 + 86400) % 86400;
// durações em segundos (no modo HORÁRIO saem das horas de início)
function rdDurs(items, mode, end) {
  if (mode !== "hora") return items.map(x => x.dur || 0);
  return items.map((x, i) => { const a = clkSec(x.at), b = i + 1 < items.length ? clkSec(items[i + 1].at) : clkSec(end); return a === null || b === null ? 0 : gapSec(a, b); });
}
// refaz as horas a partir da hora de início e das durações.
// Blocos com 📌 (hora fixa) e o bloco "pin" ficam na hora deles: o bloco de antes estica ou
// encolhe. Se não couber (o bloco de antes ficaria sem tempo), o 📌 é empurrado e avisa.
let rdWarn = [];
function rdRetime(items, start, durs, pin = -1) {
  rdWarn = [];
  const s0 = clkSec(start); if (s0 === null) return "";
  let t = s0;
  items.forEach((x, i) => {
    const want = i === pin ? x.at : x.fix; // 📌 volta para a hora fixa sempre que couber
    if (i > 0 && want && clkSec(want) !== null) {
      let fa = clkSec(want); while (fa < s0) fa += 86400;
      const prevStart = t - (durs[i - 1] || 0);
      if (fa > prevStart) t = fa;
      else rdWarn.push(`📌 ${x.title} (fixo às ${want}) não coube e foi para ${clkFmt(t)}. Encurte um bloco antes dele — ele volta sozinho para ${want}.`);
    }
    x.at = clkFmt(t); t += durs[i] || 0;
  });
  const last = durs[durs.length - 1];
  return items.length && last ? clkFmt(t) : "";
}
// hora planejada de cada bloco como data real (vira a meia-noite se precisar)
function rdSched(r, ref) {
  const items = r.items || [];
  const s0 = items.length ? clkSec(items[0].at) : null;
  if (s0 === null) return null;
  const mid = new Date(ref); mid.setHours(0, 0, 0, 0);
  let base = mid.getTime() + s0 * 1000;
  // o dia do 1º bloco é o mais perto da referência (programa às 23h, aberto às 00h10…)
  for (const d of [-86400000, 86400000]) if (Math.abs(base + d - ref) < Math.abs(base - ref)) base += d;
  const out = [base]; let prev = s0, t = base;
  for (let i = 1; i < items.length; i++) { const s = clkSec(items[i].at); if (s === null) return null; t += gapSec(prev, s) * 1000; prev = s; out.push(t); }
  const e = clkSec(r.end);
  return { at: out, end: e === null ? null : t + gapSec(prev, e) * 1000 };
}
// estado calculado do relógio/roteiro (usado no RELÓGIO e no quadro da tela PAINEL)
function rdCalc() {
  const r = S.rundown || { items: [], current: -1 };
  const items = r.items || [];
  const now = Date.now();
  const started = r.current >= 0 && valid(r.startedAt), ended = valid(r.ended);
  const cur = started && r.current < items.length ? items[r.current] : null;
  const prog = started ? ((ended ? new Date(r.ended) : now) - new Date(r.startedAt)) / 1000 : 0;
  const inBlock = cur ? (now - new Date(r.blockAt)) / 1000 : 0;
  const hora = r.mode === "hora";
  const sc = hora ? rdSched(r, started ? new Date(r.startedAt).getTime() : now) : null;
  let free, left, delay, wait = null;
  if (sc) {
    const endAt = cur ? (r.current + 1 < items.length ? sc.at[r.current + 1] : sc.end) : null;
    free = cur && endAt === null;
    left = cur ? (free ? inBlock : (endAt - now) / 1000) : 0;
    // ritmo: estourou o horário do bloco seguinte? senão, quanto o bloco começou fora da hora
    delay = !cur ? 0 : !free && now > endAt ? (now - endAt) / 1000 : (new Date(r.blockAt) - sc.at[r.current]) / 1000;
    if (!started || ended) wait = (sc.at[0] - now) / 1000; // contagem até o horário do 1º bloco
  } else {
    free = cur && !cur.dur; // bloco sem duração = cronômetro progressivo
    left = cur ? (free ? inBlock : cur.dur - inBlock) : 0;
    delay = started ? prog - (items.slice(0, Math.max(0, r.current)).reduce((a, x) => a + x.dur, 0) + inBlock) : 0;
  }
  const next = started && r.current + 1 < items.length ? items[r.current + 1] : null;
  const pace = started && !ended ? (Math.abs(delay) < 15 ? "NO TEMPO" : (delay > 0 ? "ATRASADO " : "ADIANTADO ") + mmss(Math.abs(delay))) : "—";
  const paceColor = Math.abs(delay) < 15 ? "var(--ok)" : delay > 0 ? "var(--red)" : "var(--warn)";
  // texto do "próximo": no modo HORÁRIO mostra a hora em que entra
  const nextTxt = next ? esc(next.title) + ` <span class="num mu">${hora && next.at ? "às " + next.at : next.dur ? mmss(next.dur) : "livre"}</span>` : "—";
  return { r, items, started, ended, cur, prog, inBlock, free, left, delay, next, pace, paceColor, hora, sc, wait, nextTxt };
}
// rótulo/número do quadro grande quando o programa não está rodando
function rdIdle(c) {
  if (c.ended) return { t: "PROGRAMA ENCERRADO", n: "--:--", s: "" };
  if (c.wait !== null && c.items.length) return { t: `COMEÇA ÀS ${c.items[0].at} · ${esc(c.items[0].title)}`, n: mmss(Math.abs(c.wait)), s: c.wait >= 0 ? "falta para começar" : "JÁ PASSOU DA HORA" };
  return { t: c.items.length ? `AGUARDANDO INÍCIO · ${c.items.length} bloco${c.items.length > 1 ? "s" : ""}` : "SEM ROTEIRO", n: "--:--", s: "" };
}
// abre o relógio numa janela separada (para compartilhar só ele na chamada/telão)
window.clockPopout = () => {
  const w = window.open(location.pathname + "#/relogio/janela", "rackdon_relogio", "popup,width=1100,height=640");
  if (!w) toast("O navegador bloqueou a janela. Permita pop-ups para este endereço e clique de novo.", "warn");
  else w.focus();
};
const soloListOn = () => { try { return localStorage.getItem("rd_soloList") !== "0"; } catch (e) { return true; } };
window.soloList = () => { try { localStorage.setItem("rd_soloList", soloListOn() ? "0" : "1"); } catch (e) { } render(); };
window.soloFull = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => { }); };
function vClock() {
  const solo = params[0] === "janela";
  const tela = params[0] === "tela" || solo;
  const d = new Date();
  const c = rdCalc();
  const { r, items, started, ended, cur, prog, free, left, next, hora, sc } = c;
  const idle = rdIdle(c);
  const st = free ? "" : cur ? (left < 0 ? "over" : left < 30 ? "soon" : "") : c.wait !== null && !ended && c.wait < 0 ? "over" : c.wait !== null && !ended && c.wait < 60 ? "soon" : "";
  const live = `<div class="clk">
    <div class="clk-now"><small>HORA</small><b class="num">${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}</b>${hora ? `<span class="clk-mode">🕐 POR HORÁRIO</span>` : ""}</div>
    <div class="clk-blk ${st}"><small>${cur ? "BLOCO " + (r.current + 1) + "/" + items.length + " · " + esc(cur.title) + (hora && cur.at ? " · " + cur.at : "") : idle.t}</small><b class="num${(cur ? mmss(left) : idle.n).length > 6 ? " long" : ""}">${cur ? mmss(left) : idle.n}</b><span>${cur ? (free ? "tempo no bloco (sem " + (hora ? "hora de fim" : "duração definida") + ")" : left < 0 ? "ESTOURADO" : hora ? "até " + (next ? next.at : r.end) : "restante no bloco") : idle.s}</span></div>
    <div class="clk-side"><div><small>NO AR HÁ</small><b class="num">${started ? mmss(prog) : "--:--"}</b></div><div><small>PRÓXIMO</small><b>${c.nextTxt}</b></div>
      <div><small>RITMO</small><b class="num" style="color:${c.paceColor}">${c.pace}</b></div></div></div>
    ${solo ? `<div class="row clkbtn solobar">${!started || ended ? `<button class="btn red" onclick="rd('start')">▶ INICIAR</button>` : `<button class="btn" onclick="rd('prev')">◀</button><button class="btn red" onclick="rd('next')">${next ? "PRÓXIMO ▶" : "■ ENCERRAR"}</button>`}${rdTimeBar(c, true)}<span class="spacer"></span><button class="btn ghost" onclick="soloList()">${soloListOn() ? "ESCONDER" : "MOSTRAR"} LISTA</button><button class="btn ghost" onclick="soloFull()">⛶ TELA CHEIA</button></div>` : `<div class="row clkbtn">${!started || ended ? `<button class="btn red big" onclick="rd('start')">▶ INICIAR PROGRAMA</button>` : `<button class="btn big" onclick="rd('prev')">◀ BLOCO ANTERIOR</button><button class="btn red big" style="flex:1" onclick="rd('next')">${next ? "PRÓXIMO BLOCO ▶ " + esc(next.title) : "■ ENCERRAR PROGRAMA"}</button>`}
      ${tela ? `<a class="btn ghost" href="#/relogio">SAIR DA TELA CHEIA</a>` : `<a class="btn ghost" href="#/relogio/tela">TELA CHEIA</a>`}<button class="btn" onclick="clockPopout()" title="Abre só o relógio numa janela separada, para compartilhar a tela dele e continuar usando o painel">⧉ DESTACAR</button></div>${rdTimeBar(c) ? `<div class="row clktime">${rdTimeBar(c)}</div>` : ""}`}
    ${solo && !soloListOn() ? "" : `<div class="rdlist">${items.map((x, i) => { const st = i < r.current ? "done" : i === r.current && !ended ? "cur" : ""; const lg = (r.log || []).filter(l => l.index === i).pop();
      let late = "";
      if (lg && sc) { const dl = (new Date(lg.at) - sc.at[i]) / 1000; if (Math.abs(dl) >= 15) late = ` <b style="color:${dl > 0 ? "var(--red)" : "var(--warn)"}">${dl > 0 ? "+" : "−"}${mmss(Math.abs(dl))}</b>`; }
      return `<div class="${st}"><span class="num">${i + 1}</span><b>${esc(x.title)}</b><span class="num mu">${hora ? (x.at || "--:--") + (x.dur ? " · " + mmss(x.dur) : "") : x.dur ? mmss(x.dur) : "livre"}</span><span class="mu xs">${lg ? "início " + tm(lg.at) + late : ""}</span></div>`; }).join("") || `<div class="mu">Monte o roteiro abaixo.</div>`}</div>`}`;
  if (tela) { $("#view").innerHTML = live; return; }
  if (staticRendered !== "clk") {
    staticRendered = "clk";
    rdMode = r.mode === "hora" ? "hora" : ""; rdEnd = r.end || "";
    rdEdit = items.length ? items.map((x, i) => Object.assign({}, x, { _o: i })) : [{ title: "ABERTURA", dur: 120 }, { title: "BLOCO 1", dur: 900 }, { title: "INTERVALO", dur: 300 }].map(x => Object.assign(x, { _o: -1 }));
    rdWarn = []; rdSrvSig = rdSig(r);
    $("#view").innerHTML = `<div id="clklive"></div><div class="card" style="margin-top:14px"><h2>ROTEIRO (RUNDOWN) DESTE JOB <span class="r">${isDirector() ? "" : `<button class="btn" onclick="rdCopy()" title="Copiar blocos e tempos do roteiro de um job anterior">⧉ COPIAR DE OUTRO DIA</button>`}<button class="btn" onclick="rdImport()" title="Montar o roteiro a partir de uma foto do roteiro impresso ou de um texto colado">📷 FOTO / TEXTO</button><button class="btn" onclick="rdAdd()">+ BLOCO</button><button class="btn red" onclick="rdSave()">SALVAR ROTEIRO</button></span></h2>
      <div class="row rdmode" id="rdmode"></div>
      <div class="hint" id="rdhint"></div>
      <div id="rdedit" style="margin-top:10px"></div></div>`;
    drawRd(true);
    if (!items.length) rdAuto(); // grava o roteiro sugerido para o INICIAR já funcionar
  }
  $("#clklive").innerHTML = live;
  rdSync(r);
  // marca NO AR no editor acompanha o PRÓXIMO (de qualquer aparelho)
  const onAir = started && !ended ? r.current : -1;
  document.querySelectorAll("#rdedit .rdrow").forEach((row, j) => row.classList.toggle("onair", onAir >= 0 && rdEdit[j] && rdEdit[j]._o === onAir));
}
function drawRd(skipSave) {
  if (!skipSave) rdAuto();
  const hora = rdMode === "hora";
  $("#rdmode").innerHTML = `<span class="mu sm" style="margin-right:4px">CONTAR POR</span><button class="btn ${hora ? "ghost" : "on"}" onclick="rdSetMode('')" title="Cada bloco tem uma duração (ex.: 15:00). O relógio conta a partir do INICIAR.">⏱ DURAÇÃO</button><button class="btn ${hora ? "on" : "ghost"}" onclick="rdSetMode('hora')" title="Cada bloco tem a hora do dia em que entra (ex.: 20:15). O relógio conta até a hora do próximo bloco.">🕐 HORA DO DIA</button>`;
  $("#rdhint").innerHTML = (hora
    ? `<b>HORA DO DIA:</b> cada bloco tem a hora em que entra (20:15, 2015 ou 20h15). <b>Ajusta sozinho:</b> arraste pelo ⠿ (ou ↑ ↓), mude uma duração, insira (＋) ou apague um bloco e os horários seguintes andam juntos. Mudar a hora de um bloco empurra os de depois. <b>📌 hora fixa</b>: o bloco não sai do horário (intervalo, link ao vivo); o bloco antes dele estica ou encolhe. Fim vazio = último bloco conta para cima.`
    : `<b>DURAÇÃO:</b> duração vazia = cronômetro livre (conta para cima). Arraste pelo ⠿ (ou ↑ ↓) para mudar a ordem; ＋ insere um bloco logo abaixo.`) +
    ` <b style="color:var(--ok)">Salva sozinho</b> a cada alteração — dá para mexer com o programa no ar: o bloco no ar continua o mesmo. Cada início de bloco vira um MARCADOR com o timecode dos gravadores (entra na EDL e nos relatórios). ${isDirector() ? "" : `Stream Deck: GET <code>http://${esc(location.hostname)}:${location.port || 80}/api/rundown/next</code> (também <code>start</code>, <code>prev</code>; mais tempo: <code>add?min=1</code>, <code>add?min=-1</code>, <code>left?min=5</code>).`}`;
  const durs = rdDurs(rdEdit, rdMode, rdEnd);
  const R = S.rundown || {}, live = R.current >= 0 && !valid(R.ended) ? R.current : -1;
  const n = rdEdit.length;
  $("#rdedit").innerHTML = rdEdit.map((x, i) => `<div class="row rdrow${x._o === live && live >= 0 ? " onair" : ""}">
      <span class="rdgrip" title="Arraste para mudar a ordem" onpointerdown="rdDrag(event,${i})">⠿</span><span class="num mu" style="width:22px">${i + 1}</span>
      ${hora ? `<input class="num" value="${esc(x.at || "")}" placeholder="HH:MM" style="width:80px" title="hora em que o bloco entra — os blocos de depois andam junto" onchange="rdSetAt(${i},this)"><button class="btn ghost pin${x.fix ? " on" : ""}${x.fix && x.fix !== x.at ? " off" : ""}" title="${x.fix ? `Hora fixa: ${x.fix}${x.fix !== x.at ? " (empurrado: não coube)" : ""}. Clique para soltar.` : "Fixar a hora deste bloco (intervalo, link ao vivo…)"}" onclick="rdPin(${i})" ${i === 0 ? "disabled" : ""}>📌</button>` : ""}
      <input value="${esc(x.title)}" style="flex:1;min-width:120px" onchange="rdEdit[${i}].title=this.value;rdAuto()"><span class="tag onair">NO AR</span>
      <input class="num" value="${durs[i] ? mmss(durs[i]) : ""}" placeholder="${hora && i < n - 1 ? "—" : "livre"}" style="width:80px" title="duração (min:seg ou h:mm:ss)${hora ? " — os blocos de depois andam junto" : " — vazio = cronômetro livre"}" onchange="rdSetDur(${i},this)">
      <button class="btn ghost" title="Subir" onclick="rdMoveTo(${i},${i - 1})" ${i === 0 ? "disabled" : ""}>↑</button><button class="btn ghost" title="Descer" onclick="rdMoveTo(${i},${i + 1})" ${i === n - 1 ? "disabled" : ""}>↓</button><button class="btn ghost" title="Inserir um bloco logo abaixo" onclick="rdInsert(${i})">＋</button><button class="btn ghost" title="Apagar o bloco" onclick="rdDel(${i})">✕</button></div>`).join("") +
    (hora ? `<div class="row" style="margin-bottom:6px"><span class="rdgrip" style="visibility:hidden">⠿</span><span class="num mu" style="width:22px">■</span><input class="num" value="${esc(rdEnd)}" placeholder="HH:MM" style="width:80px" title="hora do fim do programa (opcional)" onchange="rdSetEnd(this)"><span class="mu sm">FIM DO PROGRAMA <i>(opcional)</i></span></div>` : "") +
    (rdWarn.length ? `<div class="rdwarn">${rdWarn.map(esc).join("<br>")}</div>` : "") +
    `<div class="mu sm">Total planejado: <b class="num">${mmss(durs.reduce((a, x) => a + x, 0))}</b>${hora && rdEdit.length && rdEdit[0].at ? ` · das <b class="num">${esc(rdEdit[0].at)}</b>${rdEnd ? ` às <b class="num">${esc(rdEnd)}</b>` : ""}` : ""}</div>`;
}
const nextFive = () => { const d = new Date(Date.now() + 5 * 60000); return clkFmt(Math.ceil((d.getHours() * 3600 + d.getMinutes() * 60) / 300) * 300); };
// muda a lista (ordem, durações, blocos novos/apagados) e refaz os horários
function rdChain(fn, pin = -1) {
  const hora = rdMode === "hora";
  const durs = rdDurs(rdEdit, rdMode, rdEnd), start = hora && rdEdit.length ? rdEdit[0].at : "";
  if (hora) durs.forEach((d, i) => { if (!d && i < durs.length - 1) durs[i] = 300; });
  fn(rdEdit, durs);
  if (hora) {
    durs.forEach((d, i) => { if (!d && i < durs.length - 1) durs[i] = 300; }); // bloco no meio sem tempo: 5 min
    rdEnd = rdEdit.length ? rdRetime(rdEdit, start || nextFive(), durs, pin) : "";
    rdWarn.forEach(w => toast(esc(w), "warn"));
  } else { rdWarn = []; rdEdit.forEach((x, i) => { x.dur = durs[i] || 0; }); }
  drawRd();
}
window.rdSetMode = m => {
  if (m === rdMode) return;
  if (m === "hora") { // duração → horário: começa no horário que já tinha ou nos próximos 5 minutos
    const durs = rdEdit.map(x => x.dur || 0);
    const start = rdEdit.length && parseAt(rdEdit[0].at) || nextFive();
    rdEdit.forEach(x => { x.fix = ""; });
    rdEnd = rdRetime(rdEdit, start, durs);
  } else { // horário → duração: guarda as durações calculadas
    const durs = rdDurs(rdEdit, rdMode, rdEnd);
    rdEdit.forEach((x, i) => { x.dur = durs[i]; });
    rdWarn = [];
  }
  rdMode = m; drawRd();
};
// hora de um bloco: o 1º leva o programa inteiro; os outros empurram os de depois
window.rdSetAt = (i, el) => {
  const v = parseAt(el.value);
  if (!v) { toast("Hora inválida. Use HH:MM (ex.: 20:15).", "warn"); el.value = rdEdit[i].at || ""; return; }
  const durs = rdDurs(rdEdit, rdMode, rdEnd);
  durs.forEach((d, j) => { if (!d && j < durs.length - 1) durs[j] = 300; });
  if (i === 0) rdEnd = rdRetime(rdEdit, v, durs);
  else { rdEdit[i].at = v; if (rdEdit[i].fix) rdEdit[i].fix = v; rdEnd = rdRetime(rdEdit, rdEdit[0].at, durs, i); }
  rdWarn.forEach(w => toast(esc(w), "warn"));
  drawRd();
};
window.rdSetDur = (i, el) => {
  const v = String(el.value).trim() ? parseDur(el.value) : 0;
  if (!(v >= 0) || (rdMode === "hora" && !v && i < rdEdit.length - 1)) { toast("Duração inválida. Use min:seg (ex.: 12:30).", "warn"); drawRd(true); return; }
  rdChain((it, d) => { d[i] = v; });
  const real = rdDurs(rdEdit, rdMode, rdEnd)[i], nx = rdEdit[i + 1];
  if (rdMode === "hora" && nx && nx.fix && real !== v) toast(`${esc(rdEdit[i].title)} vai até o 📌 ${esc(nx.title)} (${esc(nx.at)}), então a duração dele segue esse horário fixo. Para mudar, solte o 📌 ou mude a hora do ${esc(nx.title)}.`, "warn");
};
window.rdSetEnd = el => {
  const v = parseAt(el.value);
  if (v === null) { toast("Hora inválida. Use HH:MM (ex.: 22:30).", "warn"); el.value = rdEnd; return; }
  rdEnd = v; drawRd();
};
window.rdPin = i => { const x = rdEdit[i]; x.fix = x.fix ? "" : x.at; if (!x.fix) rdChain(() => { }); else drawRd(); };
window.rdInsert = i => rdChain((it, d) => { it.splice(i + 1, 0, { title: "NOVO BLOCO", dur: 300, _o: -1 }); d.splice(i + 1, 0, 300); });
window.rdAdd = () => rdChain((it, d) => { it.push({ title: "NOVO BLOCO", dur: 300, _o: -1 }); d.push(rdMode === "hora" && !rdEnd ? 0 : 300); });
window.rdDel = i => rdChain((it, d) => { it.splice(i, 1); d.splice(i, 1); });
window.rdMoveTo = (from, to) => {
  if (to < 0 || to >= rdEdit.length || to === from) return;
  rdChain((it, d) => { it.splice(to, 0, it.splice(from, 1)[0]); d.splice(to, 0, d.splice(from, 1)[0]); });
};
// arrastar pelo ⠿ (mouse ou dedo): as outras linhas abrem espaço enquanto arrasta
window.rdDrag = (ev, i) => {
  ev.preventDefault();
  const rows = [...document.querySelectorAll("#rdedit .rdrow")], row = rows[i];
  if (!row || rows.length < 2) return;
  const mids = rows.map(r => { const b = r.getBoundingClientRect(); return b.top + b.height / 2; });
  const step = rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top;
  const y0 = ev.clientY; let to = i;
  row.classList.add("dragging");
  const move = e => {
    const dy = e.clientY - y0;
    row.style.transform = `translateY(${dy}px)`;
    const y = mids[i] + dy;
    to = Math.max(0, Math.min(rows.length - 1, mids.filter((m, j) => j !== i && m < y).length));
    rows.forEach((r, j) => { if (j === i) return; r.style.transform = i < to && j > i && j <= to ? `translateY(${-step}px)` : to < i && j >= to && j < i ? `translateY(${step}px)` : ""; });
  };
  const up = () => {
    document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up);
    rows.forEach(r => { r.style.transform = ""; }); row.classList.remove("dragging");
    rdMoveTo(i, to);
  };
  document.addEventListener("pointermove", move); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
};
window.drawRd = drawRd;

// ---- quadro do relógio na tela PAINEL (liga/desliga em cada aparelho) ----
const painelClockOn = () => { try { return localStorage.getItem("rd_painelClock") !== "0"; } catch (e) { return true; } };
window.painelClockSet = on => { try { localStorage.setItem("rd_painelClock", on ? "1" : "0"); } catch (e) { } render(); };
function miniClockBody() {
  const d = new Date();
  const c = rdCalc();
  const { items, started, ended, cur, prog, free, left, next, pace, paceColor, r, hora } = c;
  const idle = rdIdle(c);
  const st = free ? "" : cur ? (left < 0 ? "over" : left < 30 ? "soon" : "") : c.wait !== null && !ended && c.wait < 0 ? "over" : c.wait !== null && !ended && c.wait < 60 ? "soon" : "";
  const total = cur && !free ? (hora ? (c.sc && (r.current + 1 < items.length ? c.sc.at[r.current + 1] : c.sc.end) - c.sc.at[r.current]) / 1000 : cur.dur) : 0;
  const pct = total > 0 ? Math.min(100, Math.max(0, (1 - left / total) * 100)) : 0;
  const title = cur ? `BLOCO ${r.current + 1}/${items.length} · ${esc(cur.title)}${hora && cur.at ? " · " + cur.at : ""}` : idle.t;
  return `<div class="mclk">
    <div class="mclk-now"><small>HORA</small><b class="num">${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}</b></div>
    <div class="mclk-blk ${st}"><small>${title}</small><b class="num">${cur ? mmss(left) : idle.n}</b><span>${cur ? (free ? "tempo no bloco" : left < 0 ? "ESTOURADO" : hora ? "até " + (next ? next.at : r.end) : "restante") : idle.s}</span>${total > 0 ? `<i class="mclk-bar"><i style="width:${pct}%"></i></i>` : ""}</div>
  </div>
  <div class="mclk-info"><span><small>NO AR HÁ</small><b class="num">${started ? mmss(prog) : "--:--"}</b></span><span><small>RITMO</small><b class="num" style="color:${started && !ended ? paceColor : "inherit"}">${pace}</b></span><span class="mclk-next"><small>PRÓXIMO</small><b>${c.nextTxt}</b></span></div>
  <div class="row" style="margin-top:8px">${!started || ended ? (items.length ? `<button class="btn red" onclick="api('POST','/api/rundown/start').catch(e=>toast(esc(e.message),'warn'))">▶ INICIAR PROGRAMA</button>` : `<a class="btn" href="#/relogio">MONTAR ROTEIRO</a>`) : `<button class="btn" onclick="rd('prev')" title="Bloco anterior">◀</button><button class="btn red" style="flex:1" onclick="rd('next')">${next ? "PRÓXIMO ▶ " + esc(next.title) : "■ ENCERRAR PROGRAMA"}</button>`}</div>`;
}
function miniClock() {
  if (!painelClockOn()) return "";
  return `<h2 style="margin-top:18px">RELÓGIO · ROTEIRO <span class="r"><button class="btn ghost" onclick="clockPopout()" title="Abrir só o relógio numa janela separada (para compartilhar a tela)">⧉ DESTACAR</button><a class="btn ghost" href="#/relogio">ABRIR</a><button class="btn ghost" title="Esconder o relógio neste aparelho" onclick="painelClockSet(false)">✕</button></span></h2>
    <div class="card" id="mclk">${miniClockBody()}</div>`;
}
// atualiza só o quadro a cada meio segundo (sem redesenhar a tela inteira)
setInterval(() => { if (view === "painel") { const el = document.getElementById("mclk"); if (el && !pointerDown) el.innerHTML = miniClockBody(); } }, 500);
// copiar o roteiro de um job anterior (mesmo evento em vários dias)
window.rdCopy = async () => {
  let L;
  try { L = await api("GET", "/api/rundowns"); } catch (e) { toast(esc(e.message), "crit"); return; }
  if (!L.length) { toast("Nenhum job anterior com roteiro para copiar.", "warn"); return; }
  const b = modal("COPIAR ROTEIRO DE OUTRO DIA", `<div class="hint" style="margin:0 0 10px">Copia só os <b>blocos e tempos</b>. Depois é só ajustar o que mudou — salva sozinho.</div>
    <input id="rcq" placeholder="Buscar por job, cliente ou local…" style="width:100%;margin-bottom:10px">
    <div id="rcl" class="rclist"></div>`);
  const draw = q => {
    q = (q || "").toLowerCase();
    $("#rcl", b).innerHTML = L.map((r, i) => ({ r, i })).filter(({ r }) => !q || [r.jobName, r.client, r.venue].join(" ").toLowerCase().includes(q)).map(({ r, i }) => `
      <div class="rcitem"><div class="rch"><b>${esc(r.jobName)}</b><span class="mu sm">${esc(dt(r.opened))}${r.client ? " · " + esc(r.client) : ""}${r.venue ? " · " + esc(r.venue) : ""}</span></div>
        <div class="mu sm">${r.items.length} bloco${r.items.length > 1 ? "s" : ""}${r.total ? " · " + hms(r.total) + " planejados" : ""}${r.mode === "hora" ? ` · 🕐 por horário, das ${esc(r.items[0].at || "")}${r.end ? " às " + esc(r.end) : ""}` : ""}</div>
        <div class="rcprev">${r.items.slice(0, 8).map(x => `<span>${r.mode === "hora" && x.at ? `<i>${esc(x.at)}</i> ` : ""}${esc(x.title)}${x.dur ? ` <i>${hms(x.dur)}</i>` : ""}</span>`).join("")}${r.items.length > 8 ? `<span class="mu">+${r.items.length - 8}</span>` : ""}</div>
        <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn" onclick="rdCopyApply(${i},'add')">+ ADICIONAR NO FIM</button><button class="btn red" onclick="rdCopyApply(${i},'replace')">⧉ USAR ESTE ROTEIRO</button></div></div>`).join("") || `<div class="empty">Nada encontrado.</div>`;
  };
  $("#rcq", b).oninput = e => draw(e.target.value);
  draw("");
  window.rdCopyApply = (i, how) => { const P = L[i]; rdApply(P.items, P.mode, P.end, how, `de ${esc(P.jobName)}`); };
};
// usa uma lista de blocos (de outro dia, de uma foto ou de um texto): troca o roteiro ou adiciona no fim
async function rdApply(items, mode, end, how, label) {
  const src = items.map(x => ({ title: x.title, dur: x.dur || 0, at: x.at || "", fix: x.fix || "", _o: -1 }));
  const r = S.rundown || {}, running = r.current >= 0 && !valid(r.ended);
  const has = (rdEdit || []).filter(x => x.title.trim()).length;
  closeModal();
  if (how === "replace" && (has || running)) {
    const ok = await confirmBox("TROCAR O ROTEIRO", `Trocar o roteiro atual (${has} bloco${has === 1 ? "" : "s"}) pelo ${label} (${src.length} blocos)?${running ? `<br><br><b style="color:var(--warn)">O programa está rodando.</b> O relógio continua; só a lista de blocos muda.` : ""}`, "TROCAR");
    if (!ok) return;
  }
  if (how === "add") {
    // os blocos novos entram no fim, no modo que este roteiro já usa
    if (rdMode === "hora") {
      const durs = [...rdDurs(rdEdit, rdMode, rdEnd), ...src.map(x => x.dur || 0)], start = rdEdit.length && rdEdit[0].at ? rdEdit[0].at : (src[0].at || nextFive());
      if (rdEdit.length && !durs[rdEdit.length - 1]) durs[rdEdit.length - 1] = 300; // último bloco sem fim: 5 min até o primeiro novo
      rdEdit = [...rdEdit, ...src];
      rdEnd = rdRetime(rdEdit, start, durs);
    } else rdEdit = [...rdEdit, ...src];
  } else { rdEdit = src; rdMode = mode === "hora" ? "hora" : ""; rdEnd = mode === "hora" ? end || "" : ""; }
  drawRd();
  await rdSave(true);
  toast(`Roteiro ${label} ${how === "add" ? "adicionado no fim" : "aplicado"}: ${src.length} blocos.`, "ok");
}

// ---- montar o roteiro por FOTO (IA) ou por TEXTO colado ----
const hhmm = v => { const t = parseAt(v); return t || ""; };
const durOf = v => { v = String(v || "").trim(); if (!v) return 0; const m = /^(\d+)\s*(?:min|minutos?|m|')$/i.exec(v); if (m) return +m[1] * 60; return /^\d{1,2}(:\d{2}){1,2}$/.test(v) ? parseDur(v) : 0; };
// junta horas e durações: no modo HORÁRIO, bloco sem hora entra logo depois do anterior
function rdNormalize(blocks, mode, end) {
  let items = blocks.map(b => ({ title: String(b.title || "").trim(), at: hhmm(b.at), dur: durOf(b.dur) })).filter(x => x.title);
  const withAt = items.filter(x => x.at).length;
  if (mode === "hora" && withAt === 0) mode = "";
  if (mode === "hora") {
    for (let i = 0; i < items.length; i++) if (!items[i].at) { const p = items[i - 1]; items[i].at = p && clkSec(p.at) !== null ? clkFmt(clkSec(p.at) + (p.dur || 300)) : ""; }
    items = items.filter(x => x.at);
    const last = items[items.length - 1];
    if (!end && last && last.dur) end = clkFmt(clkSec(last.at) + last.dur);
  }
  return { items, mode: mode === "hora" ? "hora" : "", end: mode === "hora" ? hhmm(end) : "" };
}
// lê texto colado: "20:00 ABERTURA", "ABERTURA 2:00", "1. ABERTURA - 10 min", colunas do Excel…
window.parseRundownText = txt => {
  const TIME = /^(\d{1,2})[:hH.](\d{2})(?::(\d{2}))?(?=\s|$|[-–|;,])/;
  const rows = String(txt || "").replace(/\t/g, "  ").split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
    let line = l, lead = "", dur = "";
    let m = TIME.exec(line);
    if (m) { lead = m[0]; line = line.slice(m[0].length); }
    else line = line.replace(/^(?:[-•*·▪►>]+|\d{1,3}\s*[.)ºª°\-–]|\d{1,3}\s+(?=[A-Za-zÀ-ú]))\s*/, "");
    if (!lead) { m = TIME.exec(line); if (m) { lead = m[0]; line = line.slice(m[0].length); } }
    // duração: o último "m:ss"/"h:mm:ss" ou "10 min" / 10' da linha
    const d1 = line.match(/(\d{1,2}(?::\d{2}){1,2})(?!.*\d{1,2}:\d{2})/), d2 = line.match(/(\d+)\s*(?:min(?:utos?)?\b|')/i);
    if (d1) { dur = d1[1]; line = line.replace(d1[0], " "); } else if (d2) { dur = d2[1] + " min"; line = line.replace(d2[0], " "); }
    const title = line.replace(/\s{2,}/g, " ").replace(/^[\s\-–|:;,.]+|[\s\-–|:;,.]+$/g, "").trim();
    return { title, lead, dur };
  });
  // hora do dia se a maioria das linhas começa com um horário que só cresce
  const leads = rows.filter(r => r.lead).map(r => clkSec(hhmm(r.lead)));
  const growing = leads.length >= 2 && leads.every((t, i) => i === 0 || t >= leads[i - 1] || leads[i - 1] - t > 12 * 3600);
  const hora = leads.length >= Math.max(2, rows.length * 0.5) && growing;
  const first = rows.findIndex(r => r.lead || r.dur);
  const blocks = rows.filter((r, i) => i >= first || first < 0).map(r => hora ? { title: r.title, at: r.lead, dur: r.dur } : { title: r.title, at: "", dur: r.dur || r.lead });
  return rdNormalize(blocks, hora ? "hora" : "", "");
};
// reduz a foto antes de mandar (mais rápida e mais barata)
async function shrinkPhoto(file) {
  const max = 2000;
  try {
    const img = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.85);
  } catch (e) {
    return await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); });
  }
}
let rdImp = null;
function rdImpPreview(R, note) {
  rdImp = R;
  const box = $("#rdimp"); if (!box) return;
  if (!R.items.length) { box.innerHTML = `<div class="rdwarn">Nenhum bloco encontrado.${note ? " " + esc(note) : ""}</div>`; return; }
  box.innerHTML = `<div class="mu sm" style="margin:10px 0 6px">CONFIRA · ${R.items.length} bloco${R.items.length > 1 ? "s" : ""} · ${R.mode === "hora" ? `🕐 por hora do dia${R.end ? `, fim ${esc(R.end)}` : ""}` : "⏱ por duração"}</div>
    ${note ? `<div class="rdwarn">${esc(note)}</div>` : ""}
    <div class="rclist" style="max-height:38vh">${R.items.map((x, i) => `<div class="row improw"><span class="num mu">${i + 1}</span>${R.mode === "hora" ? `<b class="num">${esc(x.at)}</b>` : ""}<span style="flex:1">${esc(x.title)}</span><span class="num mu">${x.dur ? mmss(x.dur) : R.mode === "hora" ? "" : "livre"}</span></div>`).join("")}</div>
    <div class="mu sm" style="margin-top:6px">Depois de usar, dá para corrigir qualquer bloco no editor (salva sozinho).</div>
    <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" onclick="rdApply(rdImp.items,rdImp.mode,rdImp.end,'add','importado')">+ ADICIONAR NO FIM</button><button class="btn red" onclick="rdApply(rdImp.items,rdImp.mode,rdImp.end,'replace','importado')">✓ USAR ESTE ROTEIRO</button></div>`;
}
window.rdImport = () => {
  const ai = WHO.aiPhoto;
  const b = modal("MONTAR ROTEIRO POR FOTO OU TEXTO", `
    ${ai ? `<div class="row"><label class="btn red big" style="cursor:pointer">📷 TIRAR OU ESCOLHER FOTO<input type="file" accept="image/*" hidden onchange="rdPhoto(this.files[0])"></label><span class="mu sm">Foto do roteiro impresso, bem reta e com boa luz. A IA lê os blocos, horários e durações.</span></div>`
      : `<div class="hint" style="margin:0">📷 <b>Foto com IA:</b> configure a CHAVE DA API em CONFIGURAÇÃO → ROTEIRO POR FOTO. Enquanto isso, use o texto abaixo.</div>`}
    <div class="mu sm" style="margin:14px 0 6px">${ai ? "OU " : ""}COLE O TEXTO DO ROTEIRO — sem internet. Dica: no iPhone, abra a foto e toque em <b>Texto ao Vivo</b>; no Android, use o <b>Google Lens</b> → Copiar texto. Também serve texto do WhatsApp, Word ou Excel.</div>
    <textarea id="rdtxt" rows="7" style="width:100%" placeholder="20:00 ABERTURA&#10;20:10 PAINEL 1&#10;20:40 INTERVALO&#10;&#10;ou&#10;&#10;ABERTURA 10:00&#10;PAINEL 1 30 min"></textarea>
    <div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn" onclick="rdText()">MONTAR A PARTIR DO TEXTO</button></div>
    <div id="rdimp"></div>`);
  setTimeout(() => $("#rdtxt", b)?.focus(), 50);
};
window.rdText = () => rdImpPreview(parseRundownText($("#rdtxt").value));
window.rdPhoto = async file => {
  if (!file) return;
  const box = $("#rdimp");
  box.innerHTML = `<div class="row" style="margin-top:12px"><span class="spin"></span><span class="mu">Lendo a foto… (uns 10 a 40 segundos)</span></div>`;
  try {
    const img = await shrinkPhoto(file);
    const res = await api("POST", "/api/rundown/photo", { image: img });
    rdImpPreview(rdNormalize(res.blocks || [], res.mode, res.end), res.note);
  } catch (e) { box.innerHTML = `<div class="rdwarn">${esc(e.message)}</div>`; }
};
window.parseDur = v => { const p = String(v).split(":").map(Number); return p.reduce((a, x) => a * 60 + (x || 0), 0); };
// remap: de onde veio cada bloco (para o bloco NO AR continuar o mesmo quando a ordem muda)
window.rdSave = async (quiet) => {
  const keep = (rdEdit || []).filter(x => x.title.trim());
  const items = keep.map(x => ({ title: x.title, dur: x.dur || 0, at: x.at || "", fix: x.fix || "" }));
  const remap = keep.map(x => x._o ?? -1);
  rdSaving = true;
  try {
    await api("PUT", "/api/rundown", { mode: rdMode, end: rdEnd, items, remap });
    (rdEdit || []).forEach(x => { x._o = -1; }); keep.forEach((x, i) => { x._o = i; });
    if (!quiet) toast("Roteiro salvo.", "ok");
  } catch (e) { toast(esc(e.message), "crit"); } finally { rdSaving = false; }
};
let rdT = 0, rdSaving = false, rdSrvSig = null;
function rdAuto() { clearTimeout(rdT); rdT = setTimeout(() => { rdT = 0; rdSave(true); }, 400); }
const rdSig = r => JSON.stringify([r.mode || "", r.end || "", (r.items || []).map(x => [x.title, x.dur, x.at || "", x.fix || ""])]);
// o roteiro mudou no servidor (+/− tempo, diretor, outro aparelho): o editor acompanha,
// a não ser que alguém esteja digitando nele aqui (aí espera e confere de novo)
function rdSync(r) {
  const sig = rdSig(r);
  if (sig === rdSrvSig || !rdEdit || !$("#rdedit")) return;
  const a = document.activeElement;
  if (rdT || rdSaving || (a && a.closest && a.closest("#rdedit,#rdmode"))) return;
  rdSrvSig = sig;
  rdMode = r.mode === "hora" ? "hora" : ""; rdEnd = r.end || "";
  rdEdit = (r.items || []).map((x, i) => Object.assign({}, x, { _o: i }));
  rdWarn = [];
  drawRd(true);
}
// +/− tempo no bloco no ar e DEFINIR quanto falta (também cronômetro avulso)
const rdIsDefault = it => it.length === 3 && it[0].title === "ABERTURA" && it[0].dur === 120 && !it[0].at && it[1].title === "BLOCO 1" && it[1].dur === 900 && !it[1].at && it[2].title === "INTERVALO" && it[2].dur === 300 && !it[2].at;
function rdTimeBar(c, solo) {
  const run = c.cur && !c.ended;
  if (!run) return !c.started || c.ended ? (!c.items.length || rdIsDefault(c.items) ? `<button class="btn" onclick="rdLeftBox()" title="Contagem regressiva avulsa, sem roteiro">⏱ CRONÔMETRO</button>` : "") : "";
  return `${solo ? "" : `<span class="mu sm">TEMPO DO BLOCO</span>`}<button class="btn" onclick="rdTime('add',-60)" title="Tirar 1 minuto do bloco no ar">−1${solo ? "" : " MIN"}</button><button class="btn" onclick="rdTime('add',60)" title="Dar mais 1 minuto ao bloco no ar">+1${solo ? "" : " MIN"}</button><button class="btn" onclick="rdTime('add',300)" title="Dar mais 5 minutos ao bloco no ar">+5${solo ? "" : " MIN"}</button><button class="btn" onclick="rdLeftBox()" title="Definir quanto falta no bloco no ar">⏱ DEFINIR${solo ? "" : " TEMPO"}</button>`;
}
window.rdTime = async (a, sec) => {
  try {
    const res = await api("POST", `/api/rundown/${a}?sec=${Math.round(sec)}`);
    if (res && res.note) toast(esc(res.note), "warn");
  } catch (e) { toast(esc(e.message), "warn"); }
};
// "7" = 7 minutos · "2:30" = 2min30 · "1:00:00" = 1 hora
const rdParseLeft = v => {
  v = String(v).trim().replace(",", ".");
  if (!v) return null;
  if (v.includes(":")) { const p = v.split(":").map(Number); return p.some(isNaN) ? null : p.reduce((a, x) => a * 60 + x, 0); }
  const m = parseFloat(v); return isNaN(m) ? null : Math.round(m * 60);
};
window.rdLeftBox = () => {
  const c = rdCalc(), run = c.cur && !c.ended;
  const b = modal(run ? "DEFINIR TEMPO DO BLOCO" : "CRONÔMETRO", `
    <div class="mu sm">${run ? `Quanto falta no bloco <b>${esc(c.cur.title)}</b>. ${c.hora ? "Os horários dos blocos seguintes andam juntos (os 📌 ficam)." : "O ritmo do programa leva isso em conta."}` : "Contagem regressiva avulsa, sem roteiro."}</div>
    <div class="row lftq" style="margin-top:12px">${[1, 2, 3, 5, 10, 15, 20, 30].map(m => `<button class="btn" data-s="${m * 60}">${m} MIN</button>`).join("")}</div>
    <div class="row" style="margin-top:12px"><input id="lftv" inputmode="decimal" autocomplete="off" placeholder="ex.: 7 ou 2:30" style="width:150px"><button class="btn red" id="lftgo">DEFINIR</button><span class="mu sm">minutos, ou minutos:segundos</span></div>`);
  const go = async s => {
    if (s === null || s <= 0) { toast("Digite os minutos (ex.: 7) ou minutos:segundos (ex.: 2:30).", "warn"); return; }
    closeModal(); await rdTime("left", s);
  };
  b.querySelectorAll(".lftq button").forEach(x => x.onclick = () => go(+x.dataset.s));
  $("#lftgo", b).onclick = () => go(rdParseLeft($("#lftv", b).value));
  $("#lftv", b).onkeydown = e => { if (e.key === "Enter") go(rdParseLeft(e.target.value)); };
  setTimeout(() => $("#lftv", b)?.focus(), 50);
};
window.rd = async a => {
  try {
    if (a === "start" && rdEdit && rdEdit.length) await rdSave(true); // o que está na tela é o que vale
    await api("POST", "/api/rundown/" + a);
  } catch (e) { toast(esc(e.message), "warn"); }
};
setInterval(() => { if (view === "relogio" && !pointerDown) render(); }, 500);

// ---------------- PÓS-PRODUÇÃO ----------------
let posJobs = null;
async function vPos() {
  if (staticRendered !== "pos") {
    staticRendered = "pos";
    posJobs = await api("GET", "/api/jobs").catch(() => []);
    const atems = devs("atem"), decks = recorders();
    const pairDeck = (S.pairs || [])[0]?.primary || decks[0]?.id || "";
    $("#view").innerHTML = `<div class="cfg">
    <div class="card wide"><h2>MARCADORES DO OPERADOR <span class="mu xs" style="letter-spacing:.04em">clique ou use as teclas 1–9 nesta tela · grava o timecode de todos os HyperDecks no instante</span></h2>
      <div class="mk">${(S.markerPresets || []).map((p, i) => `<button class="mkb" onclick="mark('${jsq(p)}')"><small>${i < 9 ? i + 1 : ""}</small>${esc(p)}</button>`).join("")}</div>
      <div class="row" style="margin-top:10px"><input id="mkl" placeholder="marcador livre (ex.: ENTREVISTA TÉCNICO)" style="flex:1"><input id="mkn" placeholder="observação (opcional)" style="flex:1"><button class="btn red big" onclick="mark($('#mkl').value,$('#mkn').value);$('#mkl').value='';$('#mkn').value=''">● MARCAR</button></div>
      <div id="tcbar" class="tcbar"></div>
      <div class="hint" style="margin-top:8px"><b>Stream Deck / Companion:</b> módulo <i>Generic HTTP</i> → ação GET em <code>http://${esc(location.hostname)}:${location.port || 80}/api/marker?label=GOL</code> (troque GOL pelo texto do botão). Cada toque vira um marcador com TC.</div>
      <h2 style="margin-top:14px">MARCADORES DESTE JOB</h2><div id="mklist" class="feed card" style="padding:4px 10px"></div></div>

    <div class="card"><h2>EDL DO CORTE (DaVinci / Premiere / Avid)</h2>
      <div class="hint">Gera uma EDL CMX 3600 com cada corte do PROGRAM e o timecode do gravador de referência. Com as câmeras gravadas em ISO no mesmo TC, o editor recebe o corte do diretor pronto para conformar. Marcadores entram como comentários <code>LOC</code>.</div>
      <div class="form" style="margin-top:10px">
        <label>JOB<select id="ej">${posJobs.map(j => `<option value="${j.id}">${esc(j.name)} · ${dt(j.opened).slice(0, 16)}</option>`).join("")}</select></label>
        <label>ATEM<select id="ea">${atems.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select></label>
        <label>M/E<select id="em">${[0, 1, 2, 3].map(i => `<option value="${i}">M/E ${i + 1}</option>`).join("")}</select></label>
        <label>TC DE REFERÊNCIA<select id="ed">${decks.map(d => `<option value="${d.id}" ${d.id === pairDeck ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select></label></div>
      <div class="row" style="margin-top:12px"><button class="btn red" onclick="edl()">BAIXAR EDL</button><a class="btn" id="mkcsv" href="#">MARCADORES (CSV)</a><span id="edlinfo" class="mu sm"></span></div>
      <div class="hint" style="margin-top:8px">Precisão típica de 1–2 frames (o TC é interpolado entre leituras). O gravador de referência precisa estar em REC durante o trecho; trechos sem REC ficam fora da EDL.</div></div>

    <div class="card"><h2>CLIPES GRAVADOS POR CARTÃO</h2>
      <div class="row"><select id="cd" style="flex:1">${devs("hyperdeck").map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select><button class="btn red" onclick="loadClips()">LER CLIPES</button><button class="btn" onclick="clipsCSV()">CSV DE TODOS</button></div>
      <div id="clips" style="margin-top:10px"><div class="empty">Escolha um gravador e clique em LER CLIPES.</div></div></div>
    </div>`;
    $("#ej").onchange = () => { $("#mkcsv").href = `/api/jobs/${$("#ej").value}/markers.csv`; };
    $("#ej").onchange();
  }
  posLive();
}
function posLive() {
  const bar = $("#tcbar"); if (!bar) return;
  bar.innerHTML = recorders().filter(d => d.online && d.deck).map(d => `<div class="${d.deck.transport === "record" ? "rec" : ""}"><small>${esc(d.name.replace(/^HyperDeck\s*-\s*/i, ""))}</small><b class="num">${esc(d.deck.tc || "--")}</b></div>`).join("");
  const ml = EV.filter(e => e.type === "MARCADOR").slice(0, 40);
  $("#mklist").innerHTML = ml.map(e => `<div class="ev warn"><span class="t">${tm(e.at)}</span><span><b>${esc(e.data?.label || "MARCADOR")}</b>${e.origin ? " " + originTag(e.origin) : ""}<br><span class="sm">${esc(e.msg)}</span></span></div>`).join("") || `<div class="empty" style="margin:8px 0">Nenhum marcador ainda.</div>`;
}
window.mark = async (label, note = "") => {
  try { const r = await api("POST", "/api/marker", { label, note }); toast("◆ " + esc(r.msg), "ok"); } catch (e) { toast(esc(e.message), "crit"); }
};
document.addEventListener("keydown", e => {
  if (view !== "pos" || e.target.matches("input,textarea,select") || e.ctrlKey || e.metaKey || e.altKey) return;
  const n = +e.key; const p = S?.markerPresets || [];
  if (n >= 1 && n <= 9 && p[n - 1]) { e.preventDefault(); mark(p[n - 1]); }
});
window.edl = async () => {
  const q = `atem=${$("#ea").value}&me=${$("#em").value}&deck=${$("#ed").value}`, j = $("#ej").value;
  try {
    const c = await api("GET", `/api/jobs/${j}/edl?${q}&check=1`);
    $("#edlinfo").textContent = `${c.events} eventos de corte`;
    if (!c.events) { toast("Nenhum corte com o gravador de referência em REC nesse job/M-E.", "warn"); return; }
    location.href = `/api/jobs/${j}/edl?${q}`;
  } catch (e) { toast(esc(e.message), "crit"); }
};
let lastClips = {};
window.loadClips = async () => {
  const id = $("#cd").value; $("#clips").innerHTML = `<div class="empty">Lendo…</div>`;
  try {
    const r = await api("GET", `/api/decks/${id}/clips`); lastClips[id] = r;
    $("#clips").innerHTML = r.map(s => `<div class="mu xs" style="margin:8px 0 4px;letter-spacing:.1em"><b>SLOT ${s.slot}</b> · ${esc(s.volume || "")} · ${esc(mediaTxt(s.status))}${s.error ? ` · <span style="color:var(--red)">${esc(s.error)}</span>` : ""}</div>
      ${(s.clips || []).length ? `<table><thead><tr><th>#</th><th>CLIPE</th><th>FORMATO</th><th>DURAÇÃO</th></tr></thead><tbody>${s.clips.map(c => `<tr><td class="num">${c.id}</td><td><b>${esc(c.name)}</b></td><td class="mu sm">${esc([c.codec, c.format].filter(Boolean).join(" · "))}</td><td class="num">${esc(c.duration)}</td></tr>`).join("")}</tbody></table>` : `<div class="mu sm">sem clipes</div>`}`).join("");
  } catch (e) { $("#clips").innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
};
window.clipsCSV = async () => {
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [["gravador", "slot", "cartao", "id", "clipe", "codec", "formato", "duracao"].join(";")];
  for (const d of devs("hyperdeck").filter(x => x.online)) {
    const r = await api("GET", `/api/decks/${d.id}/clips`).catch(() => []);
    r.forEach(s => (s.clips || []).forEach(c => lines.push([d.name, s.slot, s.volume, c.id, c.name, c.codec, c.format, c.duration].map(q).join(";"))));
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv" }));
  a.download = "clipes_" + new Date().toISOString().slice(0, 10) + ".csv"; a.click();
};

// ---------------- CHECKLIST ----------------
function lastChecklist() { return EV.find(e => e.type === "CHECKLIST" && e.data?.items); }
function vChecklist() {
  const c = lastChecklist();
  const items = c?.data?.items || [];
  const groups = [...new Set(items.map(i => i.group))];
  const cls = !c ? "" : c.sev === "crit" ? "crit" : c.sev === "warn" ? "warn" : "ok";
  const ic = { ok: "✓", warn: "!", crit: "✕" };
  $("#view").innerHTML = `<div class="row ckbar" style="margin-bottom:12px;flex-wrap:nowrap"><button class="btn red big" style="white-space:nowrap" onclick="runCheck()">▶ RODAR CHECKLIST AGORA</button><span class="hint">Confere rede, mídia, REC, par principal/backup, rotas e AUX travados, FTB e stream. O resultado fica salvo no job e entra no relatório. Também pode ser agendado em CONFIGURAÇÃO → AGENDA.</span><span class="spacer"></span>${c ? `<button class="btn" onclick="window.print()">IMPRIMIR / PDF</button>` : ""}</div>
  ${c ? `<div class="ckv ${cls}"><b>${esc(c.data.verdict)}</b><span>${dt(c.at)} · ${items.length} itens · ${esc(c.origin || "")}</span></div>
    <div class="ckg">${groups.map(g => `<div class="card"><h2>${esc(g.toUpperCase())}</h2>${items.filter(i => i.group === g).sort((a, b) => rank[b.status === "ok" ? "info" : b.status] - rank[a.status === "ok" ? "info" : a.status]).map(i => `<div class="cki ${i.status}"><span class="ci">${ic[i.status]}</span><div><b>${esc(i.item)}</b><div class="mu sm">${esc(i.detail)}</div></div></div>`).join("")}</div>`).join("")}</div>`
    : `<div class="empty">Nenhum checklist neste job ainda. Rode antes de entrar no ar.</div>`}`;
}
window.runCheck = async () => { try { const r = await api("POST", "/api/checklist"); toast(esc(r.verdict), r.verdict.startsWith("PRONTO PARA") ? "ok" : r.verdict.startsWith("NÃO") ? "crit" : "warn"); setTimeout(render, 300); } catch (e) { toast(esc(e.message), "crit"); } };

// ---------------- SAÚDE ----------------
let HEALTH = null, healthT = 0;
function spark(samples, warn) {
  if (!samples?.length) return `<span class="mu xs">coletando…</span>`;
  const W = 260, H = 34, n = samples.length, mx = Math.max(warn || 1, ...samples.map(s => s.lat || 0)) * 1.1;
  const x = i => (n === 1 ? W : (i / (n - 1)) * W).toFixed(1), y = v => (H - 2 - (v / mx) * (H - 4)).toFixed(1);
  const line = samples.map((s, i) => `${i ? "L" : "M"}${x(i)},${y(s.up ? s.lat : 0)}`).join("");
  const off = samples.map((s, i) => s.up ? "" : `<rect x="${x(i)}" y="0" width="${Math.max(2, W / n)}" height="${H}" fill="var(--red)" opacity=".55"/>`).join("");
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="spark">${warn ? `<line x1="0" x2="${W}" y1="${y(warn)}" y2="${y(warn)}" stroke="var(--warn)" stroke-dasharray="3 3" opacity=".5"/>` : ""}${off}<path d="${line}" fill="none" stroke="var(--ok)" stroke-width="1.5"/></svg>`;
}
async function vSaude() {
  if (staticRendered !== "saude" || Date.now() - healthT > 10000) {
    staticRendered = "saude"; healthT = Date.now();
    HEALTH = await api("GET", "/api/health").catch(() => HEALTH);
  }
  if (!HEALTH) return;
  const dg = HEALTH.diag || [], st = dg[0] || {}, files = dg.slice(1);
  (HEALTH.devices || []).forEach(d => { d.samples = d.samples || []; d.unknown = d.unknown || []; });
  HEALTH.devices = HEALTH.devices || [];
  $("#view").innerHTML = `<div class="cfg">
  <div class="card wide"><h2>GRAVADOR DE DIAGNÓSTICO</h2>
    <div class="hint">Grava tudo o que ATEM, HyperDecks e VideoHubs mandam pela rede (somente leitura). Use no primeiro dia no rack real — e mexa no Camera Control Panel, troque AUX e corte durante a captura. Mande o arquivo para ajustar o que for experimental.</div>
    <div class="row" style="margin-top:10px">${st.running ? `<span class="tag crit">● GRAVANDO · faltam ${st.left}s</span><button class="btn" onclick="api('POST','/api/diag/stop').then(()=>{healthT=0;render()})">PARAR</button>` : [30, 60, 120, 300].map(s => `<button class="btn ${s === 60 ? "red" : ""}" onclick="diagStart(${s})">● CAPTURAR ${s < 60 ? s + " s" : s / 60 + " min"}</button>`).join("")}</div>
    ${files.length ? `<table style="margin-top:10px"><tbody>${files.slice(0, 8).map(f => `<tr><td><b>${esc(f.name)}</b></td><td class="mu sm">${dt(f.at)}</td><td class="num">${(f.size / 1024).toFixed(0)} KB</td><td style="text-align:right"><a class="btn" href="/api/diag/${encodeURIComponent(f.name)}">BAIXAR</a></td></tr>`).join("")}</tbody></table>` : ""}</div>
  <div class="card wide"><h2>LATÊNCIA E DISPONIBILIDADE · ÚLTIMAS 2 H <span class="mu xs" style="letter-spacing:.04em">vermelho = fora do ar · tracejado = limite de latência</span></h2>
    <table><thead><tr><th>EQUIPAMENTO</th><th>AGORA</th><th>DISPONÍVEL</th><th>QUEDAS</th><th>HISTÓRICO</th><th>DETALHES</th></tr></thead><tbody>
    ${HEALTH.devices.map(d => { const up = d.samples.length ? d.samples.filter(s => s.up).length / d.samples.length * 100 : 0;
      return `<tr><td><span class="dot ${d.online ? "ok" : "crit"}"></span> <b>${esc(d.name)}</b><div class="mu xs">${esc(kindName[d.kind] || d.kind)}</div></td><td class="num">${d.online ? d.lat.toFixed(1) + " ms" : `<span style="color:var(--red)">OFFLINE</span>`}</td>
        <td class="num" style="color:${up < 99 ? "var(--warn)" : "var(--ok)"}">${d.samples.length ? up.toFixed(1) + "%" : "—"}</td><td class="num">${d.reconnects}</td><td>${spark(d.samples, S.rules.latencyWarnMs)}</td>
        <td class="mu xs">${esc(d.extra || "")}${d.unknown?.length ? `<div style="margin-top:3px">comandos ainda não interpretados: <span style="font-family:var(--mono)">${esc(d.unknown.slice(0, 18).join(" "))}${d.unknown.length > 18 ? " …" : ""}</span></div>` : ""}</td></tr>`; }).join("")}</tbody></table></div></div>`;
}
window.diagStart = async s => { try { await api("POST", "/api/diag/start", { seconds: s }); toast(`Capturando ${s} s — opere normalmente.`, "ok"); healthT = 0; render(); } catch (e) { toast(esc(e.message), "crit"); } };
setInterval(() => { if (view === "saude") { healthT = 0; render(); } }, 10000);
