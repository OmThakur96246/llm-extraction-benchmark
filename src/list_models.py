"""Print the model names your LiteLLM proxy key can use."""
import os

from models import available

if not (os.getenv("LITELLM_PROXY_API_BASE") and os.getenv("LITELLM_PROXY_API_KEY")):
    raise SystemExit("Set LITELLM_PROXY_API_BASE and LITELLM_PROXY_API_KEY in .env")
print("\n".join(available()))
