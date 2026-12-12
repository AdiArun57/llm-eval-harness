"use strict";

function informationPage() {
  main.innerHTML = `<article class="information-page">
    <header class="information-intro">
      <p class="eyebrow">Understand your evaluations</p>
      <h1>How it works.</h1>
      <p class="information-lead">An evaluation harness runs repeatable tests against a model, checks its responses, and keeps the evidence behind the results.</p>
      <p>Use this workspace to compare prompts, investigate regressions, explore stress tests, and score a served language model against a defined rubric.</p>
    </header>
    <section class="information-section">
      <h2>What a harness does</h2>
      <div><p>A harness connects a test dataset, a model, and a scorer. You define what the model should do. The harness sends each input to the model, captures its response, applies a scoring rule, and saves the result.</p>
      <ol class="process-list"><li><strong>Define the test.</strong> Provide an input and an expected answer or requirement.</li><li><strong>Run the model.</strong> Send the input with the selected instructions.</li><li><strong>Check the response.</strong> Apply a deterministic Python check.</li><li><strong>Inspect the evidence.</strong> Review the response, score, timing, and any failed check.</li></ol>
      <p>The model runs in its own inference server. This application coordinates and evaluates its responses.</p></div>
    </section>
    <section class="information-section">
      <h2>Your first comparison</h2>
      <div><ol class="process-list"><li>Open <a href="#overview">Overview</a> and choose <strong>Run a comparison</strong> to try the offline demo.</li><li>In <a href="#compare">Compare</a>, inspect A and B on the same 40 event announcements. Each answer must contain a title, date, and venue.</li><li>Select a regression to see the input, reference answer, both responses, and the failed assertion.</li><li>Use <strong>New run</strong> for another comparison. Keep the model fixed when comparing prompts, or keep the prompt fixed when comparing models.</li></ol>
      <p>The fixture demonstration gives A a 40% pass rate and B an 80% pass rate, with 24 fixes and 8 regressions. These are programmed examples used to explain the workflow.</p></div>
    </section>
    <section class="information-section">
      <h2>Read the results</h2>
      <div><dl class="information-terms">
      <dt>Pass</dt><dd>The response satisfies every required check.</dd>
      <dt>Failure</dt><dd>A response arrived but failed a scoring rule.</dd>
      <dt>Execution error</dt><dd>A usable response could not be obtained, for example because of a timeout.</dd>
      <dt>Regression</dt><dd>A passes the case and B fails it.</dd>
      <dt>Fix</dt><dd>A fails the case and B passes it.</dd>
      <dt>Pass rate</dt><dd>Passing responses divided by scored responses. Comparison pass rates exclude execution errors, which are reported alongside them.</dd>
      <dt>Median duration</dt><dd>The middle duration across responses that could be scored, including request and scoring overhead. Hardware and server load affect it.</dd>
      </dl><p>For event extraction, the scorer checks valid JSON, exactly the fields <code>title</code>, <code>date</code>, and <code>venue</code>, and equality with the reference values. Missing information uses <code>null</code>. String values are compared exactly.</p>
      <p>For example, an announcement with no venue should produce <code>"venue": null</code>. Returning <code>"venue": "Main Hall"</code> fails that field check.</p></div>
    </section>
    <section class="information-section">
      <h2>Build a test suite</h2>
      <div><p>Open <a href="#suite">Test suite</a> to edit, import, or export cases as JSONL, with one JSON object per line. Every case needs a unique ID, input, tag, and expected title, date, and venue.</p><p>Imported files populate the editor. Choose <strong>Save suite</strong> to apply the changes. The suite accepts 1–500 cases. Saved comparison runs retain their original cases.</p></div>
    </section>
    <section class="information-section">
      <h2>Explore stress tests</h2>
      <div><p>After running a comparison, open <a href="#stress">Stress test</a>. Select a case budget and compare random selection with adaptive rules or a live LLM selector.</p><p>The controlled candidate pool adds registration deadlines, removes venues, and prepends outdated dates. The reference answers are preserved or updated according to the transformation.</p><p>The LLM selector reads previous outcomes to choose the next unused case. Python checks the responses. A new failure category must recur in a confirmation rerun before it is counted. The category combines the variant, failed check, and transformation.</p><p>Confirmation reruns and selector calls add work beyond the exploration budget. The trace shows decisions and outcomes, and useful cases can be saved to the test suite.</p></div>
    </section>
    <section class="information-section">
      <h2>Grade a model</h2>
      <div><p>Open <a href="#grade">Grade model</a> for an 80-test report. Instruction following, event extraction, reasoning, and factual answers each contain 20 tests and contribute 25% of the overall score.</p><p>Each category scores <code>passes ÷ 20 × 100</code>. The overall score is the average of the four category scores, displayed out of 100. Response time, reported token usage, and errors appear alongside quality scores.</p><p>The report saves each result as it arrives. Incomplete runs and execution errors leave affected scores pending. If the server restarts, unfinished runs retain their evidence and are marked interrupted.</p><p>The grading demo produces a synthetic <strong>85.0/100</strong>. Live scores describe performance on this project's small rubric. Broader reasoning, safety, multilingual, and long-context evaluations require additional tests.</p></div>
    </section>
    <section class="information-section">
      <h2>Connect your model</h2>
      <div><ol class="process-list"><li>Run a local copy of this application using the <a href="/guide">setup guide</a>.</li><li>Start an OpenAI-compatible model server, such as Ollama or LM Studio, and load a model.</li><li>Choose <strong>Live model server</strong>. Enter the API base URL and exact model ID. Grading also offers <strong>Find models</strong>.</li><li>Start with a quick comparison before a full evaluation.</li></ol><p>Ollama commonly uses <code>http://localhost:11434/v1</code>. LM Studio commonly uses <code>http://localhost:1234/v1</code>. Both variants in a comparison share a server connection.</p>
      <p>This public deployment runs fixture demonstrations and offline stress tests. A hosted backend resolves <code>localhost</code> on its own hosting machine. Run the harness locally to reach a model on your computer.</p></div>
    </section>
    <section class="information-section">
      <h2>What gets saved</h2>
      <div><p>SQLite stores suites, comparison results, grading reports, and stress-test records. Run evidence includes the cases, prompts, requested model IDs, server URL, scorer or rubric version, raw responses, available token usage, and execution errors.</p><p>This public instance shares data between visitors. Its free hosting uses temporary storage, so saved data may reset after inactivity, restarts, or deployments. Export test suites you want to keep, and use your local copy for persistent SQLite storage.</p><a class="button-link primary" href="#compare">Open the comparison workspace</a></div>
    </section>
  </article>`;
}
