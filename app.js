'use strict';
/* Simón Traductor de Voz Español – Inglés
 * Voz→texto: Web Speech API (Chrome/Android) · Traducción: Google gtx → MyMemory (no usa el traductor del teléfono)
 * Texto→voz: speechSynthesis */

const $ = id => document.getElementById(id);
const el = {
  status: $('status'), statusText: $('statusText'), banner: $('banner'),
  btnEn: $('btnEn'), btnEs: $('btnEs'), btnRepeat: $('btnRepeat'), btnClear: $('btnClear'),
  orig: $('orig'), trans: $('trans'), origLabel: $('origLabel'), transLabel: $('transLabel'),
  historyWrap: $('historyWrap'), history: $('history')
};

const DIRS = {
  en: { from: 'en', to: 'es', recLang: ['en-US'], ttsLang: 'es-ES', ttsAlt: ['es-US', 'es-MX', 'es-DO'], btn: 'btnEn',
        fromName: 'Original (inglés)', toName: 'Traducción (español)' },
  es: { from: 'es', to: 'en', recLang: ['es-DO', 'es-US', 'es-ES'], ttsLang: 'en-US', ttsAlt: ['en-GB'], btn: 'btnEs',
        fromName: 'Original (español)', toName: 'Traducción (inglés)' }
};

const state = { mode: 'idle', rec: null, active: null, lastTranslation: '', lastTtsLang: 'es-ES', gen: 0, voices: [] };

/* ---------- UI ---------- */
function setStatus(mode, text) {
  state.mode = mode;
  el.status.className = 'status ' + mode;
  el.statusText.textContent = text;
  const busy = mode === 'processing' || mode === 'speaking';
  el.btnEn.classList.toggle('active', mode === 'listening' && state.active === 'en');
  el.btnEs.classList.toggle('active', mode === 'listening' && state.active === 'es');
  el.btnRepeat.disabled = !state.lastTranslation || mode === 'processing';
  el.btnEn.disabled = el.btnEs.disabled = false;
  void busy;
}
function showBanner(msg) { el.banner.hidden = !msg; el.banner.textContent = msg || ''; }
function setText(node, text, cls) {
  node.textContent = text;
  node.className = 'txt' + (cls ? ' ' + cls : '');
}
function error(msg) { setStatus('error', msg); showBanner(msg); }

