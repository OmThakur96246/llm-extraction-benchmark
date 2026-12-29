# LLM Extraction Benchmark

Turns messy job posts into clean JSON with 5 different models (3 free local ones and 2 paid Claude ones), then measures which one is good enough for the price.

## Results

Not published yet. Label the posts, run the benchmark, then paste the numbers from `results/results.csv` here.

<!-- After the full run, add: the results table, results/accuracy.png, and a demo GIF. -->

## Screenshots

These show an early test on 5 of the 30 posts, so the scores are not final.

**Results:** models ranked by accuracy, with speed, cost and invented values.

![Ranking of four models by fields correct, with a chart of accuracy against monthly cost](docs/results.png)

**Read the posts:** each model's answer next to the correct one. Here three models invented a location the post never gives.

![One job post with the correct answer and four models' answers, invented values marked in red](docs/compare.png)

**AI models:** connect a model with an API key, test it, then run the benchmark.

![List of models to compare beside a form to connect a new model, with OpenRouter selected](docs/ai-models.png)

## How it works

```mermaid
flowchart LR
    A[Job post] --> B[Prompt] --> C[Model via LiteLLM] --> D{Valid against<br/>Pydantic schema?}
    D -- yes --> E[Compare with correct answer] --> F[Table, chart, mistakes]
    D -- no, first time --> C
    D -- no, second time --> G[Count as failure] --> F
```

## Setup (Windows, with Python 3.11 and Ollama installed)

```powershell
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
ollama pull llama3.2:1b; ollama pull qwen2.5:3b; ollama pull llama3.2:3b
```

The two Claude models work with either a Claude API key or a LiteLLM proxy. Copy `.env.example` to `.env` and fill in one of them, or enter it on the web page under **AI models**. For a proxy, list the models your key can use, and put those names after `litellm_proxy/` in `MODELS` in `src/models.py`:

```powershell
.venv\Scripts\python src\list_models.py
```

## Run

```powershell
.venv\Scripts\python src\run.py
.venv\Scripts\python -m pytest
```

## Web page

```powershell
.venv\Scripts\python src\app.py
```

This opens http://localhost:8765, reachable only from your own computer. You can rank the models, weigh accuracy against cost, read every mistake in its post, play against the models, and write correct answers (saved to `data/answers.jsonl`).

Under **AI models** you can add models from OpenRouter, OpenAI, Google Gemini, Groq, Mistral, DeepSeek, Together AI, xAI, a LiteLLM proxy or any OpenAI-style URL, test it on one post, and run the benchmark. Added models and their API keys are saved as plain text in `custom_models.json`, which Git ignores. Do not share that file.

The page is in `ui/llm-extraction-benchmark-ui`. It scores the outputs itself, with the same rules as `src/score.py`. It adds one number the table does not have: overall fields correct, the average over all six fields with skills scored by F1.

## Notes on running

A model with no key or no server is skipped (even if its replies are saved), and the run is reported as incomplete. Every reply is saved in `results/cache`, so rerunning is free. Delete that folder to measure again. To change models, use **AI models** on the web page or edit `MODELS` in `src/models.py`.

## Labelling rules

Only posts with a line in `data/answers.jsonl` are scored.

- Copy text exactly as written in the post. Not stated means `null`.
- `role`: the title only, without "urgent" or contract details.
- `location`: the city, region or "Remote", without "hybrid" or office days.
- `skills`: every skill or tool asked for, including nice-to-haves.
- `min_experience_years`: the lower number of a range. "No experience needed" is 0. 18 months is 1.5.
- `salary`: the amount with currency and period, without bonus or equity. "Competitive" is `null`.

If you change a rule, change the prompt in `src/extract.py` to match, or models lose points for something they were never told.

## What is measured

| Measure | Meaning |
|---|---|
| Field % | Exact match, ignoring case and spacing. Invalid JSON counts as wrong. |
| Skills precision / recall | Share of returned skills that are right / share of correct skills that were found |
| Valid JSON % | Passed the schema within two tries. A code fence around the JSON is allowed. |
| Invented values | A value where the answer is `null`, or text that does not appear in the post |
| Seconds, USD | Averages over all posts, including retries |

`results/mistakes.csv` lists every mistake with an automatic type: missed, wrong, invented or invalid_json.

## What failed and why

To write after reading `results/mistakes.csv`.

## Limitations and next steps

- 30 posts can show large differences between models, not small ones: one post is 3.3 points.
- The posts are made up and written by an AI model (Claude), so they may be easier than real ones, and may favour the Claude models.
- Exact match is strict: "Remote" and "Remote (Americas)" count as different.
- The first call to each local model includes loading it, which raises its average time slightly.
- Local speed depends on the computer. These models ran on a laptop CPU.
- Next: add real public posts with personal details removed.
