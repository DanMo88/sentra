/* Sentra reading texts — one medium-length text per lesson, read slowly by a soft neural voice.
   The sentence being read sits in a highlighted frame (same idea as the American English in 90 Days player),
   with its Persian translation underneath. Audio = ONE mp3 per text + sentence start times (js/reading-data.js),
   played through one reused <audio> fed with an audio/mpeg blob, so iPhone Safari needs no per-sentence gesture.
   iOS: reuses js/audio.js (gesture-time unlock, audioSession 'playback', silent loop, the single shared <audio>).
   At the end of a text it moves on to the next lesson's text by itself. */
(function () {
  'use strict';
      const R = () => window.SENTRA_READINGS || {};
  const abs = p => new URL(p, document.baseURI).href;
  const fd = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = t => { t = Math.max(0, t | 0); return fd((t / 60 | 0) + ':' + String(t % 60).padStart(2, '0')); };

  /* ---------- audio: the one shared <audio> from js/audio.js (iOS unlock, silent loop, audioSession live there) ---------- */
  const A = () => window.SentraAudio;
  let el = null, blobUrl = null, blobFor = null, view = null;
  const media = () => { if (!el) { el = A().el(); } return el; };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && view) view.sync(); });
  window.addEventListener('pageshow', () => { if (view) view.sync(); });
  function stopAll() {
    if (view) { view.dead = true; clearTimeout(view.adv); view = null; }
    if (el) { try { el.onended = el.onplay = el.onpause = el.onerror = el.onloadedmetadata = null; el.pause(); } catch (e) {} }
  }
  window.addEventListener('hashchange', () => { if (!/^#\/reading\//.test(location.hash)) stopAll(); });

  /* ---------- screen ---------- */
  function open(id, h) {
    stopAll();
    const D = R()[id], l = h.lessonById(id);
    if (!D || !l) { h.go('#/lesson/' + id); return; }
    const el = media();
    const V = view = { dead: false, adv: 0, sync() {} };
    const S = D.s, N = S.length;
    let cur = -1, mode = localStorage.getItem('sentra-reading-fa-off') === '1' ? 1 : 0, slow = localStorage.getItem('sentra-reading-slow') === '1', ready = false, dragging = false, needTap = false;
    const MODES = ['🙈 پنهان کردن ترجمه', '👁 نمایش ترجمه'];
    h.$app.innerHTML = h.header(`📖 متن <span class="dot">●</span> <span class="blue">${esc(l.fa)}</span>`, { back: true, pill: `<span class="pill en">${l.level}</span>` }) +
      `<main class="body rd lv-${l.level[0].toLowerCase()}">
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
    const nextL = h.nextReading(id);
    const paintFa = () => {
      if (mode === 1) { fa.innerHTML = '<p class="rd-hid">ترجمه پنهان است</p>'; fa.classList.add('off'); return; }
      fa.classList.remove('off');
      if (cur >= 0) delete fa.dataset.end;
      fa.innerHTML = `<p class="rd-one">${cur >= 0 ? esc(S[cur][1]) : ready && el.ended ? (nextL ? '✓ تمام شد — متن درس بعد…' : '✓ متن تمام شد') : '…'}</p>`;
      /* shrink the Persian line until it fits its fixed box (no scrolling, no layout jump) */
      const p = fa.firstElementChild; let fs = 1.15; p.style.fontSize = fs + 'rem';
      while (fs > 0.8 && fa.scrollHeight > fa.clientHeight + 1) { fs -= 0.05; p.style.fontSize = fs.toFixed(2) + 'rem'; }
    };
    const scrollTo = i => { const sp = spans[i]; if (!sp) return; const r = sp.getBoundingClientRect(), b = box.getBoundingClientRect(); if (r.top < b.top + 12 || r.bottom > b.bottom - 12) box.scrollTo({ top: box.scrollTop + r.top - b.top - b.height / 3, behavior: 'smooth' }); };
    const idxAt = t => { let k = -1; for (let j = 0; j < N; j++) if (t >= S[j][2] - 0.08) k = j; return k; };
    const paint = () => {
      if (V.dead) return;
      const t = ready ? el.currentTime : 0, ended = ready && el.ended, playing = ready && !el.paused && !el.ended;
      const i = !ready || ended ? -1 : idxAt(t);
      if (i !== cur) { if (cur >= 0) spans[cur].classList.remove('cur'); cur = i; if (cur >= 0) { spans[cur].classList.add('cur'); scrollTo(cur); } paintFa(); }
      else if (mode === 0 && ended && !fa.dataset.end) { fa.dataset.end = 1; paintFa(); }
      if (!dragging) sk.value = Math.round(1000 * t / (D.d || 1));
      tm.textContent = fmt(t);
      pp.innerHTML = !ready ? '⏳ …' : ended ? '↺ دوباره' : playing ? '⏸ توقف' : '▶ پخش';
    };
    V.sync = paint;
    const rate = () => { try { el.defaultPlaybackRate = el.playbackRate = slow ? 0.82 : 1; el.preservesPitch = el.webkitPreservesPitch = true; } catch (e) {} };
    const play = () => { rate(); const p = el.play(); if (p && p.then) p.then(() => { needTap = false; tap.hidden = true; }).catch(() => { if (!V.dead) { needTap = true; tap.hidden = false; } }); };
    const loop = () => { if (V.dead) return; if (!el.paused) paint(); requestAnimationFrame(loop); };
    /* one fetch → audio/mpeg blob → the single reused <audio> */
    el.onplay = el.onpause = paint;
    const onEnd = () => { paint(); if (nextL && !V.dead) V.adv = setTimeout(() => { if (!V.dead) h.go('#/reading/' + nextL); }, 2500); };
    el.onended = onEnd;
    el.onerror = () => { if (!V.dead && blobFor === id) { h.toast('پخش صدا انجام نشد؛ دوباره امتحان کن'); } };
    (blobFor === id && blobUrl ? Promise.resolve(blobUrl) : fetch(abs(D.a)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(ab => { if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (e) {} } blobFor = id; return (blobUrl = URL.createObjectURL(new Blob([ab], { type: 'audio/mpeg' }))); }))
      .then(u => {
        if (V.dead) return;
        el.onloadedmetadata = null; A().stop(); el.setAttribute('data-clip', '1'); el.onplay = el.onpause = paint; el.onended = onEnd; el.src = u; try { el.load(); } catch (e) {}
        ready = true; el.setAttribute('data-clip', '1');
        try { el.currentTime = 0; } catch (e) {}
        paint(); play();
      }).catch(() => { if (!V.dead) h.toast('بارگذاری صدا انجام نشد؛ اینترنت را بررسی کن'); });
    pp.onclick = () => { if (!ready) return; clearTimeout(V.adv); if (el.ended) { el.currentTime = 0; play(); } else if (el.paused) play(); else el.pause(); };
    tap.onclick = () => { A().unlock(); play(); };
    const seekTo = i => { if (!ready) return; i = Math.max(0, Math.min(N - 1, i)); el.currentTime = S[i][2]; paint(); if (el.paused || el.ended) play(); };
    $('[data-prev]').onclick = () => { const i = cur < 0 ? 0 : (el.currentTime - S[cur][2] > 1.2 ? cur : cur - 1); seekTo(i); };
    $('[data-next]').onclick = () => seekTo(cur < 0 ? 0 : cur + 1);
    spans.forEach((sp, i) => sp.onclick = () => seekTo(i));
    sk.oninput = () => { dragging = true; tm.textContent = fmt(D.d * sk.value / 1000); };
    sk.onchange = () => { dragging = false; if (ready) { el.currentTime = D.d * sk.value / 1000; paint(); } };
    $('#rdsp').onclick = () => { slow = !slow; localStorage.setItem('sentra-reading-slow', slow ? '1' : '0'); rate(); setOpts(); };
    $('#rdfm').onclick = () => { mode = 1 - mode; localStorage.setItem('sentra-reading-fa-off', mode ? '1' : '0'); setOpts(); paintFa(); };
    setOpts(); paintFa(); paint(); loop();
    if (h.keepAwake) h.keepAwake();
  }
  window.SentraReading = { open, has: id => !!R()[id], stop: stopAll };
})();
