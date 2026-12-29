import json
import os
from pathlib import Path

import litellm
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd
from dotenv import load_dotenv

from extract import extract
from schema import JobPost
from score import SIMPLE_FIELDS, precision_recall, score_post

ROOT = Path(__file__).parent.parent
RESULTS = ROOT / "results"

# Name in the results -> (LiteLLM model id, call settings). Swap models here.
# After litellm_proxy/ use a name that src/list_models.py prints.
# Current Claude models reject temperature, so only the local model sets it.
CLAUDE = {"max_tokens": 8000, "num_retries": 2}
MODELS = {
    "Llama 3.2 3B (local)": ("ollama_chat/llama3.2:3b", {"max_tokens": 1000, "temperature": 0}),
    "Claude Haiku 5.5": ("litellm_proxy/anthropic/claude-haiku-5-5", CLAUDE),
    "Claude Opus 5.6": ("litellm_proxy/anthropic/claude-opus-5-6", CLAUDE),
}
# LiteLLM 1.115.1 has no price for this model. $4 / $20 per million tokens, December 2026.
litellm.register_model({"claude-opus-5-6": {
    "input_cost_per_token": 4e-6, "output_cost_per_token": 20e-6, "litellm_provider": "anthropic", "mode": "chat",
}})
COLORS = dict(zip(MODELS, ["#257de0", "#f47230", "#00b894"]))


def read_jsonl(path):
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def load_data():
    posts = {row["id"]: row["text"] for row in read_jsonl(ROOT / "data" / "posts.jsonl")}
    answers = {}
    for row in read_jsonl(ROOT / "data" / "answers.jsonl"):
        post_id = row.pop("id")
        if post_id not in posts or post_id in answers:
            raise SystemExit(f"answers.jsonl: {post_id} is a duplicate or has no post")
        answers[post_id] = JobPost.model_validate(row)
    return posts, answers


def benchmark(name, posts, answers):
    """Run one model on every labelled post. Returns (table row, list of mistakes)."""
    model, params = MODELS[name]
    n = len(answers)
    valid = invented = tp = fp = fn = 0
    seconds = cost = 0.0
    correct = dict.fromkeys(SIMPLE_FIELDS, 0)
    mistakes = []
    for post_id, answer in answers.items():
        predicted, post_seconds, post_cost = extract(model, params, posts[post_id])
        s = score_post(predicted, answer, posts[post_id])
        valid += predicted is not None
        seconds += post_seconds
        cost += post_cost
        invented += s["invented"]
        tp, fp, fn = tp + s["tp"], fp + s["fp"], fn + s["fn"]
        for field in SIMPLE_FIELDS:
            correct[field] += s["correct"][field]
        mistakes += [(name, post_id, *m) for m in s["mistakes"]]
    precision, recall = precision_recall(tp, fp, fn)
    row = {
        "model": name,
        "posts": n,
        **{f"{field} %": 100 * correct[field] / n for field in SIMPLE_FIELDS},
        "skills precision %": 100 * precision,
        "skills recall %": 100 * recall,
        "valid JSON %": 100 * valid / n,
        "invented values": invented,
        "seconds per post": seconds / n,
        "USD per 1000 posts": 1000 * cost / n,
    }
    return row, mistakes


def save_chart(table):
    columns = [c for c in table.columns if c.endswith("%") and c != "valid JSON %"]
    fig, ax = plt.subplots(figsize=(10, 4.5), facecolor="#ffffff")
    ax.set_facecolor("#ffffff")
    width = 0.8 / len(table)
    for i, (name, row) in enumerate(table.iterrows()):
        x = [c + (i - (len(table) - 1) / 2) * width for c in range(len(columns))]
        bars = ax.bar(x, row[columns], width, label=name, color=COLORS[name], edgecolor="#ffffff", linewidth=2)
        ax.bar_label(bars, fmt="%.0f", fontsize=8, color="#666666", padding=1)
    ax.set_xticks(range(len(columns)), [c.removesuffix(" %").replace("_", " ").replace(" ", "\n") for c in columns])
    ax.set_ylim(0, 105)
    ax.set_ylabel("%")
    ax.set_title(f"Score per field ({table['posts'].iloc[0]} posts)", loc="left", pad=30)
    ax.yaxis.grid(True, color="#e6e6e6", linewidth=0.8)
    ax.set_axisbelow(True)
    ax.spines[["top", "right", "left"]].set_visible(False)
    ax.tick_params(length=0)
    ax.legend(frameon=False, ncols=3, loc="lower left", bbox_to_anchor=(0, 1), borderaxespad=0.2)
    fig.savefig(RESULTS / "accuracy.png", dpi=150, bbox_inches="tight")


def main():
    load_dotenv(ROOT / ".env")
    posts, answers = load_data()
    print(f"{len(answers)} of {len(posts)} posts have an answer; only those are scored.")

    rows, mistakes, skipped = [], [], []
    for name in MODELS:
        if MODELS[name][0].startswith("litellm_proxy/") and not (
            os.getenv("LITELLM_PROXY_API_BASE") and os.getenv("LITELLM_PROXY_API_KEY")
        ):
            skipped.append(name)
            print(f"SKIPPED {name}: set LITELLM_PROXY_API_BASE and LITELLM_PROXY_API_KEY in .env")
            continue
        print(f"Running {name} ...", flush=True)
        try:
            row, model_mistakes = benchmark(name, posts, answers)
        except (litellm.AuthenticationError, litellm.APIConnectionError, litellm.NotFoundError) as error:
            skipped.append(name)
            print(f"  SKIPPED: {type(error).__name__}: {str(error).splitlines()[0][:200]}")
            continue
        rows.append(row)
        mistakes += model_mistakes
    if not rows:
        raise SystemExit("No model could run. Check that Ollama is running and .env has your key.")

    RESULTS.mkdir(exist_ok=True)
    table = pd.DataFrame(rows).set_index("model").round(4)
    table.to_csv(RESULTS / "results.csv", encoding="utf-8-sig")
    pd.DataFrame(mistakes, columns=["model", "post", "field", "expected", "got", "type"]).to_csv(
        RESULTS / "mistakes.csv", index=False, encoding="utf-8-sig"
    )
    save_chart(table)
    print("\n" + table.T.to_string())
    print(f"\nSaved results.csv, mistakes.csv and accuracy.png in {RESULTS}")
    if skipped:
        raise SystemExit(f"INCOMPLETE: skipped {', '.join(skipped)}")


if __name__ == "__main__":
    main()
