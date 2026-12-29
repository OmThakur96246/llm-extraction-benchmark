import json
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

import pytest

import app
import data

ANSWER = {"role": "Chef", "company": None, "location": "Oslo", "skills": None, "min_experience_years": 0, "salary": "₹5"}


@pytest.fixture
def url(tmp_path, monkeypatch):
    monkeypatch.setattr(data, "POSTS", tmp_path / "posts.jsonl")
    monkeypatch.setattr(data, "ANSWERS", tmp_path / "answers.jsonl")
    monkeypatch.setattr(data, "RESULTS", tmp_path)
    data.POSTS.write_text('{"id": "a", "text": "A"}\n{"id": "b", "text": "B"}\n', encoding="utf-8")
    data.ANSWERS.write_text(json.dumps({"id": "b", **ANSWER}) + "\n", encoding="utf-8")
    server = ThreadingHTTPServer(("127.0.0.1", 0), app.Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}"
    server.shutdown()


def call(url, body=None, **headers):
    payload = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(url, payload, {"Content-Type": "application/json", **headers})
    try:
        with urllib.request.urlopen(request) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        return error.code, json.load(error)


def test_save_keeps_other_answers_and_post_order(url):
    assert call(url + "/api/answers", {"id": "a", "answer": ANSWER})[0] == 200
    assert [row["id"] for row in data.read_jsonl(data.ANSWERS)] == ["a", "b"]
    status, page = call(url + "/api/data")
    assert status == 200
    assert page["answers"]["a"] == ANSWER
    assert page["posts"] == {"a": "A", "b": "B"}


@pytest.mark.parametrize("path", app.FILES)
def test_page_files_exist(url, path):
    with urllib.request.urlopen(url + path) as response:
        assert response.status == 200


def test_results_file(url):
    assert call(url + "/results.json")[0] == 404
    (data.RESULTS / "results.json").write_text('{"models": []}', encoding="utf-8")
    assert call(url + "/results.json") == (200, {"models": []})


@pytest.mark.parametrize("body", [
    {"id": "zzz", "answer": ANSWER}, {"id": "a", "answer": {"role": "x"}}, {"id": "a"}, [],
])
def test_bad_save_changes_nothing(url, body):
    before = data.ANSWERS.read_bytes()
    assert call(url + "/api/answers", body)[0] == 400
    assert data.ANSWERS.read_bytes() == before


def test_other_websites_are_refused(url):
    body = {"id": "a", "answer": ANSWER}
    assert call(url + "/api/data", Host="evil.example")[0] == 403
    assert call(url + "/api/answers", body, **{"Content-Type": "text/plain"})[0] == 404


# ---- models added on the page

REPLY = json.dumps({**ANSWER, "role": "Chef"})


class FakeProxy(app.BaseHTTPRequestHandler):
    keys = []

    def do_GET(self):
        self.answer({"data": [{"id": "b"}, {"id": "a"}, {"id": "all/*"}]})

    def do_POST(self):
        self.rfile.read(int(self.headers["Content-Length"]))
        self.answer({"id": "1", "object": "chat.completion", "created": 1, "model": "a", "choices": [
            {"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": REPLY}}]})

    def answer(self, body):
        self.keys.append(self.headers["Authorization"])
        good = self.headers["Authorization"] in ("Bearer good", "Bearer no-key")
        raw = json.dumps(body if good else {"error": {"message": "bad key secret-1"}}).encode()
        self.send_response(200 if good else 401)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, *args):
        pass


@pytest.fixture
def proxy(tmp_path, monkeypatch):
    monkeypatch.setattr(app.models, "CUSTOM", tmp_path / "custom.json")
    monkeypatch.setenv("LITELLM_PROXY_API_BASE", "http://127.0.0.1:1")
    monkeypatch.setenv("LITELLM_PROXY_API_KEY", "env-key")
    FakeProxy.keys = []
    server = ThreadingHTTPServer(("127.0.0.1", 0), FakeProxy)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}"
    server.shutdown()


def test_add_and_remove_model_never_returns_the_key(url, proxy):
    form = {"name": "Mine", "url": proxy + "/", "key": "secret-1", "model": "a"}
    assert call(url + "/api/models/add", form)[0] == 200
    assert call(url + "/api/models/add", {**form, "name": "mine"})[0] == 400
    listed = call(url + "/api/models")[1]
    assert listed[-1] == {"name": "Mine", "model": "a", "custom": True, "via": "your URL"}
    assert "secret-1" not in json.dumps(listed)
    assert app.models.all_models()["Mine"][1]["api_key"] == "secret-1"
    call(url + "/api/models/remove", {"name": "Mine"})
    assert app.models.load_custom() == []


@pytest.mark.parametrize("form", [
    {"name": "x", "url": "file:///c:/x", "model": "a"}, {"name": "x", "key": "k", "model": "a"},
    {"provider": "other", "name": "x", "model": "a"},
    {"name": "x", "url": "http://h"}, {"url": "http://h", "model": "a"}, [],
])
def test_bad_model_form(url, proxy, form):
    assert call(url + "/api/models/add", form)[0] == 400
    assert app.models.load_custom() == []


