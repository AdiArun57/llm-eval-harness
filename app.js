"use strict";

const main = document.querySelector("#main");
const status = document.querySelector("#status");
const dialog = document.querySelector("#dialog");
const form = document.querySelector("#runform");
const state = {page: "compare", run: null, runs: [], selected: "", outcome: "", tag: "", cases: null, stress: null};
let busy = false;
let navigationPending = false;
const pages = {overview: "Overview", compare: "Compare runs", suite: "Test suite", stress: "Stress test", grade: "Grade model", "how-it-works": "How it works"};

function notify(message, kind = "success") {
  status.textContent = message;
  const feedback = document.querySelector("#feedback");
  feedback.hidden = !message;
  feedback.dataset.kind = kind;
}

const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char =>
  ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"}[char]));
const json = value => escapeHtml(JSON.stringify(value, null, 2));
const badge = value => `<span class="badge ${escapeHtml(value)}">${escapeHtml(value)}</span>`;
const metric = (label, value, tone = "") =>
  `<div class="card"><strong class="${tone}">${escapeHtml(value)}</strong><small>${label}</small></div>`;

async function api(path, data) {
  const response = await fetch(path, data === undefined ? {} : {
    method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(data)
  });
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("The server returned an unreadable response. Check that the harness is running and retry.");
  }
  if (!response.ok) throw new Error(payload.error || "The request failed. Please retry.");
  return payload;
}

async function action(button, message, work, success = "") {
  if (busy) return;
  busy = true;
  if (button) button.disabled = true;
  document.querySelector("#new").disabled = true;
  main.setAttribute("aria-busy", "true");
  notify(message, "progress");
  try {
    await work();
    notify(success);
  } catch (error) {
    notify(error.message, "error");
  } finally {
    busy = false;
    main.removeAttribute("aria-busy");
    if (button) button.disabled = button.dataset.locked === "true";
    document.querySelector("#new").disabled = !state.defaults;
    if (navigationPending) {
      navigationPending = false;
      navigateFromLocation();
    }
  }
}

function scoreCard(result, title) {
  const usage = result.usage?.total_tokens;
  return `<section><h3>${title} · ${badge(result.status)}</h3>
    <pre>${result.actual == null ? escapeHtml(result.raw ?? "No response") : json(result.actual)}</pre>
    ${result.actual != null && result.raw ? `<details><summary>Raw response</summary><pre>${escapeHtml(result.raw)}</pre></details>` : ""}
    ${result.issues.length ? `<ul class="issues">${result.issues.map(x => `<li>${escapeHtml(x)}</li>`).join("")}</ul>` : ""}
    <small>${result.ms} ms${usage == null ? "" : ` · ${usage} tokens`}</small></section>`;
}

function evidence(row) {
  return `<p class="notice">${escapeHtml(row.case.input)}</p><h3>Expected output</h3>
  <pre>${json(row.case.expected)}</pre><div class="pair">${scoreCard(row.a,"Variant A")}${scoreCard(row.b,"Variant B")}</div>`;
}

async function loadRun(id) {
  state.run = await api(`/api/run/${id}`);
  state.stress = await api(`/api/stress/${id}`);
  state.selected = state.outcome = state.tag = "";
}

