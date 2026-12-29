import json
import os

import matplotlib
import openai

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd

from data import RESULTS, ROOT, load_data
from extract import explain, extract
from models import all_models
from score import SIMPLE_FIELDS, precision_recall, score_post

PALETTE = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"]


def benchmark(name, model, params, posts, answers):
    """Run one model on every labelled post. Returns (table row, post id -> output and mistakes)."""
    n = len(answers)
    valid = invented = tp = fp = fn = 0
    seconds = cost = 0.0
    correct = dict.fromkeys(SIMPLE_FIELDS, 0)
    details = {}
    for done, (post_id, answer) in enumerate(answers.items(), 1):
        print(f"{name}: post {done} of {n}", flush=True)
        predicted, post_seconds, post_cost = extract(model, params, posts[post_id])
        s = score_post(predicted, answer, posts[post_id])
        valid += predicted is not None
        seconds += post_seconds
        cost += post_cost
        invented += s["invented"]
        tp, fp, fn = tp + s["tp"], fp + s["fp"], fn + s["fn"]
        for field in SIMPLE_FIELDS:
            correct[field] += s["correct"][field]
        details[post_id] = {
            "output": predicted and predicted.model_dump(),
            "seconds": post_seconds,
            "cost_usd": None if post_cost != post_cost else post_cost,  # NaN (unknown) is not valid JSON
            "mistakes": s["mistakes"],
        }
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
    return row, details


def save_chart(table, names):
    columns = [c for c in table.columns if c.endswith("%") and c != "valid JSON %"]
    fig, ax = plt.subplots(figsize=(13, 4.5), facecolor="#ffffff")
    ax.set_facecolor("#ffffff")
    width = 0.8 / len(table)
    # shortcut: models after the eighth share grey, split the chart if you compare that many
    colors = dict(zip(names, PALETTE))
    for i, (name, row) in enumerate(table.iterrows()):
        x = [c + (i - (len(table) - 1) / 2) * width for c in range(len(columns))]
        bars = ax.bar(x, row[columns], width, label=name, color=colors.get(name, "#8a8a8a"), edgecolor="#ffffff", linewidth=2)
        ax.bar_label(bars, fmt="%.0f", fontsize=8, color="#666666", padding=1)
    ax.set_xticks(range(len(columns)), [c.removesuffix(" %").replace("_", " ").replace(" ", "\n") for c in columns])
    ax.set_ylim(0, 105)
    ax.set_ylabel("%")
    ax.set_title(f"Score per field ({table['posts'].iloc[0]} posts)", loc="left", pad=30)
    ax.yaxis.grid(True, color="#e6e6e6", linewidth=0.8)
    ax.set_axisbelow(True)
    ax.spines[["top", "right", "left"]].set_visible(False)
    ax.tick_params(length=0)
    ax.legend(frameon=False, ncols=len(table), loc="lower left", bbox_to_anchor=(0, 1), borderaxespad=0.2)
    fig.savefig(RESULTS / "accuracy.png", dpi=150, bbox_inches="tight")


def main():
    models = all_models()
    posts, answers = load_data()
    print(f"{len(answers)} of {len(posts)} posts have an answer; only those are scored.")

    rows, mistakes, predictions, skipped = [], [], [], {}
    for name, (model, params) in models.items():
        if model.startswith("litellm_proxy/") and "api_base" not in params and not (
            os.getenv("LITELLM_PROXY_API_BASE") and os.getenv("LITELLM_PROXY_API_KEY")
        ):
            skipped[name] = "No LiteLLM URL or key in .env"
            print(f"SKIPPED {name}: set LITELLM_PROXY_API_BASE and LITELLM_PROXY_API_KEY in .env")
            continue
        try:
            row, details = benchmark(name, model, params, posts, answers)
        except openai.OpenAIError as error:
            skipped[name] = explain(error)
            print(f"SKIPPED {name}: {skipped[name]}", flush=True)
            continue
        rows.append(row)
        mistakes += [(name, post_id, *m) for post_id, d in details.items() for m in d["mistakes"]]
        for post_id, d in details.items():
            del d["mistakes"]
            predictions.append({"model_id": name, "post_id": post_id, **d})
    if not rows:
        raise SystemExit("No model could run. Check that Ollama is running and .env has your key.")

    RESULTS.mkdir(exist_ok=True)
    table = pd.DataFrame(rows).set_index("model").round(4)
    table.to_csv(RESULTS / "results.csv", encoding="utf-8-sig")
    pd.DataFrame(mistakes, columns=["model", "post", "field", "expected", "got", "type"]).to_csv(
        RESULTS / "mistakes.csv", index=False, encoding="utf-8-sig"
    )
    save_chart(table, models)
    page = {
        "models": [
            {"id": name, "name": name, "type": "Runs on your laptop" if models[name][0].startswith("ollama") else "API"}
            for name in table.index
        ],
        "posts": [{"id": i, "text": posts[i], "answer": a.model_dump()} for i, a in answers.items()],
        "predictions": predictions,
        "skipped": skipped,
    }
    (RESULTS / "results.json").write_text(json.dumps(page, ensure_ascii=False, indent=1), encoding="utf-8")
    print("\n" + table.T.to_string())
    print(f"\nSaved results.csv, results.json, mistakes.csv and accuracy.png in {RESULTS}")
    if skipped:
        raise SystemExit(f"INCOMPLETE: skipped {', '.join(skipped)}")


if __name__ == "__main__":
    main()
