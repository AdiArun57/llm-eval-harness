"use strict";

function overviewPage() {
  main.innerHTML = `<section class="overview-hero" aria-labelledby="overview-title">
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
  const showPreview = side => {
    const isA = side === "a";
    main.querySelector("#preview-a").setAttribute("aria-pressed", String(isA));
    main.querySelector("#preview-b").setAttribute("aria-pressed", String(!isA));
    main.querySelector("#preview-response").innerHTML = `<div class="preview-verdict">${badge(isA ? "pass" : "fail")}<span>${isA ? "Missing venue preserved" : "Unspecified venue invented"}</span></div>
      <pre>${json({title:"Robotics Open House",date:"2027-02-10",venue:isA ? null : "Main Hall"})}</pre>
      <p class="preview-explanation">Illustrative fixture · Venue check only</p>`;
  };
  showPreview("a");
  main.querySelector("#preview-a").onclick = () => showPreview("a");
  main.querySelector("#preview-b").onclick = () => showPreview("b");
  main.querySelector("#overview-demo").onclick = event => action(event.currentTarget,"Running demo comparison…",async () => {
    const run = await api("/api/run",{mode:"demo"});
    history.replaceState(null,"","#compare");
    await refresh(run.id);
  },"Demo comparison completed. Select a case to inspect the evidence.");
}