function comparePage() {
  if (!state.run) {
    main.innerHTML = `<h1>Compare runs</h1><p class="muted">Run the campus event extraction suite to inspect paired results.</p>
      <button class="primary" id="first">Run demo</button>`;
    document.querySelector("#first").onclick = event => action(event.currentTarget, "Running demo fixtures…", async () => {
      const run = await api("/api/run", {mode:"demo"});
      await refresh(run.id);
    }, "Demo comparison completed. Select a case to inspect its evidence.");
    return;
  }
  const run = state.run;
  const count = label => run.rows.filter(row => row.label === label).length;
  const rate = side => {
    const valid = run.rows.filter(row => row[side].status !== "error");
    return valid.length ? `${Math.round(valid.filter(row => row[side].status === "pass").length * 100 / valid.length)}%` : "—";
  };
  const median = side => {
    const values = run.rows.filter(row => row[side].status !== "error").map(row => row[side].ms).sort((a,b) => a-b);
    if (!values.length) return "—";
    const middle = Math.floor(values.length / 2);
    return ((values[middle] + values[Math.floor((values.length - 1) / 2)]) / 2).toFixed(1);
  };
  const tags = [...new Set(run.rows.map(row => row.case.tag))].sort();
  const order = ["regression","fix","both fail","error","both pass"];
  const rows = run.rows.filter(row => (!state.outcome || row.label === state.outcome) &&
    (!state.tag || row.case.tag === state.tag)).sort((a,b) => order.indexOf(a.label) - order.indexOf(b.label));
  const active = rows.find(row => row.case.id === state.selected) ?? rows[0];
  main.innerHTML = `<div class="heading"><div><h1>Compare runs</h1>
    <p class="muted">${run.rows.length} cases · ${run.config.mode === "demo" ? "Demo fixtures" : "Live models"}
    · Suite <span class="mono">${escapeHtml(run.config.dataset)}</span></p></div>
    <label>Run history<select id="history">${state.runs.map(item =>
      `<option value="${item.id}" ${item.id === run.id ? "selected" : ""}>${item.id} · ${item.config.mode} · ${item.count} cases</option>`).join("")}</select></label></div>
    <details><summary>Run configuration</summary>
    ${run.config.mode === "live" ? `<p class="muted">Server: ${escapeHtml(run.config.base_url || "https://api.openai.com/v1")}</p>` : ""}
    <div class="pair"><pre>${escapeHtml(run.config.model_a || "Fixture A")}\n${escapeHtml(run.config.a)}</pre><pre>${escapeHtml(run.config.model_b || "Fixture B")}\n${escapeHtml(run.config.b)}</pre></div><p class="muted">Scorer: ${escapeHtml(run.config.scorer)}.</p></details>
    <div class="metrics">${metric("A pass rate",rate("a"))}${metric("B pass rate",rate("b"))}
    ${metric("Regressions",count("regression"),"regression")}${metric("Fixes",count("fix"),"fix")}
    ${metric("Pairs with errors",count("error"),"error")}${metric("Median ms · A / B",`${median("a")} / ${median("b")}`)}</div>
    <div class="split"><section class="panel"><h2>Cases</h2><div class="toolbar">
    <label>Outcome<select id="outcome"><option value="">All outcomes</option>${order.map(x => `<option>${x}</option>`).join("")}</select></label>
    <label>Tag<select id="tag"><option value="">All tags</option>${tags.map(x => `<option>${escapeHtml(x)}</option>`).join("")}</select></label></div>
    <div class="scroll"><table><thead><tr><th>Case</th><th>Tag</th><th>Outcome</th></tr></thead>
    <tbody>${rows.map((row,i) => `<tr class="${row === active ? "selected" : ""}"><td><button data-row="${i}" aria-pressed="${row === active}">${escapeHtml(row.case.id)}</button></td>
    <td>${escapeHtml(row.case.tag)}</td><td>${badge(row.label)}</td></tr>`).join("")}</tbody></table>
    ${rows.length ? "" : '<p class="muted">No cases match these filters.</p>'}</div></section>
    <section class="panel" aria-label="Case inspector">${active ? `<div class="heading"><h2>${escapeHtml(active.case.id)} · ${badge(active.label)}</h2>
    <button id="rerun">Rerun case</button></div>${evidence(active)}<div id="rerun-output"></div>` :
    '<h2>Case inspector</h2><p class="muted">Select a matching case.</p>'}</section></div>`;
  main.querySelector("#history").onchange = event => action(null,"Loading run…",async () => {
    await loadRun(event.target.value); render();
  });
  for (const key of ["outcome","tag"]) {
    const select = main.querySelector(`#${key}`);
    select.value = state[key];
    select.onchange = () => {state[key] = select.value; render(); main.querySelector(`#${key}`).focus();};
  }
  main.querySelectorAll("[data-row]").forEach(button => {
    button.onclick = () => {
      state.selected = rows[Number(button.dataset.row)].case.id;
      render();
      enterSurface(main.querySelector('[aria-label="Case inspector"]'));
      main.querySelector(`[data-row="${button.dataset.row}"]`).focus();
    };
  });
  const rerun = main.querySelector("#rerun");
  if (rerun) rerun.onclick = () => action(rerun,"Rerunning case…",async () => {
    const result = await api("/api/rerun",{run:run.id,case:active.case.id});
    const target = main.querySelector("#rerun-output");
    if (target) target.innerHTML = `<hr><h2>Latest rerun · ${badge(result.label)}</h2><div class="pair">${scoreCard(result.a,"Variant A")}${scoreCard(result.b,"Variant B")}</div>`;
  }, "Case rerun completed. The latest result appears below the original.");
}

