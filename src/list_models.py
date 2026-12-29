"""Print the model names your LiteLLM proxy key can use."""
import json
import os
import urllib.request
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).parent.parent / ".env")
base, key = os.getenv("LITELLM_PROXY_API_BASE"), os.getenv("LITELLM_PROXY_API_KEY")
if not base or not key:
    raise SystemExit("Set LITELLM_PROXY_API_BASE and LITELLM_PROXY_API_KEY in .env")
request = urllib.request.Request(base.rstrip("/") + "/models", headers={"Authorization": f"Bearer {key}"})
with urllib.request.urlopen(request, timeout=30) as response:
    for model in sorted(m["id"] for m in json.load(response)["data"]):
        print(model)
