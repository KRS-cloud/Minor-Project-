"""Optional connection to a Large Language Model (Google Gemini or Claude).

IMPORTANT difference (for the project report):
- The ML models in EduPredict are trained by us on a dataset and evaluated with metrics.
- An LLM is a large pre-trained model that we only *call* through an API. We do not
  train it. We control it with instructions and by giving it the student's own passages,
  and we label every LLM result so the student knows where it came from.

The API key is read from .env (GEMINI_API_KEY or ANTHROPIC_API_KEY). It is never sent
to the browser. If no key is set, is_enabled() is False and every feature uses its
non-LLM (extractive) method instead. With a key, the document text needed for a
request is sent to that company.
"""

import json
import logging
import re

from flask import current_app

log = logging.getLogger(__name__)


TOO_LONG = "The answer was too long and was cut off. Please try again."


class LLMError(RuntimeError):
    """Message is safe to show to the student."""


def is_enabled() -> bool:
    return bool(current_app.config.get("LLM_ENABLED"))


def provider_name() -> str:
    """The company and model name shown to the student."""
    return "Google Gemini" if _uses_gemini() else "Claude"


def _uses_gemini() -> bool:
    return current_app.config.get("LLM_PROVIDER") == "gemini"


def generate(system: str, prompt: str, max_tokens: int = 4000, as_json: bool = False) -> str:
    """Send one request and return the text of the reply.

    max_tokens includes the model's hidden thinking, so leave room for it.
    as_json=True asks for a reply that is only JSON."""
    if not is_enabled():
        raise LLMError("No AI model is configured.")
    if _uses_gemini():
        text = _generate_gemini(system, prompt, max_tokens, as_json)
    else:
        text = _generate_claude(system, prompt, max_tokens)
    if not text:
        raise LLMError("The AI model returned an empty answer.")
    return text


# ---------------- Google Gemini ----------------
def _generate_gemini(system, prompt, max_tokens, as_json):
    from google import genai
    from google.genai import errors, types

    client = genai.Client(
        api_key=current_app.config["GEMINI_API_KEY"],
        http_options=types.HttpOptions(
            timeout=90_000,  # milliseconds
            # Only short server problems are retried. A used-up free limit (429) is not:
            # trying again would waste more of it.
            retry_options=types.HttpRetryOptions(attempts=2, http_status_codes=[500, 502, 503]),
        ),
    )
    config = types.GenerateContentConfig(
        system_instruction=system,
        max_output_tokens=max_tokens,
        response_mime_type="application/json" if as_json else None,
    )
    try:
        response = client.models.generate_content(
            model=current_app.config["GEMINI_MODEL"], contents=prompt, config=config
        )
    except errors.APIError as exc:
        log.warning("Gemini API error %s %s: %s", exc.code, exc.status, exc.message)
        raise LLMError(_gemini_error_message(exc)) from exc
    except Exception as exc:  # no internet, timeout, ...
        log.warning("Gemini request failed: %s", type(exc).__name__)
        raise LLMError("Could not reach the AI model. Check the internet connection.") from exc

    # No candidate at all means that Google blocked the request.
    reason = response.candidates[0].finish_reason if response.candidates else None
    if reason == types.FinishReason.MAX_TOKENS:
        raise LLMError(TOO_LONG)
    if reason != types.FinishReason.STOP:
        log.warning("Gemini stopped early: %s", reason)
        raise LLMError("The AI model declined this request.")
    return (response.text or "").strip()


def _gemini_error_message(exc) -> str:
    if exc.code in (401, 403) or "API key" in (exc.message or ""):
        return "The AI model key is invalid. Check GEMINI_API_KEY."
    if exc.code == 404:
        return "The AI model name was not found. Check GEMINI_MODEL."
    if exc.code == 429:
        return "The Gemini usage limit is reached. Please try again later."
    return "The AI model returned an error. Please try again later."


# ---------------- Claude ----------------
def _claude_client():
    import anthropic

    return anthropic.Anthropic(timeout=120.0, max_retries=2)


def _generate_claude(system, prompt, max_tokens):
    import anthropic

    try:
        response = _claude_client().beta.messages.create(
            model=current_app.config["LLM_MODEL"],
            max_tokens=max_tokens,
            system=system,
            messages=[{"role": "user", "content": prompt}],
            output_config={"effort": current_app.config["LLM_EFFORT"]},
            # If the main model declines for a safety reason, the API retries on a
            # suitable fallback model in the same call.
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
    except anthropic.AuthenticationError as exc:
        raise LLMError("The AI model key is invalid. Check ANTHROPIC_API_KEY.") from exc
    except anthropic.RateLimitError as exc:
        raise LLMError("The AI model is busy right now. Please try again in a minute.") from exc
    except anthropic.APIConnectionError as exc:
        raise LLMError("Could not reach the AI model. Check the internet connection.") from exc
    except anthropic.APIStatusError as exc:
        log.warning("LLM API error %s: %s", exc.status_code, exc.message)
        raise LLMError("The AI model returned an error. Please try again later.") from exc

    if response.stop_reason == "refusal":
        raise LLMError("The AI model declined this request.")
    if response.stop_reason == "max_tokens":
        raise LLMError(TOO_LONG)
    return "".join(block.text for block in response.content if block.type == "text").strip()


def parse_json(text: str):
    """Read JSON that the model returned (it sometimes wraps it in ```json fences)."""
    text = (text or "").strip()
    fence = re.search(r"```(?:json)?\s*(.*?)```", text, re.S)
    if fence:
        text = fence.group(1).strip()
    starts = [i for i in (text.find("{"), text.find("[")) if i != -1]
    return json.loads(text[min(starts) :] if starts else text)
