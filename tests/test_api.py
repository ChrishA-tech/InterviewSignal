import json
from pathlib import Path
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

from app import app
from engine import analyse
from evaluate import cases

c = TestClient(app)
sample = {
    "text": "Host: I saved 300 hours.\nGuest: I built a new platform. We improved performance.",
    "subject": "Guest",
}


def review():
    draft = c.post("/api/analyse", json=sample).json()
    return {
        **sample,
        "token": draft["token"],
        "reviewer": "AB",
        "acknowledged": True,
        "decisions": {
            x["id"]: "omit" if x["reason"] else "keep" for x in draft["items"]
        },
    }


def test_review():
    data = review()
    r = c.post("/api/approve", json=data)
    assert r.status_code == 200 and r.headers["cache-control"] == "no-store"
    assert [i["quote"] for i in r.json()["evidence"]] == ["I built a new platform."]
    assert "We improved" not in r.text


def test_reject():
    data = review()
    for change, code in [
        ({"text": "Guest: I did something else."}, 409),
        ({"token": "x"}, 409),
        ({"reviewer": " "}, 422),
        ({"acknowledged": False}, 422),
        ({"decisions": {}}, 422),
        ({"decisions": dict.fromkeys(data["decisions"], "keep")}, 422),
    ]:
        assert c.post("/api/approve", json={**data, **change}).status_code == code


def test_expiry():
    with patch("app.time.time", return_value=1600000000):
        data = review()
    assert c.post("/api/approve", json=data).status_code == 409


def test_input():
    for payload in [
        {"subject": "Nobody"},
        {"text": "Guest:"},
        {"text": "no labels"},
        {"text": "Guest: " + "x" * 6500},
        {"text": "Guest: I built a new app.\n" * 101},
    ]:
        assert c.post("/api/analyse", json={**sample, **payload}).status_code == 422
    assert c.post("/api/analyse", json={"text": "x" * 251000}).status_code == 413
    assert c.post("/api/analyse", content="not json").status_code == 415
    assert (
        c.post(
            "/api/analyse", content="{", headers={"content-type": "application/json"}
        ).status_code
        == 422
    )


def test_ai_failures():
    for exc, status in [
        (ValueError(), 503),
        (httpx.ReadTimeout("timeout"), 504),
        (KeyError(), 503),
    ]:
        with patch("app.agent", side_effect=exc):
            assert (
                c.post("/api/analyse", json={**sample, "mode": "ai"}).status_code
                == status
            )


def test_public_source():
    with patch("app.httpx.get", side_effect=httpx.ConnectError("offline")) as get:
        assert c.get("/api/public/200").status_code == 502
        assert get.call_count == 2
    assert c.get("/api/public/0").status_code == 422


def test_offsets():
    t = "Host: Hello.\n\nGuest: 👋 OK. I improved F1 by 3.5 points. I built an app for sales."
    d = analyse(t, "Guest")
    assert len(d["items"]) == 2
    for x in d["items"]:
        assert x["line"] == 3 and d["turns"][1]["text"][x["start"] :].startswith(
            x["quote"]
        )


def test_frozen():
    baseline = json.loads(Path("reports/metrics.json").read_text())
    assert len(list(cases())) == baseline["total"] == 50
    for (gold, quote, payload), saved in zip(
        cases(), baseline["analysis"], strict=True
    ):
        found = analyse(**payload)["items"]
        assert len(found) <= 1
        if found:
            assert found[0]["quote"] == quote and found[0]["line"] == 4
        pred = (
            "Missed"
            if not found
            else "Flag"
            if found[0]["reason"]
            else found[0]["tags"][0]
        )
        assert (gold, pred) == (saved["gold"], saved["predicted"])


def test_constrained_agent():
    from engine import agent

    candidate = analyse(**sample)
    with patch("engine.httpx.Client") as client:
        response = client.return_value.__enter__.return_value.post.return_value
        response.json.return_value = {"response": '{"labels":["Delivery","Impact"]}'}
        agent(candidate)
        assert candidate["items"][1]["suggestion"] == "Impact"
        assert candidate["items"][1]["reason"]
        assert candidate["items"][0]["quote"] == "I built a new platform."


def test_zero_results():
    data = {"text": "Guest: Hello there.", "subject": "Guest"}
    draft = c.post("/api/analyse", json=data).json()
    assert not draft["items"]
    assert (
        c.post(
            "/api/approve",
            json={
                **data,
                "decisions": {},
                "token": draft["token"],
                "acknowledged": True,
                "reviewer": "Test",
            },
        ).status_code
        == 422
    )


def test_public_cleaning():
    with patch("app.httpx.get") as fetch:
        fetch.return_value.text = (
            "**Host:** Question?\n\n**Guest:** I built this system for payroll."
        )
        assert (
            c.get("/api/public/200")
            .json()["text"]
            .startswith("Host: Question?\nGuest:")
        )
        fetch.return_value.text = "no labels"
        assert c.get("/api/public/200").status_code == 502