function suitePage() {
  main.innerHTML = `<h1>Test suite</h1><p class="muted">Campus event extraction · ${state.cases?.length ?? 0} cases</p>
    <section class="panel"><div class="toolbar"><button id="save" class="primary">Save suite</button>
    <button id="download">Export JSONL</button><label class="check">Import JSONL <input id="upload" type="file" accept=".jsonl,.ndjson,.txt"></label></div>
    <label>Cases · one JSON object per line<textarea id="editor" rows="18" spellcheck="false" class="mono"></textarea></label>
    <small>Each case contains an id, input, tag, and expected object with title, date, and venue.</small></section>`;
  const editor = main.querySelector("#editor");
  editor.value = (state.cases ?? []).map(item => JSON.stringify(item)).join("\n");
  main.querySelector("#save").onclick = event => action(event.currentTarget,"Saving suite…",async () => {
    const cases = editor.value.split(/\r?\n/).filter(line => line.trim()).map((line,index) => {
      try { return JSON.parse(line); } catch { throw new Error(`Invalid JSON on nonblank line ${index + 1}.`); }
    });
    state.cases = await api("/api/suite",cases); render();
  }, "Test suite saved.");
  main.querySelector("#upload").onchange = event => action(null,"Reading file…",async () => {
    const file = event.target.files[0];
    if (file) {
      if (file.size > 2_000_000) throw new Error("Import failed. Choose a JSONL file smaller than 2 MB.");
      editor.value = await file.text();
    }
  }, "File loaded into the editor. Choose Save suite to apply it.");
  main.querySelector("#download").onclick = () => {
    const url = URL.createObjectURL(new Blob([editor.value],{type:"application/x-ndjson"}));
    const link = document.createElement("a"); link.href = url; link.download = "event-suite.jsonl"; link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
    notify("JSONL download started.");
  };
}

