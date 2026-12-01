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
     Dos tipos de pasada:
       · NORMAL: cada 8 s, rápida (4 s), sin pancarta (como siempre).
       · CÓDIGO: cuando hay un código de descuento vigente (se programa en el panel
         admin), esa pasada es mucho más lenta, el trineo arrastra una pancarta con el
         código y al tocar/clicar a Papá Noel el código se copia al portapapeles.
     Cada visitante ve la pasada con código UNA sola vez por código programado. */
  (function santaPhysics() {
    if (reduceMotion) return;
    const parade = hero.querySelector(".santa-parade");
    if (!parade) return;
    const svg = parade.querySelector("svg");
    const gSleigh = svg && svg.querySelector("#paradeSleigh");
    const units = svg ? Array.from(svg.querySelectorAll(".parade-unit")) : [];
    if (!gSleigh || units.length !== 3) return;

    const SVG_NS = "http://www.w3.org/2000/svg";

    /* ===== AJUSTES QUE PUEDES CAMBIAR ===== */
    const CYCLE = 8000, DELAY = 400, PASS_DURATION = 4;   // pasada normal (igual que antes)
    const CODE_SPEED_MOBILE = 70;      // velocidad en pantalla (px/s) de la pasada con código en celular
    const CODE_SPEED_DESKTOP = 150;    // ídem en computador (en tablets se interpola)
    const CODE_MIN_DUR = 12;           // duración mínima de la pasada con código (segundos)
    const CODE_MAX_DUR = 30;           // duración máxima
    const CODE_GAP_AFTER = 4000;       // pausa (ms) después de la pasada con código
    const HOVER_SLOW = 0.3;            // al pasar el mouse por Papá Noel va a esta fracción de velocidad
    /* ====================================== */

    const PAD_ART = 45, VB_H = 280;            // margen vertical del lienzo (unidades del dibujo)
    const SL_C = [110, 115];                   // centro de giro del trineo
    const HITCH_X = 205, TEAM_HITCH_X = 290;   // enganche del trineo / pecho del primer reno
    const L = 88;                              // largo de la cuerda en reposo
    const KX = 45, CX = 5.5, CD = 1.0;         // rigidez, amortiguación y fricción del aire
    const KY = 55, CY = 9;                     // el trineo sigue la curva con un resorte vertical
    const KP = 80, CP = 11, PITCH_ACC = 0.00030;
    const AMP = 24;
    const START_X = -568;
    const BANNER_ANCHOR = [12, 100];           // punto de la parte trasera del trineo donde se ata la pancarta
    const RAMP = 0.12;                         // fracción de arranque/frenado suave en la pasada con código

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

    // Estado de la pasada actual
    let curKind = "normal", curDur = PASS_DURATION, curTarget = 0;
    let banner = null, bth = 0, bom = 0;
    let activeCode = null;                     // código de la pasada en curso
    let timeTarget = 1, timeScale = 1;         // cámara lenta al pasar el mouse

    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const smooth = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
    const ywave = x => -AMP * Math.sin(2 * Math.PI * x / lam);
    const slopeAng = x => Math.atan(-AMP * 2 * Math.PI / lam * Math.cos(2 * Math.PI * x / lam));
    const deg = r => (r * 180 / Math.PI).toFixed(2);
    const f1 = n => n.toFixed(1);
    const isTouch = window.matchMedia && window.matchMedia("(hover: none)").matches;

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

    /* ---------- Zonas clicables (solo activas en la pasada con código) ---------- */
    function addHit(parent, x, y, w, h) {
      const r = document.createElementNS(SVG_NS, "rect");
      r.setAttribute("class", "santa-hit");
      r.setAttribute("x", x); r.setAttribute("y", y);
      r.setAttribute("width", w); r.setAttribute("height", h);
      r.setAttribute("fill", "transparent");
      parent.appendChild(r);
    }
    addHit(gSleigh, -6, 10, 244, 160);                 // trineo + Papá Noel
    units.forEach(u => addHit(u, -52, -76, 122, 128)); // cada reno

    /* ---------- Pancarta ---------- */
    function mk(name, attrs) {
      const e = document.createElementNS(SVG_NS, name);
      for (const key in attrs) e.setAttribute(key, attrs[key]);
      return e;
    }

    function removeBanner() {
      if (banner) { banner.g.remove(); banner = null; }
    }

    function buildBanner(code) {
      removeBanner();
      const H = Math.max(64, 54 / k);                  // alto: mínimo ~54 px en pantalla
      const gap = 46, notch = H * 0.22, padX = H * 0.34;
      const maxW = Math.max(260, Wau * 0.75);
      const hintFs = Math.max(15, 14 / k);

      const g = mk("g", { class: "santa-banner" });
      const rope = mk("path", {
        class: "banner-rope",
        d: `M0 0L${-gap} ${f1(-H / 2 + 6)}M0 0L${-gap} ${f1(H / 2 - 6)}`
      });
      const body = mk("path", { class: "banner-body" });
      const inner = mk("path", { class: "banner-inner" });
      const cap = mk("text", { class: "banner-cap", "text-anchor": "middle" });
      const txt = mk("text", { class: "banner-code", "text-anchor": "middle" });
      const hint = mk("text", { class: "banner-hint", "text-anchor": "middle" });
      cap.textContent = "TU CÓDIGO";
      txt.textContent = code.codigo;
      hint.textContent = isTouch ? "Toca a Papá Noel para copiarlo" : "Haz clic en Papá Noel para copiarlo";
      g.append(rope, body, inner, cap, txt, hint);
      svg.insertBefore(g, gSleigh);                    // detrás del trineo

      // Tamaño del texto: el código manda el ancho de la pancarta
      let fs = H * 0.5;
      txt.setAttribute("font-size", f1(fs));
      const measure = () => {
        let w = 0;
        try { w = txt.getComputedTextLength(); } catch (e) { /* sin medida */ }
        return w || code.codigo.length * fs * 0.68;
      };
      let tl = measure();
      let W = tl + 2 * padX + notch;
      if (W > maxW) {
        fs *= (maxW - 2 * padX - notch) / tl;
        txt.setAttribute("font-size", f1(fs));
        tl = measure();
        W = tl + 2 * padX + notch;
      }
      W = Math.max(W, 220);

      const x0 = -gap - W, x1 = -gap;
      const cx = x0 + (W + notch) / 2;
      body.setAttribute("d",
        `M${f1(x1)} ${f1(-H / 2)}L${f1(x0)} ${f1(-H / 2)}L${f1(x0 + notch)} 0L${f1(x0)} ${f1(H / 2)}L${f1(x1)} ${f1(H / 2)}Z`);
      const i = 6;
      inner.setAttribute("d",
        `M${f1(x1 - i)} ${f1(-H / 2 + i)}L${f1(x0 + i)} ${f1(-H / 2 + i)}L${f1(x0 + notch + i / 2)} 0L${f1(x0 + i)} ${f1(H / 2 - i)}L${f1(x1 - i)} ${f1(H / 2 - i)}Z`);
      cap.setAttribute("font-size", f1(Math.max(10, H * 0.16)));
      cap.setAttribute("x", f1(cx)); cap.setAttribute("y", f1(-H * 0.17));
      txt.setAttribute("x", f1(cx)); txt.setAttribute("y", f1(H * 0.30));
      hint.setAttribute("font-size", f1(hintFs));
      hint.setAttribute("x", f1(cx)); hint.setAttribute("y", f1(H / 2 + hintFs + 12));
      addHit(g, x0 - 14, -H / 2 - 14, W + gap + 28, H + hintFs * 2 + 44);

      banner = { g, cap, len: gap + W };
    }

    /* ---------- Copiar al portapapeles + aviso ---------- */
    async function copyText(text) {
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch (e) { /* probamos el método alterno */ }
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px;";
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        const ok = document.execCommand("copy");
        ta.remove();
        return ok;
      } catch (e) {
        return false;
      }
    }

    let toastEl = null, toastTimer = 0;
    function showToast(title, sub) {
      if (!toastEl) {
        toastEl = document.createElement("div");
        toastEl.className = "santa-toast";
        toastEl.setAttribute("role", "status");
        toastEl.setAttribute("aria-live", "polite");
        document.body.appendChild(toastEl);
      }
      toastEl.innerHTML = "";
      const t = document.createElement("strong");
      t.textContent = title;
      toastEl.appendChild(t);
      if (sub) {
        const s = document.createElement("span");
        s.textContent = sub;
        toastEl.appendChild(s);
      }
      void toastEl.offsetWidth;                        // reinicia la transición
      toastEl.classList.add("is-on");
      document.body.classList.add("santa-toast-on");      // sube el botón de reclamo para no taparlo
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastEl.classList.remove("is-on");
        document.body.classList.remove("santa-toast-on");
      }, 5000);
    }

    let capTimer = 0;
    svg.addEventListener("click", async () => {
      if (curKind !== "code" || !activeCode) return;
      const code = activeCode;
      if (!code.preview && serverNow() >= code.fin) return;   // el plazo terminó (p. ej. pestaña congelada): no se copia
      const ok = await copyText(code.codigo);
      if (!code.preview) startClaim(code);          // el botón de reclamo aparece al tocar/copiar
      if (ok) {
        showToast(`¡Código ${code.codigo} copiado!`, code.descripcion || "");
        if (banner) {
          banner.cap.textContent = "¡COPIADO!";
          banner.g.classList.add("is-copied");
          clearTimeout(capTimer);
          capTimer = setTimeout(() => {
            if (banner) { banner.cap.textContent = "TU CÓDIGO"; banner.g.classList.remove("is-copied"); }
          }, 1800);
        }
      } else {
        showToast(`Tu código es ${code.codigo}`, "No pudimos copiarlo solo. Mantén presionado para copiarlo.");
      }
    });

    // En computador, al pasar el mouse por Papá Noel se mueve en cámara lenta
    svg.addEventListener("pointerover", e => {
      if (e.pointerType === "mouse" && curKind === "code") timeTarget = HOVER_SLOW;
    });
    svg.addEventListener("pointerout", e => {
      if (e.pointerType === "mouse") timeTarget = 1;
    });

    /* ---------- Alerta de Papá Noel + reclamo del descuento ---------- */
    const CLAIM_MINUTES = 5;                       // cuánto dura el botón en pantalla
    const CLAIM_KEY = "lunara_santa_reclamo";
    let waNumber = "", alertEl = null, claimBtn = null, claimTimer = 0, claimState = null, modalEl = null;

    function hideAlert() { if (alertEl) alertEl.classList.remove("is-on"); }
    function showAlert() {
      if (!alertEl) {
        alertEl = document.createElement("div");
        alertEl.className = "santa-alert";
        alertEl.setAttribute("role", "alert");
        const txt = document.createElement("span");
        txt.textContent = "🎅 ¡Papá Noel va a pasar con un código de descuento! Sube al inicio para atraparlo.";
        const b = document.createElement("button");
        b.type = "button"; b.textContent = "Subir";
        b.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
        alertEl.append(txt, b);
        document.body.appendChild(alertEl);
      }
      void alertEl.offsetWidth;
      alertEl.classList.add("is-on");
    }

    const saveClaim = () => { try { sessionStorage.setItem(CLAIM_KEY, JSON.stringify(claimState)); } catch (e) { /* sin storage */ } };
    function closeModal() { if (modalEl) { modalEl.remove(); modalEl = null; } }
    function clearClaim() {
      clearTimeout(claimTimer); claimState = null; closeModal();
      try { sessionStorage.removeItem(CLAIM_KEY); } catch (e) { /* sin storage */ }
      if (claimBtn) claimBtn.classList.remove("is-on");
    }

    function showClaimBtn() {
      if (!claimState) return;
      if (!claimState.won) {
        const left = claimState.hasta - Date.now();
        if (left <= 0) { clearClaim(); return; }
        clearTimeout(claimTimer);
        claimTimer = setTimeout(clearClaim, left);
      }
      if (!claimBtn) {
        claimBtn = document.createElement("button");
        claimBtn.type = "button";
        claimBtn.className = "santa-claim-btn";
        claimBtn.addEventListener("click", openClaim);
        document.body.appendChild(claimBtn);
      }
      claimBtn.textContent = claimState.won ? "💬 Enviar mi mensaje por WhatsApp" : "🎁 Reclamar mi descuento";
      void claimBtn.offsetWidth;
      claimBtn.classList.add("is-on");
    }

    function startClaim(code) {
      if (claimState && (claimState.won || claimState.id === code.id)) { showClaimBtn(); return; }   // no reinicia los 5 min
      claimState = { id: code.id, codigo: code.codigo, hasta: Date.now() + CLAIM_MINUTES * 60000 };
      saveClaim(); showClaimBtn();
    }
    function restoreClaim() {
      try {
        const d = JSON.parse(sessionStorage.getItem(CLAIM_KEY) || "null");
        if (d && (d.won || d.hasta > Date.now())) { claimState = d; showClaimBtn(); if (d.won && d.opened) setTimeout(askSent, 800); }
      } catch (e) { /* nada que restaurar */ }
    }

    function buildModal() {
      modalEl = document.createElement("div");
      modalEl.className = "santa-modal";
      modalEl.innerHTML =
        '<div class="santa-modal__card" role="dialog" aria-modal="true">' +
        '<button type="button" class="santa-modal__x" aria-label="Cerrar">×</button></div>';
      modalEl.addEventListener("click", e => { if (e.target === modalEl) closeModal(); });
      modalEl.querySelector(".santa-modal__x").addEventListener("click", closeModal);
      document.body.appendChild(modalEl);
      return modalEl.querySelector(".santa-modal__card");
    }

    function showWin() {
      const card = modalEl ? modalEl.querySelector(".santa-modal__card") : buildModal();
      card.querySelectorAll(":scope > :not(.santa-modal__x)").forEach(n => n.remove());
      const h = document.createElement("h3"); h.textContent = "¡Ganaste el descuento! 🎉";
      const p = document.createElement("p");
      p.className = "santa-modal__p";
      p.textContent = "Fuiste la primera persona en enviar el código correcto. Toca el botón para escribirnos por WhatsApp y aplicarte el descuento.";
      const a = document.createElement("a");
      a.className = "santa-modal__go"; a.href = claimState.url; a.target = "_blank"; a.rel = "noopener";
      a.textContent = "Enviar mensaje por WhatsApp";
      a.addEventListener("click", markOpened);      // no se cancela: WhatsApp se abre normal
      card.append(h, p, a);
    }

    function showLost(title, text) {
      const card = modalEl ? modalEl.querySelector(".santa-modal__card") : buildModal();
      card.querySelectorAll(":scope > :not(.santa-modal__x)").forEach(n => n.remove());
      const h = document.createElement("h3"); h.textContent = title;
      const p = document.createElement("p"); p.className = "santa-modal__p"; p.textContent = text;
      const b = document.createElement("button");
      b.type = "button"; b.className = "santa-modal__go"; b.textContent = "Cerrar";
      b.addEventListener("click", closeModal);
      card.append(h, p, b);
    }

    function markOpened() {
      if (claimState && claimState.won) { claimState.opened = true; saveClaim(); }
    }

    // Al volver a la tienda después de abrir WhatsApp: ¿ya lo envió?
    function askSent() {
      if (!claimState || !claimState.won || !claimState.opened) return;
      claimState.opened = false;                    // no volver a preguntar hasta que abra WhatsApp otra vez
      saveClaim();
      const card = modalEl ? modalEl.querySelector(".santa-modal__card") : buildModal();
      card.querySelectorAll(":scope > :not(.santa-modal__x)").forEach(n => n.remove());
      const h = document.createElement("h3"); h.textContent = "¿Ya enviaste el mensaje?";
      const p = document.createElement("p"); p.className = "santa-modal__p";
      p.textContent = "Necesitamos tu mensaje por WhatsApp para aplicarte el descuento.";
      const yes = document.createElement("button");
      yes.type = "button"; yes.className = "santa-modal__go"; yes.textContent = "Sí, ya lo envié";
      yes.addEventListener("click", clearClaim);    // el botón desaparece del todo
      const again = document.createElement("a");
      again.className = "santa-modal__go santa-modal__alt"; again.href = claimState.url;
      again.target = "_blank"; again.rel = "noopener"; again.textContent = "No, abrir WhatsApp otra vez";
      again.addEventListener("click", markOpened);
      card.append(h, p, yes, again);
    }

    function openClaim() {
      if (!claimState || modalEl) return;
      if (claimState.won) { showWin(); return; }
      const card = buildModal();
      const wrap = document.createElement("div");
      wrap.innerHTML =
        '<h3>Reclama tu descuento</h3>' +
        '<p class="santa-modal__p">Solo una persona se lo lleva: la primera que envíe el código correcto.</p>' +
        '<label>Tu nombre<input class="js-n" type="text" maxlength="60" autocomplete="name" placeholder="Nombre y apellido"></label>' +
        '<label>Código que copiaste<input class="js-c" type="text" maxlength="24" autocapitalize="characters" autocomplete="off" placeholder="Pega aquí el código"></label>' +
        '<p class="santa-modal__err js-e" role="alert"></p>' +
        '<button type="button" class="santa-modal__go js-go">Verificar y reclamar</button>';
      card.append(...wrap.childNodes);
      const $q = s => card.querySelector(s);
      const go = $q(".js-go"), err = $q(".js-e");
      go.addEventListener("click", async () => {
        const nombre = $q(".js-n").value.trim(), codigo = $q(".js-c").value.trim();
        err.textContent = "";
        if (nombre.length < 2) { err.textContent = "Escribe tu nombre."; return; }
        if (!codigo) { err.textContent = "Pega el código que copiaste."; return; }
        go.disabled = true; go.textContent = "Verificando…";
        try {
          const { data, error } = await client.rpc("santa_reclamar", { p_id: claimState.id, p_codigo: codigo, p_nombre: nombre });
          if (error) throw error;
          if (data && data.ok) {
            const msg = `Hola Lunara 🎅 Soy ${nombre} y gané el descuento de Papá Noel con el código ${data.codigo}. Referencia: ${data.ref}`;
            clearTimeout(claimTimer);                    // ganó: el botón de WhatsApp ya no vence a los 5 min
            claimState = { won: true, url: `https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}` };
            saveClaim(); showClaimBtn(); showWin();
            return;
          }
          const motivo = data && data.motivo;
          const msgs = {
            nombre: "Escribe tu nombre.",
            codigo: "Ese código no es correcto. Revisa que sea el mismo que copiaste.",
            reclamado: "Otra persona fue más rápida y ya reclamó este descuento. ¡Atenta al próximo!",
            expirado: "El tiempo para reclamar este código terminó."
          };
          if (motivo === "reclamado" || motivo === "expirado") {
            if (claimBtn) claimBtn.classList.remove("is-on");
            clearTimeout(claimTimer);
            try { sessionStorage.removeItem(CLAIM_KEY); } catch (e) { /* sin storage */ }
            claimState = null;
            showLost(motivo === "reclamado" ? "Otra persona fue más rápida" : "Se acabó el tiempo", msgs[motivo]);
            return;
          }
          err.textContent = msgs[motivo] || "No pudimos verificar el código. Inténtalo de nuevo.";
        } catch (e) {
          err.textContent = "No pudimos verificar el código. Revisa tu conexión e inténtalo de nuevo.";
        }
        go.disabled = false; go.textContent = "Verificar y reclamar";
      });
    }

    /* ---------- Códigos programados (Supabase) ---------- */
    const SEEN_KEY = "lunara_santa_visto";
    const getSeen = () => { try { return localStorage.getItem(SEEN_KEY); } catch (e) { return null; } };
    const setSeen = id => { try { localStorage.setItem(SEEN_KEY, id); } catch (e) { /* sin storage */ } };

    let client = null, pending = null, serverOffset = 0, refreshTimer = 0;
    const serverNow = () => Date.now() + serverOffset;

    async function refresh() {
      clearTimeout(refreshTimer);
      let next = 5 * 60 * 1000;
      try {
        const { data, error } = await client.rpc("santa_estado");
        if (error) throw error;
        serverOffset = Date.parse(data.ahora) - Date.now();   // hora del servidor, no la del celular
        const cur = data.actual;
        if (cur && cur.id !== getSeen()) {
          pending = {
            id: cur.id, codigo: cur.codigo, descripcion: cur.descripcion || "",
            fin: Date.parse(cur.fin), preview: false
          };
          kick();
          setTimeout(() => { if (pending && !pending.preview) showAlert(); }, 1500);
        } else if (!pending || !pending.preview) {
          pending = null;
          hideAlert();
        }
        const waits = [];
        if (data.proximo_inicio) waits.push(Date.parse(data.proximo_inicio) - serverNow() + 800);
        if (cur) waits.push(Date.parse(cur.fin) - serverNow() + 800);
        if (waits.length) next = Math.min(next, ...waits);
      } catch (e) {
        console.warn("Papá Noel: no se pudo consultar el código de descuento.", e);
      }
      refreshTimer = setTimeout(refresh, Math.max(3000, next));
    }

    // Vista previa para el administrador: index.html?santa_preview=<id> (solo con sesión iniciada)
    async function loadPreview(id) {
      try {
        const { data: { session } } = await client.auth.getSession();
        if (!session) return;
        const { data, error } = await client
          .from("codigos_santa").select("id,codigo,descripcion").eq("id", id).single();
        if (error || !data) return;
        pending = { id: data.id, codigo: data.codigo, descripcion: data.descripcion || "", fin: Infinity, preview: true };
        kick();
      } catch (e) { /* sin vista previa */ }
    }

    window.LunaraSanta = {
      connect(supabaseClient, opts) {
        if (!supabaseClient || client) return;
        client = supabaseClient;
        waNumber = (opts && opts.whatsapp) || "";
        restoreClaim();
        document.addEventListener("visibilitychange", () => { if (!document.hidden) askSent(); });
        const preview = new URLSearchParams(location.search).get("santa_preview");
        if (preview) loadPreview(preview);
        refresh();
        document.addEventListener("visibilitychange", () => {
          if (!document.hidden) refresh();
        });
      }
    };

    /* ---------- Simulación ---------- */
    function init() {
      Xt = START_X; Vt = 0;
      Xs = Xt + TEAM_HITCH_X - L - HITCH_X; Vs = 0;
      Ys = ywave(Xs + SL_C[0]); Vy = 0;
      th = slopeAng(Xs + SL_C[0]); om = 0; ax = 0;
      bth = banner ? slopeAng(Xs + BANNER_ANCHOR[0] - banner.len / 2) : 0; bom = 0;
      tm = 0; done = false;
    }

    // Pasada con código: arranca suave, velocidad constante, frena suave (posición exacta)
    function codeProfile(u) {
      const a = RAMP;
      let cum, f;
      if (u < a) { const x = u / a; cum = a * (x * x * x - x * x * x * x / 2); f = smooth(x); }
      else if (u <= 1 - a) { cum = a / 2 + (u - a); f = 1; }
      else { const y = (1 - u) / a; cum = (1 - a) - a * (y * y * y - y * y * y * y / 2); f = smooth(y); }
      return [cum / (1 - a), f / (1 - a)];
    }

    function step(dt) {
      tm += dt;
      const u = clamp(tm / curDur, 0, 1);
      const distance = curTarget - START_X;
      if (curKind === "code") {
        const p = codeProfile(u);
        Vt = distance * p[1] / curDur;
        Xt = START_X + distance * p[0];
      } else {
        // Curva suave y duración exacta: comienza y termina sin salto.
        Vt = distance * 6 * u * (1 - u) / curDur;
        Xt += Vt * dt;
        if (tm >= curDur) Xt = curTarget;
      }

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

      // pancarta: cuelga detrás, sigue la curva con retraso y ondea suavemente
      if (banner) {
        const bt = slopeAng(Xs + BANNER_ANCHOR[0] - banner.len / 2) + 0.05 * Math.sin(tm * 4.3);
        bom += (30 * (bt - bth) - 5 * bom) * dt;
        bth = clamp(bth + bom * dt, -0.4, 0.4);
      }

      // Mantener visible hasta que el trineo (y la pancarta) hayan salido del hero.
      const margin = banner ? Math.max(130, banner.len + 18) : 130;
      if (tm >= curDur && Xs - margin > Wau) done = true;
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
      if (banner) {
        const p = point(["s", BANNER_ANCHOR[0], BANNER_ANCHOR[1]]);
        banner.g.setAttribute("transform", `translate(${f1(p[0])} ${f1(p[1])}) rotate(${deg(bth)})`);
      }
    }

    /* ---------- Calendario de pasadas ---------- */
    let shift = 0, pausedAt = 0;               // tiempo "pausado" mientras el hero no se ve
    let nextStart = DELAY, running = false, startedAt = 0, last = 0;
    let timer = 0, raf = 0, active = true;

    function show() { parade.classList.add("is-visible"); parade.style.visibility = "visible"; }
    function hide() { parade.classList.remove("is-visible"); parade.style.visibility = "hidden"; }

    function wake(ms) {
      clearTimeout(timer);
      timer = setTimeout(() => { raf = requestAnimationFrame(frame); }, Math.max(0, ms));
    }

    // Llegó un código nuevo: si Papá Noel está esperando, sale pronto (sin cortar una pasada en curso)
    function kick() {
      if (!running) nextStart = Math.min(nextStart, performance.now() - shift + 300);
      if (active && !raf) wake(0);
    }

    function beginPass(t) {
      const code = pending && serverNow() < pending.fin ? pending : null;
      if (code) {
        curKind = "code";
        activeCode = code;
        if (!code.preview) setSeen(code.id);
        hideAlert();
        pending = null;
        buildBanner(code);
        const vw = window.innerWidth;
        const speed = vw <= 600 ? CODE_SPEED_MOBILE : Math.min(CODE_SPEED_DESKTOP, 90 + vw * 0.05);
        curTarget = Wau + Math.max(700, banner.len + 260);
        curDur = clamp(((curTarget - START_X) * k) / speed / (1 - RAMP), CODE_MIN_DUR, CODE_MAX_DUR);
        parade.classList.add("is-code");
      } else {
        curKind = "normal";
        activeCode = null;
        removeBanner();
        curTarget = passTarget;
        curDur = PASS_DURATION;
        parade.classList.remove("is-code");
      }
      timeTarget = 1; timeScale = 1;
      init();
      render();
      running = true;
      startedAt = t;
    }

    function endPass(t) {
      running = false;
      parade.classList.remove("is-code");
      timeTarget = 1;
      nextStart = curKind === "code"
        ? t + CODE_GAP_AFTER
        : Math.max(startedAt + CYCLE, t + 500);
      if (curKind === "code") { activeCode = null; }
      removeBanner();
    }

    function frame(ts) {
      raf = 0;
      if (!active) return;
      const t = ts - shift;
      if (!running) {
        if (t < nextStart) { hide(); wake(nextStart - t); return; }
        beginPass(t);
        last = ts;
      }
      // Si el plazo del código terminó (también mientras la pestaña estaba en segundo plano), se corta la pasada
      if (curKind === "code" && activeCode && !activeCode.preview && serverNow() >= activeCode.fin) {
        endPass(t);
        hide();
        wake(nextStart - t);
        return;
      }
      // Limitar el avance por cuadro evita saltos tras cambios de pestaña.
      const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0;
      last = ts;
      timeScale += (timeTarget - timeScale) * Math.min(1, dt * 6);
      const H = 1 / 60;
      const target = tm + dt * timeScale;
      while (tm < target - 1e-9 && !done) step(Math.min(H, target - tm));
      render();
      if (done) {
        endPass(t);
        hide();
        wake(nextStart - t);
        return;
      }
      show();
      raf = requestAnimationFrame(frame);
    }

    layout();
    parade.classList.add("is-physics");
    banner = null;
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
            shift += performance.now() - pausedAt;
            pausedAt = 0;
          }
          last = 0;
          if (!raf) wake(0);
        } else {
          if (!pausedAt) pausedAt = performance.now();
          clearTimeout(timer);
          if (raf) cancelAnimationFrame(raf);
          raf = 0;
          hide();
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
