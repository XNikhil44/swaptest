"""Connect SwapTest to your app. Each builder returns ask(question, context) -> str."""

import importlib
import json
import os
import subprocess
import sys
import urllib.request

from .core import SuiteError


def _post_json(url, payload, headers=None, timeout=60):
    request = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", **(headers or {})},
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.load(response)


def python_target(config, base_dir):
    module_name, _, function_name = config["function"].partition(":")
    sys.path.insert(0, base_dir)
    function = getattr(importlib.import_module(module_name), function_name)
    return function


def command_target(config, base_dir):
    def ask(question, context):
        done = subprocess.run(
            config["command"],
            input=json.dumps({"question": question, "context": context}),
            capture_output=True,
            text=True,
            shell=True,
            cwd=base_dir,
            timeout=config.get("timeout", 60),
        )
        if done.returncode != 0:
            raise RuntimeError(done.stderr.strip() or f"exit code {done.returncode}")
        return done.stdout.strip()

    return ask


def http_target(config, base_dir):
    def ask(question, context):
        body = _post_json(
            config["url"],
            {"question": question, "context": context},
            timeout=config.get("timeout", 60),
        )
        return body[config.get("answer_field", "answer")]

    return ask


def openai_target(config, base_dir):
    """Any OpenAI-compatible chat completions API, including local servers."""
    key_name = config.get("api_key_env", "OPENAI_API_KEY")
    url = config.get("base_url", "https://api.openai.com/v1").rstrip("/") + "/chat/completions"
    system = config.get("system", "Answer using only the given context.")

    def ask(question, context):
        key = os.environ.get(key_name, "").strip()
        # An invalid header value is echoed in the error message, key included.
        if not all("!" <= char <= "~" for char in key):
            raise ValueError(f"{key_name} contains spaces or unusual characters")
        headers = {"Authorization": f"Bearer {key}"} if key else {}
        body = _post_json(
            url,
            {
                "model": config["model"],
                "temperature": 0,
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": f"Context:\n{context}\n\nQuestion: {question}"},
                ],
            },
            headers,
            config.get("timeout", 60),
        )
        return body["choices"][0]["message"]["content"]

    return ask


TARGETS = {
    "python": (python_target, "function"),
    "command": (command_target, "command"),
    "http": (http_target, "url"),
    "openai": (openai_target, "model"),
}


def build_target(config, base_dir="."):
    kind = config.get("type")
    if kind not in TARGETS:
        raise SuiteError(f"target.type must be one of: {', '.join(TARGETS)}")
    builder, required = TARGETS[kind]
    if required not in config:
        raise SuiteError(f"target type '{kind}' needs '{required}'")
    return builder(config, base_dir)
