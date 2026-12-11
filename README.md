# Eval Harness

[Open the live website](https://llm-eval-harness-k8e8.onrender.com/)

The hosted Free instance runs fixture comparisons, offline stress tests, and demo grading. It may take about a minute to wake after inactivity. Run locally to evaluate a model on your own computer.

Compare LLM prompts and models on the same cases, inspect regressions, and test whether adaptive case selection finds more failures than random selection.

The application includes a browser UI, a Python evaluation engine, and local SQLite storage. Compare prompts on event extraction, or open **Grade model** for an 80-test capability report scored out of 100. Demo mode uses deterministic fixtures, so you can try both workflows without a model, API key, or package installation.

## Run a fresh clone locally

Install [Python 3.10 or newer](https://www.python.org/downloads/) and [Git](https://git-scm.com/downloads), then open a terminal.

```sh
git clone https://github.com/AdiArun57/llm-eval-harness.git
cd llm-eval-harness
python harness.py
```

On Windows, use `py -3 harness.py` if `python` is unavailable. On macOS or Linux, use `python3 harness.py`.

Open [http://127.0.0.1:8765](http://127.0.0.1:8765) and select **Run demo**. Keep the terminal open while using the app. Press Ctrl+C to stop it. After changing the code, restart the process and refresh the browser.

All Python dependencies come from the standard library. Node.js is used only for optional JavaScript syntax checks during development.

To use another port:

```sh
python harness.py --port 9000
```

To run the fixture comparison from the terminal:

```sh
python harness.py --demo
```

## First walkthrough

1. Run the 40-case demo. A passes 16 cases and B passes 32. The result includes 24 fixes and 8 regressions.
2. Select a missing-information regression. The reference venue is null, while B invents Main Hall.
3. Use the outcome and tag filters to inspect other cases. Expand the run configuration to see the saved prompts and scorer.
4. Rerun a case to display its latest result below the original.
5. Open **Test suite** to edit the JSONL data. Imported files populate the editor. Select **Save suite** to apply them.
6. Open **Stress test**, select **Offline rules**, and run an experiment. Expand a trace to see its input and scoring evidence. Save a useful case to the suite.

Demo outputs follow programmed behavior. Live mode exercises the prompts against the selected models.

## Evaluate your own local model

Start an OpenAI-compatible model server and install or load your model.

| Server | Typical API base URL | Model ID |
| --- | --- | --- |
| Ollama | `http://localhost:11434/v1` | An exact name from `ollama list` |
| LM Studio | `http://localhost:1234/v1` | The identifier exposed by the server |

The server's actual port takes precedence over these examples. See the [Ollama](https://docs.ollama.com/api/openai-compatibility) and [LM Studio](https://lmstudio.ai/docs/developer/openai-compat) connection documentation.

1. Select **New run**, then **Live model server**.
2. Enter the API base URL, including `/v1`, and a model ID for each variant.
3. For a prompt comparison, use the same model with different prompts. For a model comparison, use identical prompts and two models served by that connection.
4. Select **Quick run** to try up to five cases. Inspect errors and raw responses before starting the full suite.

Requests go to `BASE_URL/chat/completions`. The server receives a system prompt and the test input. Live cases execute sequentially, with a 180-second timeout per response. Provider generation defaults apply.

Unauthenticated local servers work directly. If your server requires a bearer token, set `EVAL_API_KEY` in the harness process environment. For OpenAI, use `https://api.openai.com/v1` and set `OPENAI_API_KEY`. OpenAI requests can incur usage charges.

## Deploy your own free demo on Render

Fork this repository into your GitHub account, or push your copy to a repository you control. The deployment runs Python and stores data in SQLite.

1. Sign in to [Render](https://dashboard.render.com/) and create a **Web Service** connected to your repository.
2. Enter the settings below. Leave **Root Directory** blank when these files are at the repository root.
3. Deploy the service and open the HTTPS URL Render provides.
4. Select **Run demo** to verify that the backend and UI work together.

| Render setting | Value |
| --- | --- |
| Language | Python 3 |
| Branch | Your working branch, usually `main` |
| Build command | `python --version` |
| Start command | `python harness.py --host 0.0.0.0` |
| Instance type | Free |
| Health check path | `/health` |
| Environment variable | `EVAL_ALLOW_LIVE=0` |

Alternatively, create a Render **Blueprint** from your fork. The included `render.yaml` supplies the Free plan, commands, health check, and demo setting.

The app reads Render's `PORT` and `RENDER_EXTERNAL_HOSTNAME` automatically. HTTPS terminates at Render's proxy. [Port binding documentation](https://render.com/docs/web-services#port-binding), [Render environment variables](https://render.com/docs/environment-variables)

Render Free services sleep after 15 minutes of inactivity and may take about a minute to wake. Their filesystem is temporary, so SQLite runs and edited suites can disappear after shutdowns, restarts, or deployments. Export suites you want to keep. Free usage is subject to instance-hour, bandwidth, and build limits. Check the current limits when deploying. [Render Free documentation](https://render.com/docs/free)

The supplied deployment runs fixture comparisons, offline stress tests, and demo grading for free. It disables live model calls through `EVAL_ALLOW_LIVE=0`, which is checked by the UI and backend. The application has shared data and no user authentication, so visitors can see saved cases and runs.

For live evaluation against a model on your computer, run the harness locally. A hosted backend resolves `localhost` on the hosting machine. Hosted live evaluations require a model endpoint reachable from that host and suitable access controls before enabling `EVAL_ALLOW_LIVE=1` or adding credentials. Model hosting and provider inference have their own resource requirements and pricing.

For another hosting provider, bind to `0.0.0.0`, supply its port using `PORT`, and add its hostname to `EVAL_ALLOWED_HOSTS`. The `/health` endpoint returns a JSON readiness response.

## Configure the process

Set environment variables before launching the harness. For example, in PowerShell:

```powershell
$env:EVAL_DB = "C:\path\to\eval.sqlite3"
python harness.py
```

In Bash or Zsh:

```sh
EVAL_DB=/path/to/eval.sqlite3 python3 harness.py
```

| Variable | Default or purpose |
| --- | --- |
| `PORT` | HTTP port, default 8765. `--port` overrides it. |
| `EVAL_DB` | SQLite file path, default `eval.sqlite3` beside the code. |
| `EVAL_ALLOW_LIVE` | Defaults to 1 locally. Set 0 to disable live evaluations and LLM selectors. |
| `OPENAI_API_KEY` | Credential used for `api.openai.com`. |
| `EVAL_API_KEY` | Optional credential for a custom model server. |
| `EVAL_ALLOWED_HOSTS` | Comma-separated hostnames for deployments, without schemes or paths. |
| `RENDER_EXTERNAL_HOSTNAME` | Automatically supplied by Render and accepted by the app. |

SQLite storage persists locally across server restarts. The default database and Python cache are excluded from Git.

## Scoring and interpretation

A case passes when its output parses as JSON, contains exactly `title`, `date`, and `venue` as strings or null, and every field matches the reference. JSON indentation and key order are ignored. String values are compared exactly.

Each variant's pass rate excludes execution errors. The comparison also shows fixes, regressions, pairs with execution errors, and median duration. Duration includes request and scoring overhead. The database stores the exact cases, dataset fingerprint, prompts, requested model IDs, server URL, scorer version, raw responses, errors, and available token usage.

A suite contains 1–500 cases. JSONL stores one case per line, for example:

```json
{"id":"CUSTOM-001","input":"Title: Robotics Open House. Event date: 2027-02-10.","tag":"missing-info","expected":{"title":"Robotics Open House","date":"2027-02-10","venue":null}}
```

The current scorer evaluates event extraction. A different task requires its own expected-output schema and scorer.

## Adaptive stress testing

The candidate pool comes from the built-in seed cases. Transformations add a registration deadline, remove a venue, or prepend an outdated date while preserving or updating the reference answer.

The random strategy uses a fixed seed. Adaptive selection uses offline rules or a live LLM agent that inspects previous outcomes before choosing an unused case. Invalid agent choices fall back to the rules and appear in the trace. The LLM selector uses the comparison's shared server.

A discovery combines the variant, failed field or check, and transformation. The harness reruns a case before counting a new category as confirmed. Both strategies receive the same exploration-case budget. Confirmation reruns and selector calls add work outside that budget. These results support experiments on case selection. Several runs and varied seeds are needed for stronger conclusions.

## Troubleshooting

| Symptom | Action |
| --- | --- |
| Python command is unavailable | Try `py -3` on Windows or `python3` on macOS/Linux. |
| Address is already in use | Stop the old process or use `--port 9000`. |
| Live mode is unavailable | Check `EVAL_ALLOW_LIVE`. The supplied hosted demo sets it to 0. |
| Connection refused or timed out | Check that the model server is running, the URL is reachable from the harness, and the model is loaded. |
| Model not found | Copy the exact identifier from your server. |
| A response fails JSON validation | Inspect its raw response. Request only the required JSON object and use null for missing fields. |
| Unconfigured hostname | Add the deployment hostname to `EVAL_ALLOWED_HOSTS`. Render's provided hostname is accepted automatically. |
| Hosted data disappeared | Free hosting uses temporary storage. Export suites or run locally for persistent SQLite files. |
| Old UI after updating | Restart Python and hard refresh the browser. |

## Project files

- `harness.py` contains the server, model adapter, scorer, comparison engine, and stress testing.
- `app.js` controls the browser workspace.
- `index.html` and `style.css` define the UI.
- `guide.html` and `404.html` provide setup help and a recovery page.
- `favicon.png` is a small compressed brand asset.
- `render.yaml` configures a free demo deployment.

Source code, issues, and maintainer links currently point to the original project. When publishing a fork, update the links in `index.html`, `guide.html`, and this README to your repository.
## Grade a model out of 100

Open **Grade model** to use the scorecard workspace. The rubric contains 80 fixed tests, with 20 tests in each category:

| Category | Weight | Checks |
| --- | --- | --- |
| Instruction following | 25% | Exact text, JSON structure, formatting, and output constraints |
| Extraction | 25% | Event title, date, and venue extraction |
| Reasoning | 25% | Arithmetic and short mathematical word problems |
| Factual answers | 25% | Stable, short-answer knowledge questions with accepted aliases |

For a live run, select **Live model server**, enter the API base URL, and choose **Find models**. The app reads the server's `/models` endpoint and fills a model selector. You can also type an exact served model ID. Select **Grade model** to start 80 sequential requests.

Each test contributes equally within its category. Category scores are `passes / 20 × 100`. The overall score is the mean of the four category scores, displayed to one decimal place. Response duration, reported token usage, and execution errors appear alongside quality scores.

The report updates every two seconds and persists each result. You can navigate away and return to the grading history. Runs with unresolved execution errors keep affected category scores and the overall score pending. If the server restarts, active runs become interrupted and retain saved evidence. Start a new run to retry. One grading job can run at a time per server process.

The demo uses fixtures that deliberately fail 12 of 80 cases, producing a synthetic **85.0/100**. It works on the supplied free deployment without a model or inference charges.

The versioned rubric is `llm-capabilities-v1`. Its cases and scoring logic are inspectable in `benchmark.py`. This is a small project benchmark with basic reasoning and factual questions. Safety, hallucination behavior, multilingual performance, and long-context reasoning require additional tests. Known test exposure and provider generation defaults can affect results. Interpret scores against this rubric and repeat real-model runs before making broad comparisons.

Model inputs are served model IDs and endpoint URLs. The inference server manages the model files.

## Development checks

From the cloned repository root:

```sh
python -m unittest -v
node --check app.js
node --check grade.js
```

The Python checks cover rubric references, numeric scoring, JSON types, incomplete runs, recovery, hosted routes, and the existing comparison flow. Network-dependent behavior is mocked.

The grading UI lives in `grade.js`, the rubric lives in `benchmark.py`, and `test_harness.py` contains the regression checks.

## Interface and deployment notes

The workspace includes a mobile menu, visible keyboard focus, a skip link, dynamic page titles, a compressed favicon, setup help, a custom 404 page, and a status banner for progress, successes, and errors. The footer year updates automatically. Repository and maintainer links point to the original GitHub project.