/* ---------- Reconocimiento de voz ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!SR) {
  error('Este navegador no soporta reconocimiento de voz. Abre la app en Google Chrome (Android).');
  el.btnEn.disabled = el.btnEs.disabled = true;
}

function startListening(dirKey) {
  if (!SR) return;
  // Tocar el botón activo = terminar de hablar
  if (state.mode === 'listening') {
    const same = state.active === dirKey;
    if (state.rec) try { state.rec.stop(); } catch (e) {}
    if (same) return;
    return; // otro botón mientras escucha: se ignora hasta terminar
  }
  stopSpeaking();
  state.gen++;
  const gen = state.gen;
  const dir = DIRS[dirKey];
  state.active = dirKey;
  showBanner('');
  setText(el.orig, '', 'placeholder');
  setText(el.trans, 'Aquí aparecerá la traducción…', 'placeholder');
  el.origLabel.textContent = dir.fromName;
  el.transLabel.textContent = dir.toName;

  let langIdx = 0;
  const run = () => {
    const rec = new SR();
    state.rec = rec;
    rec.lang = dir.recLang[langIdx];
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    let finalText = '', interimText = '', done = false, gotAudio = false, errCode = null;
    let silenceTimer = null, hardTimer = null;
    const clearTimers = () => { clearTimeout(silenceTimer); clearTimeout(hardTimer); };
    const armSilence = () => { clearTimeout(silenceTimer); silenceTimer = setTimeout(() => { try { rec.stop(); } catch (e) {} }, 2500); };

    const finish = () => {
      if (done) return; done = true; clearTimers();
      if (gen !== state.gen) return;
      state.rec = null;
      const text = (finalText || interimText).trim();
      if (errCode && !text) return handleRecError(errCode, dirKey);
      if (!text) {
        // si el idioma regional falla sin oír nada, reintenta con el siguiente (solo español)
        return error(gotAudio ? 'No pude entender. Intenta hablar más cerca y claro.' : 'No te escuché. Toca el botón y habla.');
      }
      setText(el.orig, text);
      translateAndSpeak(text, dirKey, gen);
    };

    rec.onstart = () => {
      setStatus('listening', dirKey === 'en' ? 'Escuchando… habla en INGLÉS' : 'Escuchando… habla en ESPAÑOL');
      hardTimer = setTimeout(() => { try { rec.stop(); } catch (e) {} }, 20000);
      // si no se obtiene resultado ni fin en 25 s, forzar cierre (evita bloqueo)
      setTimeout(() => { if (!done && gen === state.gen) { try { rec.abort(); } catch (e) {} finish(); } }, 25000);
    };
    rec.onaudiostart = () => { gotAudio = true; };
    rec.onspeechstart = () => { gotAudio = true; armSilence(); };
    rec.onresult = ev => {
      let fin = '', inter = '';
      for (let i = 0; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (r.isFinal) fin += r[0].transcript + ' '; else inter += r[0].transcript + ' ';
      }
      finalText = fin.trim(); interimText = inter.trim();
      setText(el.orig, (finalText + ' ' + interimText).trim(), interimText ? 'interim' : '');
      if (finalText) { try { rec.stop(); } catch (e) {} } else armSilence();
    };
    rec.onerror = ev => { errCode = ev.error; if (ev.error === 'language-not-supported' && langIdx < dir.recLang.length - 1) { langIdx++; done = true; clearTimers(); setTimeout(run, 50); } };
    rec.onend = () => finish();
    try { rec.start(); } catch (e) { errCode = 'start-failed'; finish(); }
  };
  setStatus('listening', 'Activando micrófono…');
  run();
}

function handleRecError(code, dirKey) {
  const m = {
    'not-allowed': 'Permiso del micrófono denegado. Actívalo en Chrome: candado de la barra de dirección → Permisos → Micrófono.',
    'service-not-allowed': 'El reconocimiento de voz está bloqueado en este navegador. Usa Google Chrome.',
    'audio-capture': 'No se detecta ningún micrófono. Revisa que no lo use otra aplicación.',
    'network': 'Sin conexión: el reconocimiento de voz necesita internet. Revisa tu señal.',
    'no-speech': 'No te escuché. Toca el botón y habla.',
    'aborted': 'Escucha cancelada.',
    'language-not-supported': 'Idioma de voz no soportado en este dispositivo.',
    'start-failed': 'No se pudo iniciar el micrófono. Intenta de nuevo.'
  };
  error(m[code] || ('Error de reconocimiento (' + code + '). Intenta de nuevo.'));
}

/* ---------- Traducción ---------- */
function fetchT(url, ms = 8000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  return fetch(url, { signal: c.signal }).finally(() => clearTimeout(t));
}
async function viaGoogle(text, from, to) {
  const r = await fetchT('https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=' + from + '&tl=' + to + '&q=' + encodeURIComponent(text));
  if (!r.ok) throw new Error('google ' + r.status);
  const j = await r.json();
  const out = (j[0] || []).map(p => p[0]).join('').trim();
  if (!out) throw new Error('google vacío');
  return out;
}
async function viaMyMemory(text, from, to) {
  const r = await fetchT('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text.slice(0, 480)) + '&langpair=' + from + '|' + to);
  if (!r.ok) throw new Error('mymemory ' + r.status);
  const j = await r.json();
  const out = (j.responseData && j.responseData.translatedText || '').trim();
  if (!out || /MYMEMORY WARNING|INVALID/i.test(out)) throw new Error('mymemory inválido');
  return out;
}
async function translate(text, from, to) {
  let last;
  for (const p of [viaGoogle, viaMyMemory]) {
    try { return await p(text, from, to); } catch (e) { last = e; }
  }
  throw last || new Error('sin traductor');
}

async function translateAndSpeak(text, dirKey, gen) {
  const dir = DIRS[dirKey];
  setStatus('processing', 'Traduciendo…');
  try {
    const out = await translate(text, dir.from, dir.to);
    if (gen !== state.gen) return;
    state.lastTranslation = out; state.lastTtsLang = dir.ttsLang; state.lastTtsAlt = dir.ttsAlt;
    setText(el.trans, out);
    addHistory(dirKey, text, out);
    speak(out, dir.ttsLang, dir.ttsAlt);
  } catch (e) {
    if (gen !== state.gen) return;
    error(navigator.onLine ? 'No se pudo traducir ahora. Intenta de nuevo.' : 'Sin conexión a internet. La traducción la necesita.');
  }
}

/* ---------- Síntesis de voz ---------- */
function loadVoices() { state.voices = (window.speechSynthesis && speechSynthesis.getVoices()) || []; }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }

