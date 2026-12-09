# Eval Harness

Compare two LLM prompts on a campus event extraction task. Inspect regressions field by field and compare adaptive stress-test selection against a random baseline.

## Run locally

Requires Python 3.10+ and a browser. No Python packages are required.

```powershell
cd outputs/eval-harness
python harness.py
```

Open http://127.0.0.1:8765 and click **Run demo**. The app stores runs and suite changes in a local SQLite database. Set `EVAL_DB` to use a different database path. Use `python harness.py --demo` for a CLI-only fixture run.

## Demo walkthrough

1. Run the 40-case demo. Variant A should pass 16 cases and Variant B should pass 32. The regression count is 8.
2. Open a missing-venue regression. The expected venue is null and B returns Main Hall. Rerun the case to view the latest result alongside the original.
3. Open **Stress test**. Start with **Offline rules**. Compare discovery counts, expand a trace, and save a failing case back to the suite.
4. Use **Test suite** to edit, import, or export JSONL. Each row includes a unique id, input text, a tag, and an expected object with title, date and venue. Dates use YYYY-MM-DD and missing values use null.

The demo uses deterministic fixtures. Prompt changes are exercised in live mode.

## Live experiments

In **New run**, choose **Live model server** and enter an OpenAI-compatible API base URL and a model ID for each side. For OpenAI, use https://api.openai.com/v1 and set `OPENAI_API_KEY` in the harness server's environment before starting it. OpenAI requests can incur API charges. To isolate the prompt change, use the same model ID for A and B. See the local model instructions below for Ollama and LM Studio.

To use the LLM as the stress-test selector, choose **Live LLM agent** and enter its model ID. It chooses one remaining case at a time from a controlled built-in seed pool using the prior results. Invalid choices fall back to the rule selector, with the fallback shown in the trace. The random baseline uses a fixed seed. A discovery is a model-side, failing-field, and transformation combination that appears again on a confirmation rerun. Both strategies receive the same number of exploration cases. Confirmation reruns and selector calls add work outside that budget. Run at several budgets before drawing conclusions.

Each stored comparison includes its exact cases, dataset fingerprint, requested model IDs, prompts, scorer version, raw outputs, error states, latency, and token usage where the provider supplies it. Provider defaults apply to generation settings. The scorer checks strict JSON structure and field equality. A model's pass rate excludes its execution errors, and the dashboard reports pairs with errors separately.

## Evaluate a local model

Start your model server and ensure the model is installed or loaded. Restart the harness after updating these files, then refresh the browser.

1. Open **New run** and choose **Live model server**.
2. Enter the shared API base URL. Ollama commonly uses http://localhost:11434/v1. LM Studio commonly uses http://localhost:1234/v1. Use the actual port shown by your server.
3. Enter the exact model identifier for A and B. With Ollama, use a name shown by `ollama list`. For LM Studio, use the identifier exposed by its server.
4. To compare prompts, enter the same model ID on both sides and change the prompts. To compare models, keep the prompts identical and choose two model IDs served by that server.
5. Select **Quick run** first. It submits up to five cases to both variants, then shows the real outputs and field-level verdicts.
6. Run the full suite when that succeeds. Inspect errors before interpreting pass rates.

The harness calls the server's OpenAI-compatible `/chat/completions` endpoint. Local servers without authentication require no API key. If your server requires a bearer token, set `EVAL_API_KEY` in the harness process environment before starting it. Calls to api.openai.com use `OPENAI_API_KEY`. The OpenAI key is sent only to that hostname. Each run saves its server URL so reruns use the same connection. Old live runs default to the OpenAI endpoint.

Live evaluations submit one case at a time, with a 180-second timeout per model response to accommodate local inference. Provider generation defaults apply. Model files remain managed by your inference server. The LLM stress-test selector uses the comparison's shared server URL.

This suite measures structured event extraction. To evaluate another task, the scorer and expected-output schema need to be changed along with the dataset.

Official connection references:
- https://docs.ollama.com/api/openai-compatibility
- https://lmstudio.ai/docs/developer/openai-compat
