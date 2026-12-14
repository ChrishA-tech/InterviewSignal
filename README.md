# InterviewSignal

Review interview notes against the speaker's own words. Paste a labelled transcript, choose one speaker, and open any quote at its original line. A reviewer must include or exclude every excerpt before exporting the notes.

[50-case evaluation](reports/analysis.md) · [Live import check](reports/live.json) · [React interface](ui/main.jsx) · [FastAPI](app.py)

[Phone layout](reports/mobile.png) · [Evaluation dashboard](reports/evaluation.png)

![Synthetic transcript with linked evidence and review decisions](reports/workspace.png)

## Run locally

Tested with Python 3.12, Node 24 and Chromium. No API key required. Run from the project root.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
npm ci
npm run build
python -m uvicorn app:app --host 127.0.0.1 --port 8010 --no-access-log
```

Open http://127.0.0.1:8010. Start with the synthetic example. Select any topic count to filter the scorecard, then choose All to reset it. On phones, switch between Transcript and Scorecard using the two tabs. Select **Line 2** to highlight the corresponding words. Use **New interview** to paste a transcript like this one.

```text
Host: What did you change?
Guest: I traced the delays to overlapping jobs. I built a queue for the worker.
Host: What changed?
Guest: We saved hours every week.
```

Select Guest. The team claim needs follow-up about ownership. Exclude flags, review the remaining quotes, then confirm the review with a name. Export downloads JSON with retained evidence, source hash, decisions on excluded lines, notes and UTC time. Editing or appending turns and analysing again clears the old decisions. Refreshing clears the session.

**Live source.** Choose New interview → Import live excerpt → select a speaker. This fetches up to ten labelled turns on demand from a public Practical AI episode. It is a live HTTP request to a published transcript archive. There is no microphone capture. Episode 200 was tested on 14 December 2026. The [original transcript](https://github.com/thechangelog/transcripts/blob/master/practicalai/practical-ai-200.md) is by The Changelog under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The importer selects excerpts and reformats speaker labels. Retain attribution and the same licence when redistributing adaptations.

## How the scorecard works

1. FastAPI parses one turn per line and isolates the selected speaker. The rule engine selects English sentences about delivery, problem solving, collaboration and impact. Quote IDs encode the one-based source line and zero-based Unicode offset in the trimmed utterance.
2. Guardrails flag missing individual ownership, speculative statements, weak context and unquantified outcomes. Counts show reviewable excerpts by topic. An excerpt can cover multiple topics. The source confirms the words spoken. It cannot establish an achievement as true.
3. Optional local Qwen classifies the extracted quotes using a constrained JSON schema. The only allowed output is a topic per quote. The model cannot write evidence, change flags, approve notes or rank people. Rules remain the default after the [model evaluation](reports/analysis.md).
4. The approval endpoint checks a one-hour HMAC token bound to the transcript, mode and speaker, reconstructs findings on the server, and rejects missing decisions or retained flags. Review notes are free text entered by the reviewer. No persistent database.

To enable the experimental mode, start local Ollama, run `ollama pull qwen2.5:1.5b`, then choose **Rules + local Qwen**. The server uses loopback port 11434. Set OLLAMA_PORT before starting FastAPI for a custom port. Short excerpts only, up to 12 findings and 3,000 quoted characters.

## Reproduce and test

Run these in a second terminal with the virtual environment active. The browser and live checks require the running app. The AI evaluation needs Ollama. The default evaluation requires neither network nor Ollama.

```sh
python -m pip install "pytest>=8,<10"
python -m pytest -q
python evaluate.py
python evaluate.py --ai
python live_check.py --ai
npm test
```

Set CHROMIUM to the browser executable if it differs from /usr/bin/chromium. The browser test runs a synthetic scenario in headless Chromium and writes /tmp/is-ui.png. The API tests cover stale and altered drafts, incomplete reviews, model errors, bad payloads, Unicode offsets, source outages and frozen results.

## Operating limits

Single-user local prototype. Keep it on loopback with one worker. The process key rotates on restart. Reviewer identity is self-declared, and an API caller can simulate a review. There is no identity verification, immutable audit store or multi-user access control. Do not use this to automate employment decisions. Obtain permission and remove personal or sensitive information before pasting. Protect exported files separately. The app does not persist transcripts or send pasted text to the public source. Local AI mode sends shortlisted quotes to the configured local Ollama process.

| Symptom | Recovery |
|---|---|
| 413, 415 or 422 | Use JSON, one labelled turn per line, up to 50,000 characters, 300 turns, 6,000 characters per turn and 100 findings. Request body limit is 250 KB. |
| 409 | Reanalyse after a change, restart or expired review. |
| 404 or 502 on import | Try episode 200 or paste a permitted excerpt. Transient source failures get one retry. |
| 503 or 504 during analysis | Check the Ollama model and port, shorten input or switch explicitly to rules. |
| No findings | Verify the speaker and review the full transcript. The tool can miss evidence. |
| Missing interface | Run npm ci and npm run build before starting the server. |

## Continuous integration and delivery

[GitHub Actions runs](https://github.com/ChrishA-tech/InterviewSignal/actions/workflows/ci.yml) test pull requests targeting main, pushes to main and manual runs. The workflow builds React, runs the Python tests, reproduces the 50-case rules report and tests the packaged application in Chrome. Model inference and live network imports are excluded so these checks need no API keys or Ollama.

After a successful push or manual run on main, download the InterviewSignal artifact from the run page within seven days. Extract it and follow START.txt. The package runs locally with Python. It contains the prebuilt UI and both evaluation summaries. The workflow does not publish an internet-facing interview service.

To reproduce locally, install the dependencies and pytest as described above, then run `bash scripts/verify.sh`. It uses port 18010 and prints the verified bundle path.