def test_find_and_try_model(url, proxy):
    good = {"url": proxy, "key": "good", "model": "a"}
    assert call(url + "/api/models/find", good)[1] == {"models": ["a", "b"], "key_checked": True}
    result = call(url + "/api/models/test", good)[1]
    assert result["ok"] and result["output"]["role"] == "Chef"

    bad = call(url + "/api/models/test", {**good, "key": "secret-1"})[1]
    assert bad["reason"] == "The API key was rejected"
    assert "secret-1" not in bad["detail"]


def test_env_key_is_not_sent_to_another_url(url, proxy):
    form = {"url": proxy, "model": "a"}
    assert call(url + "/api/models/find", form)[1]["key_checked"] is False
    assert call(url + "/api/models/test", form)[1]["ok"]
    assert set(FakeProxy.keys) == {"Bearer no-key"}


def test_run_start_and_stop(url, monkeypatch):
    monkeypatch.setattr(app, "RUN_COMMAND", [app.sys.executable, "-u", "-c", "import time; print('hi'); time.sleep(60)"])
    assert call(url + "/api/run/start", {})[0] == 200
    assert call(url + "/api/run/start", {})[0] == 400
    assert call(url + "/api/run")[1]["running"]
    call(url + "/api/run/stop", {})
    app.Run.process.wait(10)
    assert not call(url + "/api/run")[1]["running"]


@pytest.mark.parametrize("message, reason", [
    ("Error code: 401 - litellm.AuthenticationError: AnthropicException - invalid x-api-key", "Anthropic rejected the proxy's own key"),
    ("AnthropicException - invalid x-api-key", "The API key was rejected"),
    ("credit balance is too low", "no credit"),
    ("Litellm_proxyException - Invalid proxy server token passed", "The API key was rejected"),
])
def test_says_whose_key_was_rejected(message, reason):
    from extract import explain, litellm

    assert reason in explain(litellm.AuthenticationError(message, "litellm_proxy", "a"))


def test_claude_key_connects_both_models_directly(url, proxy, tmp_path, monkeypatch):
    env = tmp_path / ".env"
    env.write_text("LITELLM_PROXY_API_KEY=keep-me\n", encoding="utf-8")
    monkeypatch.setattr(app.models, "ENV", env)
    monkeypatch.setenv("ANTHROPIC_API_KEY", "")
    claude = lambda: {m["name"]: m["via"] for m in call(url + "/api/models")[1] if "Claude" in m["name"]}
    assert set(claude().values()) == {"LiteLLM"}

    for wrong in ("sk-litellm", "", "sk-ant-a\nX=1"):
        assert call(url + "/api/claude/save", {"key": wrong})[0] == 400
    assert call(url + "/api/claude/save", {"key": " sk-ant-test "})[0] == 200
    assert claude() == {"Claude Haiku 5.5": "Claude key", "Claude Opus 5.6": "Claude key"}
    assert app.models.all_models()["Claude Haiku 5.5"][0] == "anthropic/claude-haiku-5-5"
    assert "sk-ant-test" in env.read_text() and "keep-me" in env.read_text()

    call(url + "/api/claude/remove", {})
    assert set(claude().values()) == {"LiteLLM"}
    assert "sk-ant-test" not in env.read_text() and "keep-me" in env.read_text()


def test_provider_model_needs_only_a_key(url, proxy, monkeypatch):
    monkeypatch.setitem(app.models.PROVIDERS, "groq", ("Groq", proxy, "https://keys"))
    form = {"provider": "groq", "name": "Fast", "model": "a"}
    assert call(url + "/api/models/find", form) == (400, {"error": "Enter your Groq API key"})
    assert call(url + "/api/models/find", {**form, "key": "wrong"}) == (400, {"error": "The API key was rejected"})
    assert call(url + "/api/models/find", {**form, "key": "good"})[1] == {"models": ["a", "b"], "key_checked": True}

    assert call(url + "/api/models/add", {**form, "key": "good"})[0] == 200
    assert app.models.all_models()["Fast"] == ("groq/a", {**app.models.API, "api_key": "good"})
    # The saved key is reused for the next model, but only for the same provider.
    assert call(url + "/api/models/add", {**form, "name": "Fast 2"})[0] == 200
    assert app.models.all_models()["Fast 2"][1]["api_key"] == "good"
    assert call(url + "/api/models/add", {**form, "name": "Other", "provider": "xai"})[0] == 400
    assert call(url + "/api/models/add", {**form, "name": "Bad", "provider": "nope", "key": "k"})[0] == 400
    providers = call(url + "/api/providers")[1]
    assert [p["id"] for p in providers if p["saved"]] == ["groq"]
    assert "good" not in json.dumps(providers)
