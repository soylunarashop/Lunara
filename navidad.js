/* =====================================================
   LUNARA · NAVIDAD LUNAR  (luces + nieve)
   Solo actúa si <body class="xmas">
===================================================== */
(function () {
  if (!document.body.classList.contains("xmas")) return;

  const hero = document.querySelector(".hero");
  if (!hero) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- GUIRNALDA DE LUCES ---------- */
  const lightsEl = document.getElementById("xmasLights");
  const COLORS = ["#F0DDAE", "#E2557F", "#FBF6EE", "#7FBF9C"];

  function drawLights() {
    if (!lightsEl) return;

    const W = hero.clientWidth;
    const targetSeg = W < 600 ? 110 : 150;
    const segs = Math.max(2, Math.round(W / targetSeg));
    const segW = W / segs;
    const sag = 20;
    const perSeg = 5;

    let wire = "";
    let bulbs = "";
    let n = 0;

    for (let i = 0; i < segs; i++) {
      const x0 = i * segW;
      wire += `M${x0.toFixed(1)} 0Q${(x0 + segW / 2).toFixed(1)} ${sag * 2} ${(x0 + segW).toFixed(1)} 0`;

      for (let j = 1; j <= perSeg; j++) {
        const t = j / (perSeg + 1);
        const x = x0 + segW * t;
        const y = 4 * sag * t * (1 - t);
        const color = COLORS[n % COLORS.length];

        bulbs += `
          <g class="bulb t${n % 3}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">
            <circle cy="9" r="9" fill="${color}" opacity=".16"/>
            <rect x="-1.6" y="0" width="3.2" height="3" rx="1" fill="#9A7634"/>
            <ellipse cy="8" rx="3" ry="4.4" fill="${color}"/>
          </g>`;
        n++;
      }
    }

    lightsEl.innerHTML = `
      <svg viewBox="0 0 ${W} 60" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d="${wire}" fill="none" stroke="rgba(216,182,118,.6)" stroke-width="1.2"/>
        ${bulbs}
      </svg>`;
  }

  drawLights();

  let resizeTimer;
  // En el celular, al hacer scroll la barra del navegador aparece/desaparece y
  // dispara "resize" solo por el alto. Solo reaccionamos si cambió el ANCHO.
  let lightsTimer, lightsW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(lightsTimer);
    lightsTimer = setTimeout(() => {
      if (window.innerWidth === lightsW) return;
      lightsW = window.innerWidth;
      drawLights();
    }, 150);
  });


  /* ---------- PAPÁ NOEL: los renos tiran y el trineo los sigue (física) ----------
     Cada 8 s cruzan el hero. Los renos van en una curva en S con una arrancada
     y pequeños tirones de galope; el trineo es otro cuerpo con inercia, unido por
     una cuerda elástica: llega más tarde, se estira al arrancar, se afloja cuando
     los renos aflojan y se inclina con las aceleraciones. */
  (function santaPhysics() {
    if (reduceMotion) return;
    const parade = hero.querySelector(".santa-parade");
    if (!parade) return;
    const svg = parade.querySelector("svg");
    const gSleigh = svg && svg.querySelector("#paradeSleigh");
    const units = svg ? Array.from(svg.querySelectorAll(".parade-unit")) : [];
    if (!gSleigh || units.length !== 3) return;

    const CYCLE = 8000, DELAY = 400, PASS_DURATION = 4;
    const PAD_ART = 45, VB_H = 280;            // margen vertical del lienzo (unidades del dibujo)
    const SL_C = [110, 115];                   // centro de giro del trineo
    const HITCH_X = 205, TEAM_HITCH_X = 290;   // enganche del trineo / pecho del primer reno
    const L = 88;                              // largo de la cuerda en reposo
    const KX = 45, CX = 5.5, CD = 1.0;         // rigidez, amortiguación y fricción del aire
    const KY = 55, CY = 9;                     // el trineo sigue la curva con un resorte vertical
    const KP = 80, CP = 11, PITCH_ACC = 0.00030;
    const AMP = 24;

    const tx = units.map(u => +u.dataset.tx);
    const ty = units.map(u => +u.dataset.ty);
    const ropeEl = id => svg.querySelector("#" + id);

    // [elemento, punto A, punto B, holgura]  — s = trineo, u = reno (índice, x, y locales)
    const ropes = [
      ["pTr0", ["s", 205, 123], ["u", 0, 18, 7], 0.03],
      ["pTr1", ["u", 0, 28, 6], ["u", 1, -28, 5], 0.02],
      ["pTr2", ["u", 1, 28, 5], ["u", 2, -28, 5], 0.02],
      ["pRn0", ["s", 213, 89], ["u", 0, -6, -16], 0.06],
      ["pRn1", ["u", 0, -6, -16], ["u", 1, -6, -16], 0.06],
      ["pRn2", ["u", 1, -6, -16], ["u", 2, -6, -16], 0.06]
    ].map(r => ({ el: ropeEl(r[0]), a: r[1], b: r[2], slack: r[3], L0: 0 }));

    let k = 1, Wau = 1500, lam = 900, passTarget = 0;
    let Xt, Vt, Xs, Vs, Ys, Vy, th, om, ax, tm, done;
    let st = { xs: [], ys: [], as: [] };       // estado dibujado de cada reno

    const smooth = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
    const ywave = x => -AMP * Math.sin(2 * Math.PI * x / lam);
    const slopeAng = x => Math.atan(-AMP * 2 * Math.PI / lam * Math.cos(2 * Math.PI * x / lam));
    const deg = r => (r * 180 / Math.PI).toFixed(2);
    const f1 = n => n.toFixed(1);

    function layout() {
      const vw = window.innerWidth;
      const sw = vw <= 600 ? 360 : Math.min(560, Math.max(360, vw * 0.44));
      k = sw / 654;
      Wau = hero.clientWidth / k;
      svg.setAttribute("viewBox", `0 ${-PAD_ART} ${Wau.toFixed(1)} ${VB_H}`);
      parade.style.setProperty("--pad", (PAD_ART * k).toFixed(1) + "px");
      lam = Math.min(1000, Math.max(620, Wau * 0.7));
      passTarget = Wau + 700;
    }

    function point(d, rest) {
      if (d[0] === "s") {
        if (rest) return [d[1], d[2]];
        const c = Math.cos(th), s = Math.sin(th);
        const px = d[1] - SL_C[0], py = d[2] - SL_C[1];
        return [Xs + SL_C[0] + c * px - s * py, Ys + SL_C[1] + s * px + c * py];
      }
      const i = d[1];
      if (rest) return [tx[i] + d[2], ty[i] + d[3]];
      const a = st.as[i], c = Math.cos(a), s = Math.sin(a);
      return [st.xs[i] + c * d[2] - s * d[3], st.ys[i] + s * d[2] + c * d[3]];
    }

    ropes.forEach(r => {
      const a = point(r.a, true), b = point(r.b, true);
      r.L0 = Math.hypot(b[0] - a[0], b[1] - a[1]) * (1 + r.slack);
    });

    function ropePath(a, b, L0) {
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d >= L0 * 0.995) return `M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}`;
      const sag = Math.sqrt(L0 * L0 - d * d) * 0.45;
      return `M${f1(a[0])} ${f1(a[1])}Q${f1((a[0] + b[0]) / 2)} ${f1((a[1] + b[1]) / 2 + sag)} ${f1(b[0])} ${f1(b[1])}`;
    }

    function init() {
      Xt = -568; Vt = 0;
      Xs = Xt + TEAM_HITCH_X - L - HITCH_X; Vs = 0;
      Ys = ywave(Xs + SL_C[0]); Vy = 0;
      th = slopeAng(Xs + SL_C[0]); om = 0; ax = 0;
      tm = 0; done = false;
    }

    function step(dt) {
      tm += dt;
      // Movimiento con curva suave y duración exacta: comienza y termina sin salto.
      const u = Math.max(0, Math.min(1, tm / PASS_DURATION));
      const startX = -568;
      const distance = passTarget - startX;
      Vt = distance * 6 * u * (1 - u) / PASS_DURATION;
      Xt += Vt * dt;
      if (tm >= PASS_DURATION) Xt = passTarget;

      // trineo: masa con inercia unida por una cuerda (solo tira, no empuja)
      const stretch = (Xt + TEAM_HITCH_X) - (Xs + HITCH_X) - L;
      let F = stretch > 0 ? KX * stretch + CX * (Vt - Vs) : 0;
      if (F < 0) F = 0;
      ax = F - CD * Vs;
      Vs += ax * dt; Xs += Vs * dt;

      // el trineo sigue la misma curva, pero con un resorte: llega con retraso
      Vy += (KY * (ywave(Xs + SL_C[0]) - Ys) - CY * Vy) * dt;
      Ys += Vy * dt;

      // cabeceo: sigue la pendiente y se levanta de punta al arrancar
      const target = slopeAng(Xs + SL_C[0]) - PITCH_ACC * ax;
      om += (KP * (target - th) - CP * om) * dt;
      th = Math.max(-0.2, Math.min(0.2, th + om * dt));

      // Mantener visible el trineo hasta que también haya salido del hero.
      if (tm >= PASS_DURATION && Xs - 130 > Wau) done = true;
    }

    function render() {
      for (let i = 0; i < 3; i++) {
        const x = Xt + tx[i];
        st.xs[i] = x;
        st.ys[i] = ty[i] + ywave(x);
        st.as[i] = slopeAng(x);
        units[i].setAttribute("transform", `translate(${f1(st.xs[i])} ${f1(st.ys[i])}) rotate(${deg(st.as[i])})`);
      }
      gSleigh.setAttribute("transform",
        `translate(${f1(Xs)} ${f1(Ys)}) rotate(${deg(th)} ${SL_C[0]} ${SL_C[1]})`);
      ropes.forEach(r => r.el.setAttribute("d", ropePath(point(r.a), point(r.b), r.L0)));
    }

    let t0 = performance.now() + DELAY, pausedAt = 0;
    let lastCyc = -1, timer = 0, raf = 0, active = true;

    function wake(ms) {
      clearTimeout(timer);
      timer = setTimeout(() => { raf = requestAnimationFrame(frame); }, Math.max(0, ms));
    }

    function frame(now) {
      raf = 0;
      if (!active) return;
      const ph = now - t0;
      if (ph < 0) {
        parade.classList.remove("is-visible");
        parade.style.visibility = "hidden";
        wake(-ph);
        return;
      }
      const cyc = Math.floor(ph / CYCLE);
      const t = (ph % CYCLE) / 1000;
      if (cyc !== lastCyc) { init(); lastCyc = cyc; }
      if (done) {
        parade.classList.remove("is-visible");
        parade.style.visibility = "hidden";
        wake(CYCLE - (ph % CYCLE));
        return;
      }
      const H = 1 / 60;
      // Limitar la recuperación evita ráfagas largas de cálculo tras cambios de pestaña.
      const targetTime = Math.min(t, tm + 0.05);
      while (tm < targetTime && !done) step(Math.min(H, targetTime - tm));
      render();
      parade.classList.add("is-visible");
      parade.style.visibility = "visible";
      raf = requestAnimationFrame(frame);
    }

    layout();
    parade.classList.add("is-physics");
    init();

    let rt, paradeW = window.innerWidth;
    window.addEventListener("resize", () => {
      clearTimeout(rt);
      rt = setTimeout(() => {
        if (window.innerWidth === paradeW) return;
        paradeW = window.innerWidth;
        layout();
      }, 150);
    });

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(entries => {
        active = entries[0].isIntersecting;
        if (active) {
          if (pausedAt) {
            t0 += performance.now() - pausedAt;
            pausedAt = 0;
          }
          if (!raf) wake(0);
        } else {
          if (!pausedAt) pausedAt = performance.now();
          clearTimeout(timer);
          if (raf) cancelAnimationFrame(raf);
          raf = 0;
          parade.classList.remove("is-visible");
          parade.style.visibility = "hidden";
        }
      }).observe(hero);
    }
    wake(0);
  })();

  /* ---------- NIEVE ---------- */
  const canvas = document.getElementById("xmasSnow");
  if (!canvas || reduceMotion) return;

  const ctx = canvas.getContext("2d");
  let w = 0, h = 0, dpr = 1, flakes = [], running = false, rafId = 0;

  function resize(keepFlakes) {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = hero.clientWidth;
    h = hero.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (keepFlakes && flakes.length) {
      // Solo cambió el alto (barra del navegador en el celular): conservamos
      // los copos para que la nieve no se reinicie.
      flakes.forEach(f => { if (f.x > w) f.x = Math.random() * w; });
      return;
    }

    const count = w < 600 ? 28 : 55;
    flakes = Array.from({ length: count }, () => makeFlake(true));
  }

  function makeFlake(randomY) {
    return {
      x: Math.random() * w,
      y: randomY ? Math.random() * h : -10,
      r: 0.8 + Math.random() * 2.2,
      vy: 0.25 + Math.random() * 0.55,
      drift: Math.random() * Math.PI * 2,
      alpha: 0.35 + Math.random() * 0.5
    };
  }

  function frame() {
    ctx.clearRect(0, 0, w, h);

    for (const f of flakes) {
      f.y += f.vy;
      f.drift += 0.012;
      f.x += Math.sin(f.drift) * 0.35;

      if (f.y > h + 10) Object.assign(f, makeFlake(false));

      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${f.alpha})`;
      ctx.fill();
    }

    rafId = requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    running = true;
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(rafId);
  }

  resize();
  let snowW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const widthChanged = window.innerWidth !== snowW;
      snowW = window.innerWidth;
      resize(!widthChanged);
    }, 150);
  });

  // La nieve solo corre mientras el hero está visible
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(entries => {
      entries[0].isIntersecting ? start() : stop();
    }).observe(hero);
  } else {
    start();
  }
})();
