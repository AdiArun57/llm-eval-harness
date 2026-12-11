"use strict";

const grading = {id: null, record: null, timer: null, draft: {mode: "demo", base_url: "http://localhost:11434/v1", model: ""}, filter: ""};

function stopGradePoll() {
  clearTimeout(grading.timer);
  grading.timer = null;
}

async function refreshGrade(id) {
  stopGradePoll();
  const record = await api("/api/grade/" + id);
  if (grading.id !== id || state.page !== "grade") return;
  const previouslyActive = grading.record?.id === id && ["queued", "running"].includes(grading.record.state);
  grading.record = record;
  gradeResult();
  if (["queued", "running"].includes(record.state)) {
    grading.timer = setTimeout(() => {
      refreshGrade(id).catch(error => notify(error.message + " Select Refresh results to reconnect.", "error"));
    }, 2000);
  } else {
    if (previouslyActive) notify(record.state === "complete" ? "Grading completed. Your scorecard is saved." :
      "Grading stopped with incomplete results. Inspect the saved evidence.", record.state === "complete" ? "success" : "error");
    state.grades = await api("/api/grades");
    const history = main.querySelector("#grade-history");
    if (history) history.innerHTML = gradeOptions();
  }
}

function gradeOptions() {
  return '<option value="">Select a saved grading run</option>' + (state.grades || []).map(item =>
    `<option value="${item.id}" ${item.id === grading.id ? "selected" : ""}>${escapeHtml(item.config.mode === "demo" ? "Demo fixtures" : item.config.model)} · ${item.score == null ? item.state : item.score.toFixed(1) + "/100"} · ${item.id}</option>`).join("");
}

function gradeResult() {
  const target = main.querySelector("#grade-result");
  if (!target || !grading.record) return;
  const record = grading.record;
  const report = record.report;
  const active = ["queued", "running"].includes(record.state);
  const submit = main.querySelector("#grade-submit");
  if (submit) {
    submit.disabled = active;
    submit.dataset.locked = String(active);
  }
  const score = report.score == null ? "Pending" : report.score.toFixed(1) + "/100";
  const rows = record.rows.filter(row => !grading.filter || row.status === grading.filter);
  target.innerHTML = `<section class="panel grade-summary">
    <div class="heading"><h2>${escapeHtml(record.config.mode === "demo" ? "Demo fixtures" : record.config.model)}</h2>
    <span class="badge">${escapeHtml(record.state)}</span></div>
    <label for="grade-progress">${report.completed} of ${report.total} tests attempted</label>
    <progress id="grade-progress" value="${report.completed}" max="${report.total}">${report.completed}/${report.total}</progress>
    ${record.error ? `<p class="error">${escapeHtml(record.error)}</p>` : ""}
    ${report.errors ? '<p class="error">Execution errors leave affected scores pending. Inspect the errors and start a new run to retry.</p>' : ""}
    <div class="metrics">${metric("Overall score",score)}${metric("Execution errors",report.errors)}
    ${metric("Median response duration",report.median_ms == null ? "—" : report.median_ms + " ms")}
    ${metric("Reported tokens",report.token_responses ? report.total_tokens : "—")}</div>
    <div class="metrics">${report.categories.map(category => metric(
      escapeHtml(category.name) + " · 25% weight",
      category.score == null ? `${category.completed}/20 tested` : category.score.toFixed(1) + "/100")).join("")}</div>
    <details><summary>Rubric and run settings</summary>
    <p>Twenty tests per category. Each test passes or fails a deterministic check. The overall score is the average of four category percentages. Scores remain pending while tests or execution errors are unresolved.</p>
    <p>This is a small project benchmark. Results describe performance on these cases. Response duration includes server overhead and depends on hardware and load. Token totals cover ${report.token_responses} of ${report.responses} responses.</p>
    <pre>${json(record.config)}</pre></details>
    </section>
    <section class="panel grade-evidence"><div class="heading"><h2>Test evidence</h2>
    <label>Result filter<select id="grade-filter"><option value="">All results</option><option value="fail">Failures</option><option value="error">Execution errors</option><option value="pass">Passes</option></select></label></div>
    ${rows.length ? rows.map(row => `<details><summary>${escapeHtml(row.case.id)} · ${escapeHtml(row.case.category)} · ${badge(row.status)}</summary>
      <h3>Test input</h3><pre>${escapeHtml(row.case.input)}</pre>
      <h3>Expected answer or requirement</h3><pre>${json(row.case.expected)}</pre>
      <h3>Model response</h3><pre>${escapeHtml(row.raw ?? "No response")}</pre>
      ${row.issues.length ? `<ul class="issues">${row.issues.map(issue => `<li>${escapeHtml(issue)}</li>`).join("")}</ul>` : ""}
      <small>Check: ${escapeHtml(row.case.rule)} · ${row.ms} ms</small></details>`).join("") :
      '<p class="muted">Matching results will appear here as tests finish.</p>'}
    </section>`;
  const filter = main.querySelector("#grade-filter");
  filter.value = grading.filter;
  filter.onchange = () => {grading.filter = filter.value; gradeResult(); main.querySelector("#grade-filter").focus();};
}

