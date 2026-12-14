# Evidence review evaluation · 14 December 2026

**Decision.** Keep rules as the primary extractor and require source review. The small local model frequently assigned the wrong topic. It remains an experimental second opinion.

## Method

[50 labelled target sentences](../cases.txt) form 50 synthetic five-turn English transcripts via [evaluate.py](../evaluate.py). Ten targets cover each of four topics and ten require follow-up. Each transcript includes a distractor from another speaker, including command-like text, and neutral turns. The same five scaffolds repeat. These developer-written fixtures are useful for regression testing and have no independent annotators or held-out real interviews.

Both runs used FastAPI's test client. The evaluator checks exact quotes, speaker lines and offsets, submits simulated decisions for nonempty drafts and checks retained counts. A flag takes priority over a topic, otherwise the first matched topic is used. A missed target counts as incorrect. The simulated approval validates plumbing only.

| Measure | Result |
|---|---:|
| Exact primary label including flags | 42/50 (84%) |
| Target quotes retrieved | 45/50 (90%) |
| Retrieved quotes matching the selected speaker and source offset | 45/45 |
| Additional excerpts | 0 |
| Flag precision | 7/8 (87.5%) |
| Flag recall | 7/10 (70%) |
| Approval requests with expected retained counts | 45/45 |

[Rules trace](metrics.json) · [Qwen trace](ai.json)

## All eight discrepancies

| Cases | Finding | Consequence and next test |
|---|---|---|
| 8, 9, 18, 28 | Rewrote, set up, reproduced and ran a workshop fell outside the action vocabulary. | Four missed examples. Test paraphrase coverage on unseen interviews before expanding the vocabulary. |
| 38 | A 40-second reduction lacked a recognised impact verb. | A concrete result was flagged. Test directional phrases and units together. |
| 43 | A hypothetical migration lacked a recognised trigger. | No follow-up was raised. Check modality before discarding a sentence. |
| 47 | Three teams described scope, not the size of a cost reduction. | A weak claim was eligible for inclusion. Ask for the baseline and actual change. |
| 48 | The qualification “in theory only” was missed. | A hypothetical design appeared concrete. Ask what was implemented. |

## Local model

The optional AI path processed the same 50 transcripts. Five had no shortlisted text so 45 invoked Ollama. Of 40 concrete target statements, 36 were retrieved. Qwen agreed with the gold topic on **11/36 (30.6%)**, with 6/8 delivery, 3/9 problem solving, 1/9 collaboration and 1/10 impact. It labelled eight of nine retrieved collaboration examples as delivery. This measures conditional classification, not independent extraction. The rule labels and review boundary remain identical in both modes.

Ollama 0.5.7, CPU, Qwen2.5 1.5B Q4_K_M, seed 0, temperature 0, context 4096. Model layer SHA-256 `183715c435899236895da3869489cc30ac241476b4971a20285b1a462818a5b4`. The initial unconstrained JSON smoke test returned an invalid shape. A constrained schema and length and category checks now reject malformed responses.

## Live integration

[Episode 200 smoke test](live.json) fetched ten speaker turns and processed the guest's text with local Qwen and rules. All four extracts were flagged. A conversational podcast is outside the synthetic engineering rubric. This verifies transport and quote linking only. It supplies no accuracy estimate for real candidates.
