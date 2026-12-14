import hashlib
import hmac
import json
import re
import secrets
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from engine import TOPICS, agent, analyse

ROOT = Path(__file__).parent
app = FastAPI(title="InterviewSignal", version="1.0")
KEY = secrets.token_bytes(32)


class LimitedRoute(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def limited(request: Request):
            if request.method == "POST":
                if (
                    request.headers.get("content-type", "").partition(";")[0].strip()
                    != "application/json"
                ):
                    raise HTTPException(415, "Send JSON only.")
                body = bytearray()
                async for block in request.stream():
                    if len(body) + len(block) > 250000:
                        raise HTTPException(413, "Request exceeds 250 KB.")
                    body.extend(block)
                request._body = bytes(body)
            return await handler(request)

        return limited


app.router.route_class = LimitedRoute


@app.middleware("http")
async def boundary(request: Request, call_next):
    try:
        response = await call_next(request)
    except Exception:  # noqa: BLE001 - final boundary, never echo transcript data
        response = JSONResponse(
            {"detail": "Processing failed. Retry or shorten the input."}, 500
        )
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"
    )
    return response


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return JSONResponse(
        {
            "detail": "Invalid fields. Use 1–50,000 characters and a valid speaker or review."
        },
        422,
    )


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(min_length=1, max_length=50000)
    subject: str = Field(min_length=1, max_length=48)
    mode: Literal["rules", "ai"] = "rules"


class Review(Input):
    token: str = Field(max_length=100)
    decisions: dict[str, Literal["keep", "omit"]]
    reviewer: str = Field(min_length=1, max_length=80)
    note: str = Field(max_length=1000, default="")
    acknowledged: Literal[True]


def sign(spec, stamp):
    msg = json.dumps([spec.text, spec.subject, spec.mode, stamp]).encode()
    return str(stamp) + "." + hmac.digest(KEY, msg, "sha256").hex()


def evaluate(spec):
    try:
        return analyse(spec.text, spec.subject)
    except ValueError as e:
        raise HTTPException(422, str(e))


@app.post("/api/analyse")
def draft(spec: Input):
    result = evaluate(spec)
    if spec.mode == "ai":
        try:
            agent(result)
        except httpx.TimeoutException:
            raise HTTPException(
                504, "Local AI timed out. Retry with a shorter excerpt or use rules."
            )
        except (httpx.HTTPError, ValueError, KeyError, TypeError, IndexError):
            raise HTTPException(
                503,
                "Local AI unavailable or invalid response. Check Ollama, use ≤12 short findings or switch to rules.",
            )
    return {**result, "token": sign(spec, int(time.time()))}


@app.post("/api/approve")
def approve(spec: Review):
    stamp = spec.token.partition(".")[0]
    if (
        not re.fullmatch("[0-9]{10}", stamp)
        or not hmac.compare_digest(spec.token.encode(), sign(spec, int(stamp)).encode())
        or time.time() - int(stamp) > 3600
    ):
        raise HTTPException(
            409, "Draft changed or expired. Analyse the transcript again."
        )
    items = evaluate(spec)["items"]
    if (
        not items
        or not spec.reviewer.strip()
        or set(spec.decisions) != {i["id"] for i in items}
    ):
        raise HTTPException(422, "Review each finding and enter your name.")
    kept = [i for i in items if spec.decisions[i["id"]] == "keep"]
    if any(i["reason"] for i in kept):
        raise HTTPException(
            422, "Exclude flagged statements or supply clearer evidence in a new draft."
        )
    return {
        "status": "Approved notes",
        "reviewer": spec.reviewer.strip(),
        "subject": spec.subject,
        "time": datetime.now(UTC),
        "note": spec.note,
        "mode": spec.mode,
        "source_sha256": hashlib.sha256(spec.text.encode()).hexdigest(),
        "coverage": {t: sum(t in i["tags"] for i in kept) for t in TOPICS},
        "evidence": kept,
        "excluded": [
            {"id": i["id"], "reason": i["reason"] or "Reviewer excluded"}
            for i in items
            if i not in kept
        ],
    }


@app.get("/api/public/{episode}")
def fetch(episode: int):
    if not 1 <= episode <= 999:
        raise HTTPException(422, "Choose a Practical AI episode between 1 and 999.")
    url = f"https://raw.githubusercontent.com/thechangelog/transcripts/master/practicalai/practical-ai-{episode}.md"
    for attempt in range(2):
        try:
            response = httpx.get(url, timeout=8)
            if response.status_code == 404:
                raise HTTPException(404, "Episode unavailable. Try 200.")
            response.raise_for_status()
            pairs = re.findall(
                r"^\*\*([^:\n*]{1,48}):\*\* +(.+)$", response.text, re.MULTILINE
            )
            lines = [
                f"{name}: {body}" for name, body in pairs[:10] if len(body) <= 6000
            ]
            if not lines or sum(map(len, lines)) > 49000:
                raise HTTPException(
                    502, "Transcript format changed. Paste a labelled excerpt."
                )
            return {
                "text": "\n".join(lines),
                "url": url,
                "attribution": "The Changelog · Practical AI · excerpt · CC BY-SA 4.0",
                "fetched": datetime.now(UTC),
            }
        except httpx.HTTPError:
            if not attempt:
                time.sleep(0.4)
    raise HTTPException(502, "Public source unavailable. Retry or paste a transcript.")


@app.get("/api/evaluation")
def report():
    path = ROOT / "reports/metrics.json"
    if not path.exists():
        raise HTTPException(503, "Run python evaluate.py first.")
    metrics = json.loads(path.read_text())
    ai = ROOT / "reports/ai.json"
    if ai.exists():
        data = json.loads(ai.read_text())
        metrics["model"] = [data["ai_topic_hits"], data["ai_topic_total"]]
    return metrics


app.mount(
    "/", StaticFiles(directory=ROOT / "dist", html=True, check_dir=False), name="ui"
)
