# LLM Extraction Benchmark

Turns messy job posts into clean JSON with free local models and paid cloud models, then measures which one is good enough for the price.

## Results

30 made-up job posts, run in December 2026. **Claude Haiku 5.5 was the most accurate and fastest, for about $0.21 per 1,000 posts.** Llama 3.2 3B was the best free model.

| Model | Fields correct | Valid JSON | Invented values | Seconds per post | USD per 1,000 posts |
|---|---|---|---|---|---|
| Claude Haiku 5.5 | **95.1%** | 100% | **0** | **2.1** | 0.21 |
| Llama 3.2 3B (local) | 82.7% | 100% | 18 | 10.7 | 0 |
| Qwen 2.5 3B (local) | 75.2% | 100% | 14 | 12.2 | 0 |
| Llama 3.2 1B (local) | 27.2% | 43.3% | 12 | 12.6 | 0 |

![Bar chart of the score per field for the four models](results/accuracy.png)

The correct answers were written by an AI model (Claude), not by a person, so read [the limitations](#limitations-and-next-steps) before relying on these scores. Claude Opus 5.6 is set up but not tested yet. Scores per field are in `results/results.csv`.

## Screenshots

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

- **The smallest model could not keep to the format.** Llama 3.2 1B gave invalid JSON for 17 of 30 posts, even after a second try. That explains most of its low score.
- **Local models filled gaps instead of answering `null`.** One post says only "location is flexible", and all three local models answered "Remote". Another names no company, just "a reputed firm", and both 3B models returned that as the company.
- **Salary was the hardest field for the 3B models.** Qwen 2.5 3B left out 8 salaries that were in the post. Both 3B models also added extras the prompt excludes, such as "AUD 110k + 15.4% super".
- **Two numbers in one post caused mix-ups.** For "8+ years in software, 5+ of them on iOS", Qwen 2.5 3B answered 5 instead of 8.
- **Claude Haiku 5.5's misses were mostly about wording.** It kept "HTML/CSS" as one skill and dropped "max" from "18 lpa max". It also answered `null`, not 0, for two posts that accept any experience.

## Limitations and next steps

- 30 posts can show large differences between models, not small ones: one post is 3.3 points.
- The posts and the correct answers were both written by an AI model (Claude), and no person has checked the answers yet. This may favour Claude Haiku 5.5, and the posts may be easier than real ones.
- Some answers are judgement calls, such as 0 years for "apply whatever your experience", or "HTML" and "CSS" as two skills. Another labeller could decide differently.
- Exact match is strict: "Remote" and "Remote (Americas)" count as different.
- The first call to each local model includes loading it, which raises its average time slightly.
- Local speed depends on the computer. These models ran on a laptop CPU.
- Next: have a person check every answer, test Claude Opus 5.6, and add real public posts with personal details removed.

## License

MIT. See [LICENSE](LICENSE).
