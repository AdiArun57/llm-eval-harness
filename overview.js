"use strict";

let disposeSpiral = () => {};

function overviewPage() {
  main.innerHTML = `<section class="overview-hero" aria-labelledby="overview-title">
    <div class="spiral-stage" aria-hidden="true"><canvas id="hero-spiral"></canvas></div>
    <div class="overview-copy">
      <p class="eyebrow">A workspace for model evaluation</p>
      <h1 id="overview-title">Measure<br>what changes.</h1>
      <p class="overview-intro">Compare responses. Trace regressions.<br>Put model performance to the test.</p>
      <div class="overview-actions"><button class="primary" id="overview-demo">Run a comparison</button><a class="button-link" href="#grade">Grade a model</a></div>
      <p class="overview-note">Start with the offline demo, or connect your own model server.</p>
    </div>
    <div class="product-preview">
      <div class="preview-top"><span>Response study</span><span class="mono">EV-002</span></div>
      <p class="preview-question">“Robotics Open House.<br>10 February 2027. Venue to be confirmed.”</p>
      <div class="preview-tabs" role="group" aria-label="Preview variant">
        <button id="preview-a" aria-pressed="true">Variant A</button><button id="preview-b" aria-pressed="false">Variant B</button>
      </div>
      <div id="preview-response" aria-live="polite"></div>
      <div class="preview-bottom"><span>Inspect every field.</span><a href="#compare">Open workspace</a></div>
    </div>
  </section>
  <section class="overview-tools" aria-labelledby="tools-title">
    <div class="overview-section-head"><h2 id="tools-title">Follow the evidence.</h2><p>From a single response to a complete scorecard.</p></div>
    <div class="tool-grid">
      <a class="tool-card" href="#compare"><h3>Compare</h3><p>Run two variants on the same cases. See the fixes and regressions behind the headline score.</p><span>Inspect responses</span></a>
      <a class="tool-card" href="#grade"><h3>Grade model</h3><p>80 tests. Four equal weights. A score out of 100 with the evidence behind each result.</p><span>Explore the rubric</span></a>
      <a class="tool-card" href="#stress"><h3>Stress test</h3><p>Compare adaptive and random selection to study how failures are discovered.</p><span>Run an experiment</span></a>
    </div>
  </section>`;
  const spiral = createHeroSpiral(main.querySelector("#hero-spiral"), main.querySelector(".overview-hero"));
  disposeSpiral = spiral.dispose;
  const showPreview = side => {
    const isA = side === "a";
    main.querySelector("#preview-a").setAttribute("aria-pressed", String(isA));
    main.querySelector("#preview-b").setAttribute("aria-pressed", String(!isA));
    main.querySelector("#preview-response").innerHTML = `<div class="preview-verdict">${badge(isA ? "pass" : "fail")}<span>${isA ? "Missing venue preserved" : "Unspecified venue invented"}</span></div>
      <pre>${json({title:"Robotics Open House",date:"2027-02-10",venue:isA ? null : "Main Hall"})}</pre>
      <p class="preview-explanation">Illustrative fixture · Venue check only</p>`;
    enterSurface(main.querySelector("#preview-response"));
  };
  showPreview("a");
  main.querySelector("#preview-a").onclick = () => showPreview("a");
  main.querySelector("#preview-b").onclick = () => showPreview("b");
  main.querySelector("#overview-demo").onclick = event => action(event.currentTarget,"Running demo comparison…",async () => {
    const [run] = await Promise.all([api("/api/run",{mode:"demo"}), spiral.react()]);
    history.replaceState(null,"","#compare");
    await refresh(run.id);
  },"Demo comparison completed. Select a case to inspect the evidence.");
}


function createHeroSpiral(canvas, hero) {
  const context = canvas.getContext("2d");
  if (!context) return {react() {}, dispose() {}};
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const pointer = matchMedia("(pointer: fine)");
  let frame = 0;
  const started = performance.now();
  let until = motion.matches ? 0 : started + 2400;
  let phase = 0;
  let x = 0;
  let y = 0;
  let targetX = 0;
  let targetY = 0;
  let last = started;
  let width = 160;
  let height = 160;
  let disposed = false;

  function draw(now) {
    frame = 0;
    if (disposed) return;
    const elapsed = Math.min((now - last) / 1000, 0.05);
    last = now;
    const moving = !motion.matches && now < until && !document.hidden;
    x += (targetX - x) * 0.12;
    y += (targetY - y) * 0.12;
    if (moving) phase += elapsed * 0.32;
    context.clearRect(0, 0, width, height);
    const scale = Math.min(width, height) / 190;
    context.save();
    context.translate(width / 2 + x * 6, height / 2 + y * 5);
    context.scale(scale, scale);
    context.rotate(-0.32 + x * 0.12);
    for (let strand = 0; strand < 12; strand++) {
      context.beginPath();
      for (let step = 0; step <= 240; step++) {
        const t = step / 240;
        const radius = 10 + 70 * t;
        const angle = t * Math.PI * 6 + phase + strand * 0.035;
        const px = Math.cos(angle) * radius;
        const py = Math.sin(angle) * radius * (0.7 + y * 0.08) + Math.sin(t * Math.PI) * (strand - 6) * 1.6;
        if (step === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.strokeStyle = strand % 3 === 0 ? "#285653" : "#6f9990";
      context.globalAlpha = 0.4 + strand / 24;
      context.lineWidth = 1.1;
      context.stroke();
    }
    context.restore();
    if (moving) frame = requestAnimationFrame(draw);
  }

  function wake(duration = 1100) {
    if (disposed || motion.matches || document.hidden) return;
    until = performance.now() + duration;
    last = performance.now();
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function resize() {
    cancelAnimationFrame(frame);
    frame = 0;
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    const density = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    context.setTransform(density, 0, 0, density, 0, 0);
    draw(performance.now());
  }

  function move(event) {
    if (!pointer.matches || motion.matches) return;
    const rect = hero.getBoundingClientRect();
    targetX = Math.max(-1, Math.min(1, (event.clientX - rect.left) / rect.width * 2 - 1));
    targetY = Math.max(-1, Math.min(1, (event.clientY - rect.top) / rect.height * 2 - 1));
    wake();
  }

  function reset() { targetX = 0; targetY = 0; wake(); }
  function visibility() {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
  }
  function preference() {
    canvas.getAnimations().forEach(animation => animation.cancel());
    cancelAnimationFrame(frame);
    frame = 0;
    targetX = targetY = x = y = 0;
    until = 0;
    draw(performance.now());
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  hero.addEventListener("pointermove", move, {passive: true});
  hero.addEventListener("pointerleave", reset);
  document.addEventListener("visibilitychange", visibility);
  motion.addEventListener("change", preference);
  return {
    react() {
      if (motion.matches) return;
      const animation = canvas.animate([{transform:"scale(1)"},{transform:"scale(1.12) rotate(12deg)"},{transform:"scale(1)"}],
        {duration:650, easing:"cubic-bezier(0.22,1,0.36,1)"});
      wake(650);
      return animation.finished.catch(() => {});
    },
    dispose() {
      disposed = true;
      canvas.getAnimations().forEach(animation => animation.cancel());
      cancelAnimationFrame(frame);
      observer.disconnect();
      hero.removeEventListener("pointermove", move);
      hero.removeEventListener("pointerleave", reset);
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", preference);
    }
  };
}