function stressPage() {
  const experiment = state.stress;
  main.innerHTML = `<h1>Stress test</h1><p class="muted">Compare how many reproducible failure categories each strategy discovers under the same exploration budget.</p>
    ${state.run ? `<section class="panel"><div class="toolbar"><label>Cases per strategy <input id="budget" type="number" min="1" max="20" value="${experiment?.budget ?? 12}"></label>
    <label>Adaptive strategy <select id="strategy"><option value="rules">Offline rules</option>
    <option value="agent" ${state.live ? "" : "disabled"} ${experiment?.agent_model ? "selected" : ""}>Live LLM agent</option></select></label>
    <label id="selector-label">Selector model ID <input id="selector-model" value="${escapeHtml(experiment?.agent_model || state.run.config.model_a)}"></label>
    <button id="experiment" class="primary">Run experiment</button></div>
    <small>Run configuration: ${state.run.id}. Uses the built-in seed pool. Confirmation reruns and agent calls are outside the case budget.</small></section>` :
    '<section class="panel">Run a comparison before starting a stress test.</section>'}
    ${experiment ? `<div class="metrics">${metric("Adaptive categories",experiment.adaptive.count)}
      ${metric("Random categories",experiment.random.count)}${metric("Cases per strategy",experiment.budget)}</div>
      <div class="pair">${["adaptive","random"].map(strategy => `<section class="panel trace">
        <h2>${strategy === "adaptive" ? (experiment.agent_model ? "LLM agent selection" : "Adaptive rule selection") : "Random selection"}</h2>
        <p class="muted">${experiment[strategy].verification} confirmation reruns</p>
        ${experiment[strategy].trace.map((row,i) => `<details><summary>${i+1}. ${escapeHtml(row.case.transformation)}
        · ${badge(row.label)} · +${row.new.length} categories</summary>
        <p class="muted">${escapeHtml(row.reason)}</p>
        ${row.new.length ? `<p>${row.new.map(parts => escapeHtml(parts.join(" / "))).join("<br>")}</p>` : ""}
        ${evidence(row)}<button data-save="${strategy}:${i}">Save case to suite</button></details>`).join("")}
      </section>`).join("")}</div>` : ""}`;
  const button = main.querySelector("#experiment");
  const strategy = main.querySelector("#strategy");
  const model = main.querySelector("#selector-model");
  if (strategy) {
    const update = () => {
      const enabled = strategy.value === "agent";
      model.disabled = !enabled;
      model.required = enabled;
      main.querySelector("#selector-label").style.display = enabled ? "" : "none";
    };
    strategy.onchange = update;
    update();
  }
  if (button) button.onclick = () => {
    const input = main.querySelector("#budget");
    if (!input.reportValidity() || !model.reportValidity()) return;
    action(button,"Running adaptive and random stress tests…",async () => {
      state.stress = await api("/api/stress",{run:state.run.id,budget:Number(input.value),
        agent_model: strategy.value === "agent" ? model.value.trim() : ""}); render();
    }, "Stress experiment completed. Expand a trace to inspect the results.");
  };
  main.querySelectorAll("[data-save]").forEach(button => {
    button.onclick = () => action(button,"Saving case…",async () => {
      const [strategy,index] = button.dataset.save.split(":");
      const test = experiment[strategy].trace[Number(index)].case;
      const cases = await api("/api/suite");
      if (cases.some(item => item.id === test.id)) {
        button.textContent = "Already in suite";
        return;
      }
      state.cases = await api("/api/suite",[...cases,test]);
      button.textContent = "Saved to suite";
    }, "The case is available in your test suite.");
  });
}

let lastAnimatedPage = null;

