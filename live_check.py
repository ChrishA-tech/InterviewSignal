"""Opt-in public import smoke test. Only aggregate diagnostics go to stdout."""

import json
import sys

import httpx

with httpx.Client(
    base_url="http://127.0.0.1:8010", trust_env=False, timeout=135
) as client:
    source = client.get("/api/public/200").raise_for_status().json()
    payload = {
        "text": source["text"],
        "subject": "Yonatan Cohen",
        "mode": "ai" if "--ai" in sys.argv else "rules",
    }
    draft = client.post("/api/analyse", json=payload).raise_for_status().json()
    turns = {t["line"]: t for t in draft["turns"]}
    for item in draft["items"]:
        turn = turns[item["line"]]
        assert turn["speaker"] == payload["subject"]
        assert turn["text"][item["start"] :].startswith(item["quote"])
    print(
        json.dumps(
            {
                "source": source["url"],
                "fetched": source["fetched"],
                "turns": len(turns),
                "findings": len(draft["items"]),
                "flags": sum(bool(i["reason"]) for i in draft["items"]),
                "engine": draft["engine"],
            },
            indent=2,
        )
    )
