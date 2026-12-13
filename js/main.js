// 主控：鍵盤事件、虛擬鍵帽、參數平滑、AI 套用、QR 串接。
(function () {
  const $ = id => document.getElementById(id), A = window.AudioEngine, V = window.Visual;
  const NOTES = [['KeyA', 'A', 'A3'], ['KeyS', 'S', 'C4'], ['KeyD', 'D', 'D4'], ['KeyF', 'F', 'E4'], ['KeyG', 'G', 'G4'], ['KeyH', 'H', 'A4'], ['KeyJ', 'J', 'C5'], ['KeyK', 'K', 'D5'], ['KeyL', 'L', 'E5']];
  const DRUMS = { Digit1: ['1', 'KICK', 'kick'], Digit2: ['2', 'SNARE', 'snare'], Digit3: ['3', 'HAT', 'hat'], Digit4: ['4', 'GLITCH', 'glitch'] };
  const CTRL = [['ArrowLeft', '←', 'GLITCH−'], ['ArrowRight', '→', 'GLITCH＋'], ['ArrowDown', '↓', 'CUTOFF−'], ['ArrowUp', '↑', 'CUTOFF＋'], ['Tab', 'Tab', 'PRESET'], ['Space', '␣', 'PULSE']];
  const PARAM = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const S = { cutoff: .7, dist: .12, hue: 265, intensity: .5, pulse: 1 }, T = Object.assign({}, S);
  let unlocked = false, metroOn = false, step = 0, pendingMood = new URLSearchParams(location.search).get('mood');

  // ---- 虛擬鍵帽 ----
  const keysEl = $('keys');
  const row = list => '<div class="krow">' + list.map(k => `<button class="key" tabindex="-1" data-code="${k[0]}"><b>${k[1]}</b><small>${k[2]}</small></button>`).join('') + '</div>';
  keysEl.innerHTML = row(Object.entries(DRUMS).map(([c, v]) => [c, v[0], v[1]])) + row(NOTES) + row(CTRL);
  const lit = (code, on) => { const el = keysEl.querySelector(`[data-code="${code}"]`); if (el) el.classList.toggle('down', on); };

  // ---- 解鎖 AudioContext ----
  function unlock() {
    if (unlocked) return; unlocked = true; A.init(); $('intro').classList.add('gone');
    if (pendingMood) { $('mood').value = pendingMood; submit(); pendingMood = null; }
  }

  // ---- 按下 / 放開（實體鍵盤與觸控共用）----
  function down(code) {
    unlock();
    const ni = NOTES.findIndex(n => n[0] === code);
    if (ni >= 0) { A.noteOn(ni); V.note(ni); }
    else if (DRUMS[code]) { A.drum(DRUMS[code][2]); V.drum(DRUMS[code][2]); }
    else if (code === 'ArrowUp') T.cutoff = clamp(T.cutoff + .03, 0, 1);
    else if (code === 'ArrowDown') T.cutoff = clamp(T.cutoff - .03, 0, 1);
    else if (code === 'ArrowRight') T.dist = clamp(T.dist + .04, 0, 1);
    else if (code === 'ArrowLeft') T.dist = clamp(T.dist - .04, 0, 1);
    else if (code === 'Tab') setPreset(A.presets[(A.presets.indexOf(A.preset) + 1) % 4]);
    else if (code === 'Space') toggleMetro();
    lit(code, true);
  }
  function up(code) {
    const ni = NOTES.findIndex(n => n[0] === code);
    if (ni >= 0) A.noteOff(ni);
    lit(code, false);
  }
  function setPreset(p) { A.preset = p; A.allOff(); }

  keysEl.querySelectorAll('.key').forEach(el => {
    const c = el.dataset.code;
    el.addEventListener('pointerdown', e => { e.preventDefault(); down(c); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => el.addEventListener(ev, () => { if (el.classList.contains('down')) up(c); }));
  });

  // ---- 實體鍵盤 ----
  const typing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
  const HANDLED = new Set([...NOTES.map(n => n[0]), ...Object.keys(DRUMS), ...PARAM, 'Tab', 'Space']);
  addEventListener('keydown', e => {
    if (QR.isOpen()) { if (e.key === 'Escape') QR.close(); return; }
    if (typing()) { // 焦點隔離：打字時不觸發樂器
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
      if (e.key === 'Escape') document.activeElement.blur();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || !HANDLED.has(e.code)) { unlock(); return; }
    e.preventDefault();
    if (e.repeat && !PARAM.has(e.code)) return; // 長按不重複觸發
    down(e.code);
  });
  addEventListener('keyup', e => { if (HANDLED.has(e.code)) up(e.code); });
  addEventListener('blur', () => { A.allOff(); keysEl.querySelectorAll('.down').forEach(k => k.classList.remove('down')); });
  addEventListener('pointerdown', unlock);
  $('mood').addEventListener('focus', () => document.body.classList.add('typing'));
  $('mood').addEventListener('blur', () => document.body.classList.remove('typing'));
  $('mood').addEventListener('pointerdown', e => e.stopPropagation());

  // ---- 節拍器 ----
  const bpm = () => Math.round(20 + 70 * S.pulse);
  function toggleMetro() { metroOn = !metroOn; if (metroOn) { step = 0; metro(); } }
  function metro() {
    if (!metroOn) return;
    if (step % 2 === 0) { A.drum('kick', .6); V.beat(); } else A.drum('hat', .3);
    if (step % 8 === 4) A.drum('snare', .35);
    step++; setTimeout(metro, 60000 / bpm() / 2);
  }

  // ---- AI ----
  async function submit() {
    const text = $('mood').value.trim(); if (!text) return;
    unlock(); $('src').textContent = '轉譯中…'; $('mood').blur();
    const r = await window.fetchAIResonance(text);
    T.hue = r.hue; T.intensity = r.intensity; T.dist = r.distortion; T.pulse = r.pulse_speed;
    T.cutoff = clamp(Math.log(r.filter_cutoff / 200) / Math.log(90), 0, 1);
    setPreset(r.synth_preset); V.shock();
    $('phraseText').textContent = r.phrase; $('tag').textContent = r.tag;
    $('hints').innerHTML = r.key_hints.map(h => '<li>' + h.replace(/[<>&]/g, '') + '</li>').join('');
    $('src').textContent = '來源：' + r.source; window.lastMood = text;
  }
  $('btnGo').onclick = submit;
  $('btnShare').onclick = e => { e.stopPropagation(); QR.share(window.lastMood || ''); };
  $('btnScan').onclick = e => { e.stopPropagation(); QR.scan(m => { $('mood').value = m; submit(); }); };

  // ---- 每幀：平滑追蹤目標並更新儀表 ----
  let lastC = -1, lastD = -1;
  (function tick() {
    for (const k of ['cutoff', 'dist', 'intensity', 'pulse']) S[k] += (T[k] - S[k]) * .06;
    S.hue += ((((T.hue - S.hue + 540) % 360) - 180)) * .06; S.hue = (S.hue + 360) % 360;
    if (Math.abs(S.cutoff - lastC) > .001) { lastC = S.cutoff; var hz = A.setCutoff(S.cutoff); }
    if (Math.abs(S.dist - lastD) > .005) { lastD = S.dist; A.setDist(S.dist); }
    V.params({ hue: S.hue, intensity: S.intensity, glitch: S.dist, pulse: S.pulse });
    document.documentElement.style.setProperty('--hue', S.hue.toFixed(0));
    $('bCut').style.width = S.cutoff * 100 + '%'; $('bDist').style.width = S.dist * 100 + '%';
    $('vCut').textContent = Math.round(200 * Math.pow(90, S.cutoff)) + ' Hz';
    $('vDist').textContent = Math.round(S.dist * 100) + '%';
    $('vPre').textContent = A.preset; $('vBpm').textContent = metroOn ? bpm() : bpm() + '（暫停）';
    requestAnimationFrame(tick);
  })();
})();
