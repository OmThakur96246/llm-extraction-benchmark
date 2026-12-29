SIMPLE_FIELDS = ["role", "company", "location", "min_experience_years", "salary"]


def norm(value):
    """Ignore case and spacing, so 'Acme  Labs' equals 'acme labs'. Empty text means not stated.

    ui/llm-extraction-benchmark-ui/script.js scores with the same rules. Change both together.
    """
    return " ".join(value.casefold().split()) or None if isinstance(value, str) else value


def score_post(predicted, answer, post):
    """Compare one prediction (JobPost, or None if invalid) with the correct answer.

    Returns correct (field -> bool), tp/fp/fn for skills, invented (count), and mistakes.
    Invented = a value where the answer is null, or text that is not in the post.
    """
    result = {"correct": {}, "tp": 0, "fp": 0, "fn": 0, "invented": 0, "mistakes": []}
    want_skills = {norm(s) for s in answer.skills or []} - {None}
    if predicted is None:
        result["correct"] = dict.fromkeys(SIMPLE_FIELDS, False)
        result["fn"] = len(want_skills)
        result["mistakes"].append(("all", "valid JSON", None, "invalid_json"))
        return result

    source = norm(post)
    for field in SIMPLE_FIELDS:
        want, got = getattr(answer, field), getattr(predicted, field)
        correct = norm(want) == norm(got)
        result["correct"][field] = correct
        if correct:
            continue
        if norm(got) is None:
            kind = "missed"
        elif want is None or (isinstance(got, str) and norm(got) not in source):
            kind = "invented"
            result["invented"] += 1
        else:
            kind = "wrong"
        result["mistakes"].append((field, want, got, kind))

    got_skills = {norm(s) for s in predicted.skills or []} - {None}
    result["tp"] = len(want_skills & got_skills)
    result["fp"] = len(got_skills - want_skills)
    result["fn"] = len(want_skills - got_skills)
    for skill in sorted(got_skills - want_skills):
        kind = "wrong" if want_skills and skill in source else "invented"
        result["invented"] += kind == "invented"
        result["mistakes"].append(("skills", None, skill, kind))
    for skill in sorted(want_skills - got_skills):
        result["mistakes"].append(("skills", skill, None, "missed"))
    return result


def precision_recall(tp, fp, fn):
    """Nothing returned means no wrong skills (1.0); nothing wanted means none missed (1.0)."""
    return (tp / (tp + fp) if tp + fp else 1.0, tp / (tp + fn) if tp + fn else 1.0)
