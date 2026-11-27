/* Sentra reading texts — one medium-length text per lesson, read slowly by a soft neural voice.
   The sentence being read sits in a highlighted frame (same idea as the American English in 90 Days player),
   with its Persian translation underneath. Audio = ONE mp3 per text + sentence start times (js/reading-data.js),
   played through one reused <audio> fed with an audio/mpeg blob, so iPhone Safari needs no per-sentence gesture.
   iOS: gesture-time unlock (sync AudioContext resume + silent buffer + primed <audio>), audioSession 'playback',
   silent looping <audio>, resume on visibilitychange/pageshow. Independent from js/audio.js (lesson audio untouched). */
(function () {
  'use strict';
  const AC = window.AudioContext || window.webkitAudioContext;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const R = () => window.SENTRA_READINGS || {};
  const SILENT = 'data:audio/mpeg;base64,SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYxLjcuMTAzAAAAAAAAAAAAAAD/84TAAAAAAAAAAAAASW5mbwAAAA8AAAAHAAADYABVVVVVVVVVVVVVVVVVVXFxcXFxcXFxcXFxcXFxjo6Ojo6Ojo6Ojo6Ojo6qqqqqqqqqqqqqqqqqqqrHx8fHx8fHx8fHx8fHx+Pj4+Pj4+Pj4+Pj4+Pj//////////////////8AAAAATGF2YzYxLjE5AAAAAAAAAAAAAAAAJAJAAAAAAAAAA2CZUEkpAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/80TEAAAAA0gAAAAATEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy7/80TEUwAAA0gAAAAAMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy7/80TEpgAAA0gAAAAAMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy7/80TErAAAA0gAAAAAMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy7/80TErAAAA0gAAAAAMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80TErAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80TErAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=';
  const abs = p => new URL(p, document.baseURI).href;
  const fd = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = t => { t = Math.max(0, t | 0); return fd((t / 60 | 0) + ':' + String(t % 60).padStart(2, '0')); };

  /* ---------- iOS-safe audio plumbing ---------- */
  let ctx = null, el = null, silentEl = null, blobUrl = null, blobFor = null;
  const setSession = () => { try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) {} };
  function tag(src, loop) {
    const a = document.createElement('audio');
    a.preload = 'auto'; a.playsInline = true; a.setAttribute('playsinline', ''); a.setAttribute('webkit-playsinline', '');
    a.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:0;bottom:0';
    if (loop) { a.loop = true; a.volume = 0.01; }
    if (src) a.src = src;
    (document.body || document.documentElement).appendChild(a);
    return a;
  }
  /* runs synchronously inside the tap: no await before resume / silent start */
  let armed = false;
  function unlock(ev) {
    try { if (ev && ev.target && ev.target.closest && ev.target.closest('[data-reading]')) armed = true; } catch (e) {}
    setSession();
    if (!ctx && AC) { try { ctx = new AC(); } catch (e) { ctx = null; } }
    if (ctx) {
      if (ctx.state !== 'running') { try { ctx.resume(); } catch (e) {} }
      try { const b = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * 0.08)), ctx.sampleRate), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) {}
    }
    if (!el) el = tag();
    if (isIOS) {
      try { if (!silentEl) silentEl = tag(SILENT, true); if (inReading || armed) silentEl.play().catch(() => {}); } catch (e) {}
      try { if (!el.src && el.paused) { el.src = SILENT; el.play().catch(() => {}); } } catch (e) {}
    }
  }
  ['touchend', 'click'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { setSession(); if (inReading && silentEl) silentEl.play().catch(() => {}); if (ctx && ctx.state !== 'running') { try { ctx.resume(); } catch (e) {} } if (view) view.sync(); } });
  window.addEventListener('pageshow', () => { setSession(); if (view) view.sync(); });
  setSession();

  let inReading = false, view = null;
  function stopAll() {
    inReading = false; armed = false;
    if (view) { view.dead = true; view = null; }
    if (el) { try { el.onended = el.onplay = el.onpause = el.onerror = el.onloadedmetadata = null; el.pause(); } catch (e) {} }
    if (silentEl) { try { silentEl.pause(); } catch (e) {} }
  }
  window.addEventListener('hashchange', () => { if (!/^#\/reading\//.test(location.hash)) stopAll(); });

  /* ---------- screen ---------- */
  function open(id, h) {
    stopAll();
    const D = R()[id], l = h.lessonById(id);
    if (!D || !l) { h.go('#/lesson/' + id); return; }
    inReading = true;
    const V = view = { dead: false, sync() {} };
    const S = D.s, N = S.length;
    let cur = -1, mode = +(localStorage.getItem('sentra-reading-fa') || 0), slow = localStorage.getItem('sentra-reading-slow') === '1', ready = false, dragging = false, needTap = false;
    const MODES = ['ترجمه: جمله‌به‌جمله', 'ترجمه: کامل', 'ترجمه: خاموش'];
    h.$app.innerHTML = h.header(`📖 متن <span class="dot">●</span> <span class="blue">${esc(l.fa)}</span>`, { back: true, pill: `<span class="pill en">${l.level}</span>` }) +
      `<main class="body rd">
        <div class="rd-title"><b class="en">${esc(D.t)}</b><span>${esc(D.fa)}</span></div>
        <section class="card rd-text" id="rdt"><p class="en rd-en">${S.map((s, i) => `<span class="sn" data-i="${i}">${esc(s[0])}</span>`).join(' ')}</p></section>
        <section class="card rd-fa" id="rdfa" dir="rtl"></section>
        <div class="rd-seek"><span id="rdtm" class="tm">${fmt(0)}</span><input id="rdsk" type="range" min="0" max="1000" value="0" aria-label="پیشرفت"><span class="tm">${fmt(D.d)}</span></div>
        <div class="ctrls"><button class="btn btn-line" data-prev>→ قبلی</button><button class="btn btn-coral main" data-pp>⏳ …</button><button class="btn btn-line" data-next>بعدی ←</button></div>
        <div class="rd-opts"><button class="chip" id="rdsp"></button><button class="chip" id="rdfm"></button></div>
        <button class="rd-tap" id="rdtap" hidden><span>▶</span><b>برای شنیدن بزن</b></button>
      </main>`;
    h.bindBack('#/lesson/' + id);
    const $ = s => h.$app.querySelector(s), box = $('#rdt'), fa = $('#rdfa'), sk = $('#rdsk'), tm = $('#rdtm'), pp = $('[data-pp]'), spans = [...box.querySelectorAll('.sn')], tap = $('#rdtap');
    const setOpts = () => { $('#rdsp').textContent = slow ? '🐢 خیلی آهسته' : '🔊 سرعت آهسته'; $('#rdfm').textContent = MODES[mode]; };
    const paintFa = () => {
      if (mode === 2) { fa.innerHTML = '<p class="rd-hid">ترجمه پنهان است — برای نمایش، دکمهٔ «ترجمه» را بزن.</p>'; fa.classList.add('off'); return; }
      fa.classList.remove('off');
      if (mode === 0) fa.innerHTML = `<p class="rd-one">${cur >= 0 ? esc(S[cur][1]) : (el && el.ended ? '✓ متن تمام شد' : '…')}</p>`;
      else fa.innerHTML = `<p class="rd-all">${S.map((s, i) => `<span class="sf${i === cur ? ' cur' : ''}">${esc(s[1])}</span>`).join(' ')}</p>`;
      const c = fa.querySelector('.sf.cur'); if (c) { const r = c.getBoundingClientRect(), b = fa.getBoundingClientRect(); if (r.top < b.top + 6 || r.bottom > b.bottom - 6) fa.scrollTo({ top: fa.scrollTop + r.top - b.top - b.height / 3, behavior: 'smooth' }); }
    };
    const scrollTo = i => { const sp = spans[i]; if (!sp) return; const r = sp.getBoundingClientRect(), b = box.getBoundingClientRect(); if (r.top < b.top + 12 || r.bottom > b.bottom - 12) box.scrollTo({ top: box.scrollTop + r.top - b.top - b.height / 3, behavior: 'smooth' }); };
    const idxAt = t => { let k = -1; for (let j = 0; j < N; j++) if (t >= S[j][2] - 0.08) k = j; return k; };
    const paint = () => {
      if (V.dead) return;
      const t = el.currentTime, playing = !el.paused && !el.ended;
      const i = el.ended ? -1 : idxAt(t);
      if (i !== cur) { if (cur >= 0) spans[cur].classList.remove('cur'); cur = i; if (cur >= 0) { spans[cur].classList.add('cur'); scrollTo(cur); } paintFa(); }
      else if (mode === 0 && el.ended) paintFa();
      if (!dragging) sk.value = Math.round(1000 * t / (D.d || 1));
      tm.textContent = fmt(t);
      pp.innerHTML = !ready ? '⏳ …' : el.ended ? '↺ دوباره' : playing ? '⏸ توقف' : '▶ پخش';
    };
    V.sync = paint;
    const rate = () => { try { el.defaultPlaybackRate = el.playbackRate = slow ? 0.82 : 1; el.preservesPitch = el.webkitPreservesPitch = true; } catch (e) {} };
    const play = () => { rate(); const p = el.play(); if (p && p.then) p.then(() => { needTap = false; tap.hidden = true; }).catch(() => { if (!V.dead) { needTap = true; tap.hidden = false; } }); };
    const loop = () => { if (V.dead) return; if (!el.paused) paint(); requestAnimationFrame(loop); };
    /* one fetch → audio/mpeg blob → the single reused <audio> */
    el.onended = el.onplay = el.onpause = paint;
    el.onerror = () => { if (!V.dead && blobFor === id) { h.toast('پخش صدا انجام نشد؛ دوباره امتحان کن'); } };
    (blobFor === id && blobUrl ? Promise.resolve(blobUrl) : fetch(abs(D.a)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(ab => { if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (e) {} } blobFor = id; return (blobUrl = URL.createObjectURL(new Blob([ab], { type: 'audio/mpeg' }))); }))
      .then(u => {
        if (V.dead) return;
        el.onloadedmetadata = null; el.pause(); el.src = u; try { el.load(); } catch (e) {}
        ready = true; if (silentEl) silentEl.play().catch(() => {});
        try { el.currentTime = 0; } catch (e) {}
        paint(); play();
      }).catch(() => { if (!V.dead) h.toast('بارگذاری صدا انجام نشد؛ اینترنت را بررسی کن'); });
    pp.onclick = () => { if (!ready) return; if (el.ended) { el.currentTime = 0; play(); } else if (el.paused) play(); else el.pause(); };
    tap.onclick = () => { unlock(); play(); };
    const seekTo = i => { if (!ready) return; i = Math.max(0, Math.min(N - 1, i)); el.currentTime = S[i][2]; paint(); if (el.paused || el.ended) play(); };
    $('[data-prev]').onclick = () => { const i = cur < 0 ? 0 : (el.currentTime - S[cur][2] > 1.2 ? cur : cur - 1); seekTo(i); };
    $('[data-next]').onclick = () => seekTo(cur < 0 ? 0 : cur + 1);
    spans.forEach((sp, i) => sp.onclick = () => seekTo(i));
    sk.oninput = () => { dragging = true; tm.textContent = fmt(D.d * sk.value / 1000); };
    sk.onchange = () => { dragging = false; if (ready) { el.currentTime = D.d * sk.value / 1000; paint(); } };
    $('#rdsp').onclick = () => { slow = !slow; localStorage.setItem('sentra-reading-slow', slow ? '1' : '0'); rate(); setOpts(); };
    $('#rdfm').onclick = () => { mode = (mode + 1) % 3; localStorage.setItem('sentra-reading-fa', mode); setOpts(); paintFa(); };
    setOpts(); paintFa(); paint(); loop();
    if (h.keepAwake) h.keepAwake();
  }
  window.SentraReading = { open, has: id => !!R()[id], stop: stopAll, unlock };
})();