function gradePage() {
  main.innerHTML = `<h1>Grade model</h1>
    <p class="muted">80 tests across instruction following, extraction, reasoning, and factual answers. Four equal weights. Scores out of 100.</p>
    <form id="grade-form" class="panel">
    <div class="toolbar">
      <label>Execution mode<select name="mode"><option value="demo">Demo fixtures</option><option value="live" ${state.live ? "" : "disabled"}>Live model server</option></select></label>
      <label id="grade-server-label">API base URL<input name="base_url" type="url" required></label>
      <button type="button" id="find-models">Find models</button>
      <label id="grade-model-label">Model ID<input name="model" list="server-models" required><datalist id="server-models"></datalist></label>
      <button class="primary" id="grade-submit">Grade model</button>
    </div>
    <p class="muted" id="grade-mode-help"></p>
    </form>
    <div class="toolbar grade-history">
      <label>Grading history<select id="grade-history">${gradeOptions()}</select></label>
      <button id="grade-refresh" type="button">Refresh results</button>
    </div>
    <div id="grade-result"><section class="panel"><h2>Your scorecard</h2><p class="muted">Run the demo to explore a report, or select your model server to start a measured evaluation.</p></section></div>`;
  const form = main.querySelector("#grade-form");
  for (const key of ["mode", "base_url", "model"]) {
    form.elements[key].value = grading.draft[key];
    form.elements[key].oninput = () => {grading.draft[key] = form.elements[key].value;};
  }
  const updateMode = () => {
    const live = form.elements.mode.value === "live";
    for (const key of ["base_url", "model"]) {
      form.elements[key].disabled = !live;
      form.elements[key].required = live;
    }
    main.querySelector("#grade-server-label").hidden = !live;
    main.querySelector("#grade-model-label").hidden = !live;
    main.querySelector("#find-models").hidden = !live;
    main.querySelector("#grade-mode-help").textContent = live ?
      "Enter the exact served model ID or choose Find models. A full run sends 80 sequential requests and saves each result as it arrives." :
      "Deterministic fixtures demonstrate the scoring workflow. They produce a synthetic 85.0/100 score.";
  };
  form.elements.mode.onchange = () => {grading.draft.mode = form.elements.mode.value; updateMode();};
  updateMode();
  main.querySelector("#find-models").onclick = event => {
    if (!form.elements.base_url.reportValidity()) return;
    action(event.currentTarget, "Reading models from your server…", async () => {
      const models = await api("/api/models", {base_url: form.elements.base_url.value});
      main.querySelector("#server-models").innerHTML = models.map(id => `<option value="${escapeHtml(id)}"></option>`).join("");
      if (!models.length) throw new Error("The server returned no models. Load a model, or enter its exact ID manually.");
      form.elements.model.value = models[0];
      grading.draft.model = models[0];
    }, "Models loaded. Choose a model ID or type another served model.");
  };
  form.onsubmit = event => {
    event.preventDefault();
    const data = {mode: form.elements.mode.value, base_url: grading.draft.base_url, model: grading.draft.model};
    action(main.querySelector("#grade-submit"), "Starting grading run…", async () => {
      const result = await api("/api/grade", data);
      grading.id = result.id;
      grading.filter = "";
      state.grades = await api("/api/grades");
      main.querySelector("#grade-history").innerHTML = gradeOptions();
      await refreshGrade(result.id);
    }, "Grading run saved. The scorecard shows its current status.");
  };
  main.querySelector("#grade-history").onchange = event => {
    const id = event.target.value;
    if (!id) return;
    action(null, "Loading scorecard…", async () => {
      grading.id = id;
      grading.filter = "";
      await refreshGrade(id);
    });
  };
  main.querySelector("#grade-refresh").onclick = event => action(event.currentTarget, "Refreshing scorecard…", async () => {
    state.grades = await api("/api/grades");
    main.querySelector("#grade-history").innerHTML = gradeOptions();
    grading.id = grading.id || state.grades[0]?.id;
    if (grading.id) await refreshGrade(grading.id);
  });
  if (!grading.id && state.grades?.length) grading.id = state.grades[0].id;
  if (grading.record) gradeResult();
  if (grading.id) refreshGrade(grading.id).catch(error => notify(error.message, "error"));
}
