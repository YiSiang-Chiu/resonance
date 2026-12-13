// Canvas 視覺：聲紋環、頻譜放射、幾何脈衝、粒子、衝擊波、Glitch。
(function () {
  const cv = document.getElementById('stage'), x = cv.getContext('2d');
  const mini = document.getElementById('mini'), mx = mini.getContext('2d');
  const V = { hue: 265, intensity: .5, glitch: .12, pulse: 1 };
  let w, h, dpr, shake = 0, shift = 0, pulses = [], rings = [], parts = [];
  const R = Math.random;

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2); w = innerWidth; h = innerHeight;
    cv.width = w * dpr; cv.height = h * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  addEventListener('resize', resize); resize();
  const cx = () => w / 2, cy = () => h * .46, base = () => Math.min(w, h) * .17;

  function burst(n, px, py, speed, size, hueOff) {
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, s = (.3 + R()) * speed;
      parts.push({ x: px, y: py, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, k: .012 + R() * .02, size: size * (.5 + R()), hue: V.hue + hueOff + R() * 40 });
    }
  }
  V.params = p => Object.assign(V, p);
  V.note = i => {
    pulses.push({ sides: 3 + i % 6, r: base() * .5, life: 1, rot: R() * 3, hue: V.hue + i * 14 });
    burst(14, cx(), cy(), 4, 2.5, i * 10);
  };
  V.shock = () => { rings.push({ r: base(), life: 1, w: 5 }); };
  V.beat = () => { pulses.push({ sides: 6, r: base() * .4, life: .7, rot: 0, hue: V.hue }); };
  V.drum = t => {
    if (t === 'kick') { V.shock(); rings.push({ r: base() * .8, life: 1, w: 3 }); shake = 14; }
    else if (t === 'snare') { burst(70, cx(), cy(), 9, 2.2, 30); shake = 5; }
    else if (t === 'hat') { for (let i = 0; i < 22; i++) burst(1, R() * w, R() * h, .6, 1.6, 60); }
    else if (t === 'glitch') { shift = 1; shake = 6; }
  };

  function frame(t) {
    const A = window.AudioEngine, d = A && A.read();
    let bass = 0, high = 0;
    if (d) { for (let i = 0; i < 8; i++) bass += d.freq[i]; for (let i = 100; i < 250; i++) high += d.freq[i]; bass /= 8 * 255; high /= 150 * 255; }
    if (R() < V.glitch * .03) shift = Math.max(shift, .4);
    x.save();
    x.fillStyle = 'rgba(9,10,15,.22)'; x.fillRect(0, 0, w, h);
    if (shake > .3) { x.translate((R() - .5) * shake, (R() - .5) * shake); shake *= .86; }
    x.globalCompositeOperation = 'lighter';
    const r0 = base() * (1 + bass * .35), X = cx(), Y = cy();

    // 待機呼吸環
    const br = .5 + .5 * Math.sin(t * .002 * V.pulse);
    x.strokeStyle = `hsla(${V.hue},80%,60%,${.08 + br * .06})`; x.lineWidth = 1;
    x.beginPath(); x.arc(X, Y, r0 * (1.5 + br * .08), 0, 6.283); x.stroke();

    // 聲紋環（位移時拆成三色色偏）
    const N = 128, layers = shift > .1 ? [-1, 0, 1] : [0];
    layers.forEach(L => {
      x.strokeStyle = L ? `hsl(${V.hue + L * 70},95%,60%)` : `hsl(${V.hue},90%,68%)`;
      x.lineWidth = 1.6; x.beginPath();
      for (let i = 0; i <= N; i++) {
        const k = i % N, a = k / N * 6.283, v = d ? (d.wave[k * 4] - 128) / 128 : 0;
        const rr = r0 + v * r0 * (.3 + V.intensity * .5), ox = L * shift * 8;
        const px = X + Math.cos(a) * rr + ox, py = Y + Math.sin(a) * rr;
        i ? x.lineTo(px, py) : x.moveTo(px, py);
      }
      x.stroke();
    });

    // 放射頻譜
    if (d) for (let i = 0; i < 64; i++) {
      const a = i / 64 * 6.283, len = d.freq[i * 3] / 255 * r0 * (.6 + V.intensity);
      x.strokeStyle = `hsla(${V.hue + i * 1.5},90%,62%,.55)`; x.lineWidth = 2;
      x.beginPath(); x.moveTo(X + Math.cos(a) * r0 * 1.12, Y + Math.sin(a) * r0 * 1.12);
      x.lineTo(X + Math.cos(a) * (r0 * 1.12 + len), Y + Math.sin(a) * (r0 * 1.12 + len)); x.stroke();
    }

    // 幾何脈衝
    pulses = pulses.filter(p => p.life > .02);
    pulses.forEach(p => {
      p.r += (base() * 2.2 - p.r) * .06; p.life *= .94; p.rot += .01;
      x.strokeStyle = `hsla(${p.hue},90%,65%,${p.life})`; x.lineWidth = 2; x.beginPath();
      for (let i = 0; i <= p.sides; i++) { const a = p.rot + i / p.sides * 6.283; i ? x.lineTo(X + Math.cos(a) * p.r, Y + Math.sin(a) * p.r) : x.moveTo(X + Math.cos(a) * p.r, Y + Math.sin(a) * p.r); }
      x.stroke();
    });
    // 衝擊波
    rings = rings.filter(r => r.life > .02);
    rings.forEach(r => {
      r.r += 14; r.life *= .94; x.strokeStyle = `hsla(${V.hue},90%,65%,${r.life})`; x.lineWidth = r.w * r.life;
      x.beginPath(); x.arc(X, Y, r.r, 0, 6.283); x.stroke();
    });
    // 粒子
    parts = parts.filter(p => p.life > 0);
    parts.forEach(p => {
      p.x += p.vx; p.y += p.vy; p.vx *= .97; p.vy *= .97; p.life -= p.k;
      x.fillStyle = `hsla(${p.hue},90%,65%,${Math.max(p.life, 0)})`;
      x.beginPath(); x.arc(p.x, p.y, p.size, 0, 6.283); x.fill();
    });
    x.restore();

    // Glitch 切片位移
    if (shift > .05) {
      for (let i = 0; i < 5; i++) {
        const sy = R() * h, sh = 4 + R() * 40;
        x.drawImage(cv, 0, sy * dpr, w * dpr, sh * dpr, (R() - .5) * 80 * shift, sy, w, sh);
      }
      shift *= .9;
    }
    // 迷你頻譜
    mx.clearRect(0, 0, 200, 44);
    if (d) for (let i = 0; i < 40; i++) {
      const v = d.freq[i * 4] / 255 * 44; mx.fillStyle = `hsl(${V.hue + i * 2},85%,62%)`; mx.fillRect(i * 5, 44 - v, 3, v);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.Visual = V;
})();
