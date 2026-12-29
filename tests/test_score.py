import pytest
from pydantic import ValidationError

import extract
from schema import JobPost
from score import precision_recall, score_post

POST = "Acme Labs hires a Data Engineer in Pune. Python, SQL. 3+ years."
ANSWER = JobPost(
    role="Data Engineer", company="Acme Labs", location="Pune",
    skills=["Python", "SQL"], min_experience_years=3, salary=None,
)


def change(**fields):
    return ANSWER.model_copy(update=fields)


def test_perfect_ignores_case_and_spacing():
    s = score_post(change(company="ACME  labs", skills=["sql", "python"]), ANSWER, POST)
    assert all(s["correct"].values())
    assert (s["tp"], s["fp"], s["fn"], s["mistakes"]) == (2, 0, 0, [])


@pytest.mark.parametrize("fields, kind, invented", [
    ({"salary": "10 LPA"}, "invented", 1),      # answer is null
    ({"company": "Google"}, "invented", 1),     # not in the post
    ({"role": "Engineer"}, "wrong", 0),         # in the post, but not the answer
    ({"min_experience_years": 5}, "wrong", 0),
    ({"location": None}, "missed", 0),
    ({"skills": ["Python", "SQL", "Spark"]}, "invented", 1),
    ({"skills": ["Python"]}, "missed", 0),
])
def test_mistake_types(fields, kind, invented):
    s = score_post(change(**fields), ANSWER, POST)
    assert [m[3] for m in s["mistakes"]] == [kind]
    assert s["invented"] == invented


def test_empty_text_means_not_stated():
    assert score_post(change(salary=" ", skills=["Python", "SQL", ""]), ANSWER, POST)["mistakes"] == []


def test_skills_are_invented_when_the_answer_has_none():
    s = score_post(ANSWER, change(skills=None), POST)
    assert (s["invented"], s["fp"]) == (2, 2)


def test_invalid_json_counts_every_field_wrong():
    s = score_post(None, ANSWER, POST)
    assert not any(s["correct"].values())
    assert s["fn"] == 2


def test_precision_recall():
    assert precision_recall(2, 2, 0) == (0.5, 1.0)
    assert precision_recall(0, 0, 0) == (1.0, 1.0)
    assert precision_recall(0, 0, 3) == (1.0, 0.0)


def test_parse_accepts_fence_and_rejects_missing_key():
    good = ANSWER.model_dump_json()
    assert extract.parse(f"```json\n{good}\n```") == ANSWER
    for bad in ('{"role": "x"}', "", f"Here you go: {good}"):
        with pytest.raises(ValidationError):
            extract.parse(bad)


@pytest.mark.parametrize("replies, expected", [
    (["oops", ANSWER.model_dump_json()], ANSWER),
    (["oops", "oops"], None),
])
def test_one_retry_then_failure(monkeypatch, replies, expected):
    queue = iter(replies)
    monkeypatch.setattr(extract, "call_model", lambda *a: {"text": next(queue), "seconds": 1.0, "cost": 0.5})
    assert extract.extract("m", {}, POST) == (expected, 2.0, 1.0)
