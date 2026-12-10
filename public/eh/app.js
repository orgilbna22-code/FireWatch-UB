{
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s) => document.querySelector(s);
  const seen = (el, fn, opts) => {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { fn(); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); fn(); } }, opts || { threshold: 0.35 });
    io.observe(el);
  };

  // Embers rising through the hero night
  const cv = $('#embers');
  const hero = $('#top');
  if (cv && cv.getContext) {
    const ctx = cv.getContext('2d');
    const sp = document.createElement('canvas');
    sp.width = sp.height = 32;
    const sx = sp.getContext('2d');
    const gr = sx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,226,190,1)');
    gr.addColorStop(0.22, 'rgba(255,160,70,.95)');
    gr.addColorStop(1, 'rgba(238,74,43,0)');
    sx.fillStyle = gr;
    sx.fillRect(0, 0, 32, 32);
    let W = 0, H = 0, parts = [], raf = 0, live = false;
    const mk = (init) => ({ x: Math.random() * W, y: init ? Math.random() * H : H + 16, r: 0.9 + Math.random() * 2.4, v: 0.22 + Math.random() * 0.65, w: Math.random() * 6.28, a: 0.35 + Math.random() * 0.6 });
    const size = () => {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      parts = Array.from({ length: W < 600 ? 24 : 44 }, () => mk(true));
    };
    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        const k = Math.max(0, Math.min(1, p.y / H));
        ctx.globalAlpha = p.a * (0.15 + 0.85 * k);
        const s = p.r * 8;
        ctx.drawImage(sp, p.x - s / 2, p.y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
    };
    const step = () => {
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.y -= p.v; p.w += 0.02; p.x += Math.sin(p.w) * 0.35;
        if (p.y < -16) parts[i] = mk(false);
      }
      draw();
      raf = live ? requestAnimationFrame(step) : 0;
    };
    const go = (on) => {
      live = on && !RM && !document.hidden;
      if (live && !raf) raf = requestAnimationFrame(step);
    };
    size();
    draw();
    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { size(); draw(); }, 150); });
    if ('IntersectionObserver' in window) {
      const heroIO = new IntersectionObserver((es) => go(es[0].isIntersecting));
      heroIO.observe(hero);
    } else go(true);
    document.addEventListener('visibilitychange', () => go(!document.hidden));
  }

  // Slim bar once the hero has scrolled away
  const bar = $('#bar');
  if (bar && hero && 'IntersectionObserver' in window) {
    const barIO = new IntersectionObserver((es) => {
      const show = !es[0].isIntersecting;
      bar.classList.toggle('on', show);
      if (show) bar.removeAttribute('inert'); else bar.setAttribute('inert', '');
    }, { threshold: 0.12 });
    barIO.observe(hero);
  }

  // 200 000 counting up
  const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const cnt = $('[data-count]');
  if (cnt) {
    const to = +cnt.dataset.count;
    seen(cnt, () => {
      if (RM) { cnt.textContent = fmt(to); return; }
      const t0 = performance.now(), dur = 1500;
      const tick = (t) => {
        const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        cnt.textContent = fmt(Math.round(to * e / 1000) * 1000);
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  // 70 of 100 dots light up
  const dots = $('#dots');
  if (dots) {
    dots.innerHTML = Array.from({ length: 100 }, (_, i) => `<i${i < 70 ? ` class="h" style="--d:${(i * 0.016).toFixed(3)}s"` : ''}></i>`).join('');
    seen(dots, () => dots.classList.add('on'));
  }

  // Reading the score: tap a level, the needle swings there
  const LV = [
    { s: 17, c: '#1BA784', t: 'Бага: өдөр тутмын галын аюулгүй байдлаа сахь.' },
    { s: 45, c: '#F2B10F', t: 'Дунд: зуух, яндан, цахилгаанаа шалга.' },
    { s: 65, c: '#F06A1D', t: 'Өндөр: галтай болгоомжтой бай, бэлэн бай.' },
    { s: 88, c: '#C3123A', t: 'Маш өндөр: задгай гал бүү гарга, 101-ийг санаж яв.' }
  ];
  const needle = $('#needle'), act = $('#act');
  const lvBtns = [...document.querySelectorAll('.levels button')];
  let cur = 1;
  const setLv = (i, move) => {
    cur = i;
    lvBtns.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    act.textContent = LV[i].t;
    act.style.borderLeftColor = LV[i].c;
    if (move && needle) needle.style.transform = `rotate(${LV[i].s * 1.8}deg)`;
  };
  lvBtns.forEach((b, i) => b.addEventListener('click', () => setLv(i, true)));
  setLv(cur, false);
  seen($('.gauge'), () => setLv(cur, true), { threshold: 0.5 });

  // Home checklist, kept only in this browser
  const KEY = 'fwub-eh-steps-v1';
  let done = [];
  try { done = JSON.parse(localStorage.getItem(KEY) || '[]'); if (!Array.isArray(done)) done = []; } catch (e) { done = []; }
  const cks = [...document.querySelectorAll('.ck')];
  const ring = $('#pring'), pnum = $('#pnum'), msg = $('#done');
  const paint = () => {
    let n = 0;
    cks.forEach((b) => { const on = done.includes(b.dataset.k); if (on) n++; b.setAttribute('aria-pressed', String(on)); });
    if (ring) ring.style.strokeDashoffset = String(100 - n / cks.length * 100);
    if (pnum) pnum.textContent = `${n}/${cks.length}`;
    if (msg) msg.hidden = n !== cks.length;
  };
  cks.forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.k;
    done = done.includes(k) ? done.filter((x) => x !== k) : done.concat(k);
    try { localStorage.setItem(KEY, JSON.stringify(done)); } catch (e) { /* private mode: still works for this visit */ }
    paint();
  }));
  paint();

  // Share with other parents
  const share = $('#share'), toast = $('#toast');
  const say = (t) => { toast.textContent = t; };
  if (share) share.addEventListener('click', async () => {
    const canon = document.querySelector('link[rel=canonical]');
    const url = window.top === window ? location.href.split('#')[0] : (canon ? canon.href : location.href);
    const data = { title: document.title, text: 'Хорооныхоо галын эрсдэлийг мэдэж, гэртээ хийх 4 алхмыг хараарай.', url };
    if (navigator.share) {
      try { await navigator.share(data); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); say('Холбоос хуулагдлаа. Чат руугаа буулгаад илгээгээрэй.'); }
    catch (e) { say('Холбоос: ' + url); }
  });
}
