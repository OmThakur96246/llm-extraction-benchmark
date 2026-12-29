"""The models to compare: the built-in ones, plus any added on the web page."""
import json
import os
import urllib.request
from urllib.parse import urlsplit

from dotenv import load_dotenv, set_key, unset_key

from data import ROOT, write_safely

ENV = ROOT / ".env"
load_dotenv(ENV)

# Holds API keys, so it is in .gitignore. Never send its keys to the page.
CUSTOM = ROOT / "custom_models.json"

# Name in the results -> (LiteLLM model id, call settings). Swap models here.
# After litellm_proxy/ use a name that src/list_models.py prints.
# Current Claude models reject temperature, so only the local models set it.
LOCAL = {"max_tokens": 1000, "temperature": 0}
API = {"max_tokens": 8000, "num_retries": 2}
MODELS = {
    "Llama 3.2 1B (local)": ("ollama_chat/llama3.2:1b", LOCAL),
    "Qwen 2.5 3B (local)": ("ollama_chat/qwen2.5:3b", LOCAL),
    "Llama 3.2 3B (local)": ("ollama_chat/llama3.2:3b", LOCAL),
    "Claude Haiku 5.5": ("litellm_proxy/anthropic/claude-haiku-5-5", API),
    "Claude Opus 5.6": ("litellm_proxy/anthropic/claude-opus-5-6", API),
}

# LiteLLM provider name -> (name to show, URL that lists its models, page that gives out keys)
PROVIDERS = {
    "openrouter": ("OpenRouter", "https://openrouter.ai/api/v1", "https://openrouter.ai/keys"),
    "openai": ("OpenAI", "https://api.openai.com/v1", "https://platform.openai.com/api-keys"),
    "gemini": ("Google Gemini", "https://generativelanguage.googleapis.com/v1beta/openai", "https://aistudio.google.com/apikey"),
    "groq": ("Groq", "https://api.groq.com/openai/v1", "https://console.groq.com/keys"),
    "mistral": ("Mistral", "https://api.mistral.ai/v1", "https://console.mistral.ai/api-keys"),
    "deepseek": ("DeepSeek", "https://api.deepseek.com", "https://platform.deepseek.com/api_keys"),
    "together_ai": ("Together AI", "https://api.together.xyz/v1", "https://api.together.ai/settings/api-keys"),
    "xai": ("xAI (Grok)", "https://api.x.ai/v1", "https://console.x.ai"),
}


def load_custom():
    return json.loads(CUSTOM.read_text(encoding="utf-8")) if CUSTOM.exists() else []


def settings(custom):
    """No provider and no URL means the proxy in .env. A URL without a key must not fall back to the .env key."""
    if custom.get("provider"):
        return f"{custom['provider']}/{custom['model']}", {**API, "api_key": custom["key"]}
    own = {"api_base": custom["url"], "api_key": custom["key"] or "no-key"} if custom["url"] else {}
    return f"litellm_proxy/{custom['model']}", {**API, **own}


def direct(key=None):
    """The built-in Claude models, called at Anthropic instead of through the proxy."""
    return {
        name: (model.removeprefix("litellm_proxy/"), {**params, **({"api_key": key} if key else {})})
        for name, (model, params) in MODELS.items() if "/anthropic/" in model
    }


def all_models():
    """A Claude key wins over the proxy for the built-in Claude models."""
    claude = direct() if os.getenv("ANTHROPIC_API_KEY") else {}
    return {**MODELS, **claude, **{c["name"]: settings(c) for c in load_custom()}}


def claude_key(body):
    key = str(body.get("key") or "").strip()
    if not key.startswith("sk-ant-") or not key.isascii() or not key.isprintable() or " " in key:
        raise ValueError("This is not a Claude key. A Claude key starts with sk-ant- and comes from platform.claude.com")
    return key


def save_claude_key(body):
    key = claude_key(body)
    set_key(ENV, "ANTHROPIC_API_KEY", key)
    os.environ["ANTHROPIC_API_KEY"] = key


def remove_claude_key(body):
    if ENV.exists():
        unset_key(ENV, "ANTHROPIC_API_KEY")
    os.environ.pop("ANTHROPIC_API_KEY", None)


def saved_key(provider):
    return next((c["key"] for c in reversed(load_custom()) if c.get("provider") == provider), "")


def clean(body, required):
    """Check the form values. Returns provider, name, url, key and model as trimmed text."""
    custom = {field: str(body.get(field) or "").strip() for field in ("provider", "name", "url", "key", "model")}
    for field in required:
        if not custom[field]:
            raise ValueError(f"Enter the {'model name' if field == 'model' else 'name to show'}")
    if custom["provider"] == "other":
        if not custom["url"]:
            raise ValueError("Enter the URL")
        custom["provider"] = ""
    if custom["provider"]:
        if custom["provider"] not in PROVIDERS:
            raise ValueError("Unknown provider")
        label = PROVIDERS[custom["provider"]][0]
        custom["url"] = ""
        custom["key"] = custom["key"] or saved_key(custom["provider"])
        if not custom["key"]:
            raise ValueError(f"Enter your {label} API key")
        if not custom["key"].isascii() or not custom["key"].isprintable():
            raise ValueError("The key contains characters a key cannot have. Copy it again")
    elif custom["url"]:
        parts = urlsplit(custom["url"])
        if parts.scheme not in ("http", "https") or not parts.hostname:
            raise ValueError("The URL must start with http:// or https://")
        custom["url"] = custom["url"].rstrip("/")
    elif custom["key"]:
        raise ValueError("Enter the URL that this key belongs to")
    elif not (os.getenv("LITELLM_PROXY_API_BASE") and os.getenv("LITELLM_PROXY_API_KEY")):
        raise ValueError("Enter a URL. There is no LiteLLM URL and key in .env to use instead")
    return custom


def add(body):
    custom = clean(body, ("name", "model"))
    if custom["name"].casefold() in (name.casefold() for name in all_models()):
        raise ValueError(f"There is already a model called {custom['name']}")
    write_safely(CUSTOM, json.dumps([*load_custom(), custom], ensure_ascii=False, indent=1))


def remove(body):
    write_safely(CUSTOM, json.dumps([c for c in load_custom() if c["name"] != body["name"]], ensure_ascii=False, indent=1))


def get_json(url, key):
    # Some providers block Python's default User-Agent.
    headers = {"Authorization": f"Bearer {key or 'no-key'}", "User-Agent": "llm-extraction-benchmark"}
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=20) as response:
        return json.load(response)


def available(url=None, key=None, provider=""):
    """Names of the models that a provider, LiteLLM proxy or other OpenAI-style server offers."""
    if provider:
        url = PROVIDERS[provider][1]
        if provider == "openrouter":
            get_json(url + "/key", key)  # Its model list is public, so this is what checks the key.
    elif not url:
        url, key = os.environ["LITELLM_PROXY_API_BASE"], os.environ["LITELLM_PROXY_API_KEY"]
    reply = get_json(url.rstrip("/") + "/models", key)
    models = reply if isinstance(reply, list) else reply["data"]
    return sorted(m["id"].removeprefix("models/") for m in models)
