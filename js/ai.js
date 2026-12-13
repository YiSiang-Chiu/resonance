// AI 情緒轉譯：有 API Key 走真實 LLM，失敗或未設定自動改用本地引擎。
(function () {
  const PRESETS = ['sub_bass', 'acid_lead', 'fm_pluck', 'ambient_pad'];
  const SYSTEM = `你是聲音情緒轉譯器。只輸出 JSON，欄位：
phrase(繁體中文短句12~28字), tag(2~4字情緒標籤), hue(0-360), intensity(0-1), distortion(0-1),
filter_cutoff(300-12000 Hz), pulse_speed(0.5-2), synth_preset(sub_bass|acid_lead|fm_pluck|ambient_pad),
key_hints(3個繁體中文鍵盤演奏提示，提到 A~L 或 1~4 鍵)。`;

  // 關鍵字規則：想新增情緒就加一筆
  const RULES = [
    { kw: ['深夜', '凌晨', '睡不著', '失眠', '半夜'], tag: '深夜', hue: 265, i: .5, d: .25, c: 1800, p: .8, s: 'ambient_pad',
      phrase: '凌晨的城市很安靜，只剩你的心跳在低頻裡迴盪。', hints: ['按住 A、D、G 疊出低沉和弦', '用 ↓ 把濾波壓暗一點', '偶爾點一下 1 當心跳'] },
    { kw: ['雨', '下雨', '雨夜'], tag: '雨夜', hue: 205, i: .45, d: .12, c: 3500, p: .9, s: 'fm_pluck',
      phrase: '雨滴敲在車窗上，每一下都是一個沒說出口的拍點。', hints: ['用 F、G、H 輕點像雨滴', '按 3 加入細碎的閃光', '按 Space 開啟緩慢律動'] },
    { kw: ['焦慮', '壓力', '緊張', '煩', '崩潰'], tag: '焦慮', hue: 350, i: .85, d: .75, c: 7000, p: 1.7, s: 'acid_lead',
      phrase: '思緒像失真的訊號不斷疊加，先讓它們全部炸開吧。', hints: ['連打 4 製造故障切音', '按 → 把扭曲推到底', '用 2 和 1 把情緒敲出來'] },
    { kw: ['熱血', '衝', '燃', '興奮', '開心', '嗨'], tag: '熱血', hue: 25, i: .95, d: .45, c: 11000, p: 1.8, s: 'acid_lead',
      phrase: '能量已經頂到上限，把整個夜晚踩成一場衝擊波。', hints: ['按 Space 開節拍，單手按旋律', 'J、K、L 往上爬音', '1 和 2 交替打出節奏'] },
    { kw: ['放空', '發呆', '平靜', '放鬆', '安靜'], tag: '放空', hue: 170, i: .3, d: .05, c: 2500, p: .6, s: 'ambient_pad',
      phrase: '世界慢慢退成背景音，你只需要跟著呼吸漂浮。', hints: ['長按 S 與 G 讓聲音延展', '用 ↑ 慢慢打開空間', '不用急，一次按一顆就好'] },
    { kw: ['迷惘', '迷茫', '不知道', '孤單', '難過', '低落'], tag: '迷惘', hue: 230, i: .4, d: .2, c: 1500, p: .7, s: 'sub_bass',
      phrase: '方向還沒浮現，但每個音都在替你試探出口。', hints: ['從 A 慢慢往 L 一路走上去', '按 Tab 換音色找感覺', '用 ← 加一點粗糙感'] }
  ];
  const DEFAULT = { tag: '共振', hue: 190, i: .55, d: .2, c: 5000, p: 1, s: 'fm_pluck',
    phrase: '此刻的情緒正在共振，讓每一次按鍵替你說話。', hints: ['隨意按 A–L，音階不會不和諧', '按 1 / 2 / 3 加入節奏', '用 ↑ ↓ 調整明亮度'] };

  function mock(text) {
    const r = RULES.find(r => r.kw.some(k => text.includes(k))) || DEFAULT, j = () => (Math.random() - .5);
    return { phrase: r.phrase, tag: r.tag, hue: r.hue + j() * 16, intensity: r.i + j() * .08, distortion: r.d, filter_cutoff: r.c,
      pulse_speed: r.p, synth_preset: r.s, key_hints: r.hints, source: '本地情緒引擎' };
  }
  const clamp = (v, a, b, f) => Math.min(b, Math.max(a, isFinite(+v) ? +v : f));
  function normalize(r) { // 不信任 LLM 輸出：全部夾在合法範圍
    return { phrase: String(r.phrase || DEFAULT.phrase).slice(0, 40), tag: String(r.tag || '共振').slice(0, 6),
      hue: clamp(r.hue, 0, 360, 190), intensity: clamp(r.intensity, 0, 1, .5), distortion: clamp(r.distortion, 0, 1, .2),
      filter_cutoff: clamp(r.filter_cutoff, 300, 12000, 5000), pulse_speed: clamp(r.pulse_speed, .5, 2, 1),
      synth_preset: PRESETS.includes(r.synth_preset) ? r.synth_preset : 'fm_pluck',
      key_hints: (Array.isArray(r.key_hints) ? r.key_hints : DEFAULT.hints).slice(0, 3).map(String), source: 'AI 模型' };
  }

  window.fetchAIResonance = async function (userInput) {
    const C = window.CONFIG;
    if (!C.API_KEY || !C.API_ENDPOINT || !navigator.onLine) return mock(userInput);
    try {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), C.TIMEOUT_MS);
      const res = await fetch(C.API_ENDPOINT, { method: 'POST', signal: ctl.signal,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + C.API_KEY },
        body: JSON.stringify({ model: C.MODEL, temperature: .8, response_format: { type: 'json_object' },
          messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: userInput }] }) });
      if (!res.ok) throw new Error(res.status);
      const j = await res.json();
      return normalize(JSON.parse(j.choices[0].message.content.replace(/```json|```/g, '').trim()));
    } catch (e) { console.warn('AI 失敗，改用本地引擎：', e); return mock(userInput); }
  };
})();