function enterSurface(element) {
  if (!element || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  element.getAnimations().forEach(animation => animation.cancel());
  element.animate([{opacity: 0, transform: "translateY(8px)"}, {opacity: 1, transform: "translateY(0)"}],
    {duration: 360, easing: "cubic-bezier(0.22,1,0.36,1)"});
}

function render() {
  disposeSpiral();
  stopGradePoll();
  document.title = (pages[state.page] || "Page unavailable") + " · Eval Harness";
  document.querySelectorAll("#workspace-nav [data-page]").forEach(button => {
    if (button.dataset.page === state.page) button.setAttribute("aria-current","page");
    else button.removeAttribute("aria-current");
  });
  const page = ({overview:overviewPage,compare:comparePage,suite:suitePage,stress:stressPage,grade:gradePage,"how-it-works":informationPage})[state.page];
  if (page) page();
  else main.innerHTML = '<h1>Page unavailable</h1><p class="muted">This workspace view could not be found.</p><a class="button-link" href="#compare">Return to comparison</a>';
  if (lastAnimatedPage !== state.page && state.page !== "overview") enterSurface(main);
  lastAnimatedPage = state.page;
}

async function refresh(id) {
  const init = await api("/api/init");
  state.runs = init.runs;
  state.defaults = init.defaults;
  state.live = init.live;
  state.grades = init.grades;
  if (id || state.runs.length) await loadRun(id || state.runs[0].id);
  state.page = pageFromLocation();
  syncPageTitle();
  if (state.page === "suite") state.cases = await api("/api/suite");
  if (state.page !== pageFromLocation()) { navigationPending = true; return; }
  render();
}

function closeMenu() {
  document.querySelector(".bar").classList.remove("menu-open");
  document.querySelector("#menu-toggle").setAttribute("aria-expanded", "false");
  document.querySelector("#menu-toggle").textContent = "Menu";
}

document.querySelector("#menu-toggle").onclick = () => {
  const open = document.querySelector(".bar").classList.toggle("menu-open");
  document.querySelector("#menu-toggle").setAttribute("aria-expanded", String(open));
  document.querySelector("#menu-toggle").textContent = open ? "Close menu" : "Menu";
};
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && document.querySelector(".bar").classList.contains("menu-open")) {
    closeMenu();
    document.querySelector("#menu-toggle").focus();
  }
});
document.querySelectorAll('header a[href^="#"]').forEach(link => {
  link.addEventListener("click", event => {
    if (busy && link.getAttribute("href") !== "#main") {
      event.preventDefault();
      return;
    }
    closeMenu();
  });
});

function pageFromLocation() {
  return location.hash === "#main" ? state.page : location.hash.slice(1) || "overview";
}

function syncPageTitle() {
  document.title = (pages[pageFromLocation()] || "Page unavailable") + " · Eval Harness";
}

function navigateFromLocation() {
  syncPageTitle();
  if (location.hash === "#main") return;
  if (busy) {
    navigationPending = true;
    return;
  }
  action(null, "Loading workspace…", async () => {
    const page = pageFromLocation();
    if (page === "suite") state.cases = await api("/api/suite");
    if (page !== pageFromLocation()) { navigationPending = true; return; }
    state.page = page;
    closeMenu();
    render();
    main.focus();
  });
}

window.addEventListener("hashchange", navigateFromLocation);

document.querySelector("#dismiss-status").onclick = () => notify("");
document.querySelector("#year").textContent = new Date().getFullYear();
function modeFields() {
  const live = form.elements.mode.value === "live";
  for (const key of ["a","b","model_a","model_b","base_url"]) {
    form.elements[key].disabled = !live;
    form.elements[key].required = live;
  }
  document.querySelector("#connection-label").hidden = !live;
  document.querySelector("#mode-help").textContent = live ?
    "Both variants use this OpenAI-compatible server. Ollama: http://localhost:11434/v1 · LM Studio: http://localhost:1234/v1. Enter the exact model IDs from your server. Live cases run sequentially." :
    (state.live ? "Demo fixtures simulate known failures and run locally." :
      "This hosted demo uses deterministic fixtures. Run a local copy to connect your own model.");
}
document.querySelector("#new").onclick = () => {
  if (!state.defaults) return;
  if (!form.elements.a.value) form.elements.a.value = state.defaults[0];
  if (!form.elements.b.value) form.elements.b.value = state.defaults[1];
  if (!state.live) form.elements.mode.value = "demo";
  form.elements.mode.options[1].disabled = !state.live;
  modeFields(); dialog.showModal();
};
document.querySelector("#close").onclick = () => dialog.close();
form.elements.mode.onchange = modeFields;
form.onsubmit = event => {
  event.preventDefault();
  const body = Object.fromEntries(new FormData(form));
  body.quick = form.elements.quick.checked;
  const submit = form.querySelector(".primary");
  dialog.close();
  action(submit,"Running comparison…",async () => {
    const run = await api("/api/run",body);
    history.replaceState(null, "", "#compare");
    await refresh(run.id);
  }, "Comparison completed. Select a case to inspect its evidence.");
};

syncPageTitle();
action(null,"Loading workspace…",() => refresh());