function pickVoice(lang, alts) {
  const vs = state.voices; if (!vs.length) return null;
  const base = lang.slice(0, 2);
  const score = v => {
    let s = 0; const l = v.lang.replace('_', '-');
    if (l === lang) s += 30; else if (alts.includes(l)) s += 20; else if (l.startsWith(base)) s += 10; else return -1;
    if (/google|natural|neural|enhanced|premium/i.test(v.name)) s += 8;
    if (!v.localService) s += 2;
    return s;
  };
  return vs.map(v => [score(v), v]).filter(x => x[0] >= 0).sort((a, b) => b[0] - a[0]).map(x => x[1])[0] || null;
}
function chunk(text) {
  const parts = text.match(/[^.!?;:\n]+[.!?;:]?/g) || [text];
  const out = []; let cur = '';
  for (const p of parts) { if ((cur + p).length > 160 && cur) { out.push(cur.trim()); cur = p; } else cur += p; }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function stopSpeaking() { try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) {} }

function speak(text, lang, alts = []) {
  if (!('speechSynthesis' in window)) { error('Este navegador no tiene síntesis de voz.'); return; }
  stopSpeaking();
  if (!state.voices.length) loadVoices();
  const voice = pickVoice(lang, alts);
  const parts = chunk(text); let i = 0, finished = false;
  const gen = state.gen;
  const end = () => { if (finished) return; finished = true; clearTimeout(guard); if (gen === state.gen && state.mode === 'speaking') setStatus('idle', 'Listo. Toca un botón para hablar.'); };
  const guard = setTimeout(end, Math.min(60000, 8000 + text.length * 120)); // nunca queda bloqueado
  const next = () => {
    if (i >= parts.length) return end();
    const u = new SpeechSynthesisUtterance(parts[i++]);
    u.lang = voice ? voice.lang : lang; if (voice) u.voice = voice;
    u.rate = 0.95; u.pitch = 1; u.volume = 1;
    u.onend = next;
    u.onerror = ev => { if (ev.error === 'interrupted' || ev.error === 'canceled') return end(); error('No se pudo reproducir la voz. Toca «Repetir audio».'); finished = true; clearTimeout(guard); };
    speechSynthesis.speak(u);
  };
  setStatus('speaking', lang.startsWith('es') ? 'Reproduciendo traducción en español…' : 'Reproduciendo traducción en inglés…');
  next();
}

/* ---------- Historial ---------- */
function addHistory(dirKey, orig, trans) {
  el.historyWrap.hidden = false;
  const li = document.createElement('li');
  const small = document.createElement('small'); small.textContent = dirKey === 'en' ? '🇺🇸 → 🇪🇸' : '🇪🇸 → 🇺🇸';
  const o = document.createElement('span'); o.textContent = orig;
  const t = document.createElement('b'); t.textContent = trans;
  li.append(small, o, t);
  el.history.prepend(li);
  while (el.history.children.length > 30) el.history.lastChild.remove();
}

/* ---------- Eventos ---------- */
el.btnEn.addEventListener('click', () => startListening('en'));
el.btnEs.addEventListener('click', () => startListening('es'));
el.btnRepeat.addEventListener('click', () => {
  if (!state.lastTranslation) return;
  if (state.rec) try { state.rec.abort(); } catch (e) {}
  speak(state.lastTranslation, state.lastTtsLang, state.lastTtsAlt || []);
});
el.btnClear.addEventListener('click', () => {
  state.gen++;
  if (state.rec) try { state.rec.abort(); } catch (e) {}
  state.rec = null; stopSpeaking();
  state.lastTranslation = ''; el.history.innerHTML = ''; el.historyWrap.hidden = true;
  setText(el.orig, 'Aquí aparecerá lo que se dijo…', 'placeholder');
  setText(el.trans, 'Aquí aparecerá la traducción…', 'placeholder');
  el.origLabel.textContent = 'Texto original'; el.transLabel.textContent = 'Traducción';
  showBanner(''); setStatus('idle', 'Listo. Toca un botón para hablar.');
});
window.addEventListener('offline', () => showBanner('Sin conexión a internet.'));
window.addEventListener('online', () => showBanner(''));
document.addEventListener('visibilitychange', () => { if (document.hidden) { stopSpeaking(); if (state.rec) try { state.rec.abort(); } catch (e) {} } });

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
