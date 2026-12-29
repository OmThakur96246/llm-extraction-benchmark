import json
import os
from pathlib import Path

from schema import JobPost

ROOT = Path(__file__).parent.parent
RESULTS = ROOT / "results"
POSTS = ROOT / "data" / "posts.jsonl"
ANSWERS = ROOT / "data" / "answers.jsonl"


def read_jsonl(path):
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def load_data():
    posts = {row["id"]: row["text"] for row in read_jsonl(POSTS)}
    answers = {}
    for row in read_jsonl(ANSWERS):
        post_id = row.pop("id")
        if post_id not in posts or post_id in answers:
            raise ValueError(f"answers.jsonl: {post_id} is a duplicate or has no post")
        answers[post_id] = JobPost.model_validate(row)
    return posts, answers


def write_safely(path, text):
    """Write a full copy first, so a crash cannot leave a half-written file."""
    temp = path.with_suffix(".tmp")
    temp.write_text(text, encoding="utf-8")
    os.replace(temp, path)


def save_answer(post_id, answer):
    posts, answers = load_data()
    if post_id not in posts:
        raise ValueError(f"No post called {post_id}")
    answers[post_id] = answer
    lines = [json.dumps({"id": i, **answers[i].model_dump()}, ensure_ascii=False) for i in posts if i in answers]
    write_safely(ANSWERS, "\n".join(lines) + "\n")
