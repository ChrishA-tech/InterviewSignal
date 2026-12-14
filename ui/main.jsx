import React, { useState as state, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  AudioLines,
  Layers,
  ScanSearch,
  Users,
  TrendingUp,
  LockKeyhole,
  Plus,
  FileText,
  ClipboardCheck,
  Check,
  X,
  ArrowUpRight,
  ChartNoAxesColumn,
  PencilLine,
  TriangleAlert,
  Download,
  ArrowRight,
  ShieldCheck,
  Globe,
  Search,
  CircleCheck,
} from "lucide-react";
import "./main.css";
const demo = {
  subject: "Jamie Chen",
  mode: "rules",
  text: `Morgan: Tell me about a recent engineering project.
Jamie Chen: I built a payment reconciliation service that matched invoices across three systems.
Morgan: What was the hardest part?
Jamie Chen: I traced duplicate payments to a retry loop in the bank integration. I tested the fix against a month of historical records.
Morgan: How did you work with other teams?
Jamie Chen: I partnered with finance to define the exceptions that needed manual review.
Morgan: What changed after launch?
Jamie Chen: I reduced weekly reconciliation time from 12 hours to 4 hours. We improved customer satisfaction.`,
};
const topics = ["Delivery", "Problem solving", "Collaboration", "Impact"];
async function api(path, body) {
  let r;
  try {
    r = await fetch("/api/" + path, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(130000),
    });
  } catch (e) {
    throw Error(
      "Connection interrupted or timed out. Check the server and retry.",
    );
  }
  let data = await r.json().catch(() => null);
  if (!r.ok || !data)
    throw Error(data?.detail || "Unexpected response. Retry the request.");
  return data;
}
function Modal({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="row">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
const icons = [Layers, ScanSearch, Users, TrendingUp];
function Signal() {
  return (
    <svg
      className="signal"
      aria-hidden="true"
      viewBox="0 0 560 170"
      preserveAspectRatio="none"
    >
      {Array.from({ length: 32 }, (_, i) => (
        <path
          key={i}
          d={`M 0 ${96 + i * 1.6} C 108 ${138 - i * 4} 135 ${-75 + i * 7} 232 ${89 + i * 1.6} S 378 ${-70 + i * 5} 450 ${62 + i * 2} S 516 ${175 - i * 3} 560 ${121 - i * 2}`}
          fill="none"
          stroke="currentColor"
          strokeWidth=".95"
        />
      ))}
    </svg>
  );
}
function Metric({ title, hits, total }) {
  const pct = total ? Math.round((100 * hits) / total) : 0;
  return (
    <div className="metric">
      <div className="row">
        {title}
        <b>
          {hits}/{total} · {pct}%
        </b>
      </div>
      <progress value={hits} max={total || 1} />
    </div>
  );
}
function App() {
  const [pane, setPane] = state("score");
  const [spec, setSpec] = state(demo),
    [input, setInput] = state(demo),
    [draft, setDraft] = state(),
    [busy, setBusy] = state(false),
    [err, error] = state(""),
    [modal, show] = state(""),
    [dec, decide] = state({}),
    [focus, focusOn] = state(""),
    [filter, setFilter] = state("All"),
    [approved, approve] = state(),
    [stats, statsSet] = state(),
    [source, setSource] = state(),
    [pending, pendingSet] = state(),
    [episode, ep] = state(200),
    [query, search] = state("");
  const items = draft?.items || [],
    n = items.length,
    reviewed = Object.keys(dec).length,
    flags = items.filter((x) => x.reason).length;
  const speakers = [
    ...new Set(
      input.text
        .split("\n")
        .map((l) => l.match(/^\s*([^:]{1,48}):/)?.[1].trim())
        .filter(Boolean),
    ),
  ];
  function open(name) {
    error("");
    show(name);
  }
  async function action(fn) {
    setBusy(true);
    error("");
    try {
      await fn();
    } catch (e) {
      error(e.message);
    } finally {
      setBusy(false);
    }
  }
  function run(s, src) {
    action(async () => {
      const r = await api("analyse", s);
      setSpec(s);
      setSource(src);
      setDraft(r);
      setPane("score");
      decide({});
      approve(null);
      focusOn("");
      setFilter("All");
      search("");
      open("");
    });
  }
  useEffect(() => {
    run(demo);
  }, []);
  function edit(fresh) {
    setInput(fresh ? { ...demo, text: "", subject: "" } : spec);
    pendingSet(fresh ? null : source);
    open("edit");
  }
  function jump(x) {
    search("");
    setPane("source");
    focusOn(x.id);
    setTimeout(
      () =>
        document
          .getElementById("line" + x.line)
          ?.scrollIntoView({ behavior: "smooth", block: "center" }),
      30,
    );
  }
  function submit(e) {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    action(async () => {
      const result = await api("approve", {
        ...spec,
        token: draft.token,
        decisions: dec,
        reviewer: fields.reviewer,
        note: fields.note,
        acknowledged: true,
      });
      approve({ ...result, source });
      open("");
    });
  }
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(approved, null, 2)], {
        type: "application/json",
      }),
    );
    a.download = "interview-notes.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 500);
  }
  const warning = err && <p role="alert">{err}</p>;
  return (
    <>
      <header>
        <nav>
          <strong>
            <span className="logo">
              <AudioLines />
            </span>
            InterviewSignal
          </strong>
          <span className="local">
            <LockKeyhole />
            Local workspace
          </span>
          <button
            onClick={() =>
              action(async () => {
                statsSet(await api("evaluation"));
                open("eval");
              })
            }
            disabled={busy}
          >
            <ChartNoAxesColumn />
            Evaluation
          </button>
          <button
            className="primary"
            disabled={busy}
            onClick={() => edit(true)}
          >
            <Plus />
            New interview
          </button>
        </nav>
      </header>
      <main>
        <div className="row intro">
          <Signal />
          <div>
            <small>
              {source
                ? "PUBLIC INTERVIEW"
                : spec.text === demo.text
                  ? "SYNTHETIC EXAMPLE"
                  : "INTERVIEW NOTES"}{" "}
              &nbsp; / &nbsp; {draft?.engine || "LOADING"}
            </small>
            <h1>Evidence review</h1>
            <p>Check the source and choose which quotes to include.</p>
          </div>
          <div className="completion">
            <div className="row" aria-live="polite">
              <b>{approved ? "Approved" : "Review progress"}</b>
              <span>
                {reviewed} of {n}
              </span>
            </div>
            <progress
              value={reviewed}
              max={n || 1}
              aria-label="Review progress"
            />
            {approved ? (
              <button className="primary" onClick={download}>
                <Download />
                Export approved notes
              </button>
            ) : (
              <button
                className="primary"
                disabled={!n || reviewed < n || busy}
                onClick={() => open("approve")}
              >
                <ShieldCheck />
                Approve notes
              </button>
            )}
          </div>
        </div>
        {!modal && warning}
        {!draft && !busy && <button onClick={() => run(demo)}>Retry</button>}
        {busy && !modal && <p role="status">Loading workspace…</p>}
        {source && (
          <p>
            <a href={source.url} target="_blank" rel="noreferrer">
              {source.attribution}
            </a>{" "}
            ·{" "}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/">
              Licence
            </a>{" "}
            · edited excerpt, speaker labels reformatted
          </p>
        )}
        {approved && (
          <p className="saved">
            <CircleCheck /> Approved by {approved.reviewer} ·{" "}
            {approved.evidence.length} excerpts included
          </p>
        )}
        {draft && (
          <div className={"grid " + pane}>
            <div className="switch">
              {["source", "score"].map((key, i) => (
                <button
                  key={key}
                  aria-pressed={pane === key}
                  onClick={() => setPane(key)}
                >
                  {i ? "Scorecard" : "Transcript"}
                </button>
              ))}
            </div>
            <section>
              <div className="row panel">
                <h2>
                  <FileText />
                  Transcript
                </h2>
                <button onClick={() => edit(false)}>
                  <PencilLine />
                  Edit or append
                </button>
              </div>
              <div className="search">
                <Search />
                <input
                  aria-label="Search transcript"
                  placeholder="Search transcript"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <small>{draft.turns.length} turns</small>
              </div>
              <div className="scroll turns">
                {query &&
                  !draft.turns.some((t) =>
                    (t.speaker + " " + t.text)
                      .toLowerCase()
                      .includes(query.toLowerCase()),
                  ) && (
                    <p>
                      No matches.{" "}
                      <button onClick={() => search("")}>Clear search</button>
                    </p>
                  )}
                {draft.turns
                  .filter((t) =>
                    (t.speaker + " " + t.text)
                      .toLowerCase()
                      .includes(query.toLowerCase()),
                  )
                  .map((t) => {
                    const x = items.find(
                        (i) => i.id === focus && i.line === t.line,
                      ),
                      start = x
                        ? Array.from(t.text).slice(0, x.start).join("").length
                        : 0;
                    return (
                      <article
                        key={t.line}
                        id={"line" + t.line}
                        className={
                          (t.speaker === spec.subject ? "guest" : "") +
                          (x ? " selected" : "")
                        }
                      >
                        <span className="avatar">
                          {t.speaker
                            .split(" ")
                            .map((v) => v[0])
                            .join("")
                            .slice(0, 2)}
                        </span>
                        <div>
                          <b>{t.speaker}</b> <small>L{t.line}</small>
                          <p>
                            {x ? (
                              <>
                                {t.text.slice(0, start)}
                                <mark>{x.quote}</mark>
                                {t.text.slice(start + x.quote.length)}
                              </>
                            ) : (
                              t.text
                            )}
                          </p>
                        </div>
                      </article>
                    );
                  })}
              </div>
            </section>
            <section>
              <div className="row panel">
                <h2>
                  <ClipboardCheck />
                  Scorecard
                </h2>
                <span className="pill">
                  {approved ? "Approved" : spec.subject}
                </span>
              </div>
              <div className="counts">
                {topics.map((t, index) => {
                  const Icon = icons[index];
                  const count = items.filter(
                    (x) =>
                      !x.reason && x.tags.includes(t) && dec[x.id] !== "omit",
                  ).length;
                  return (
                    <button
                      key={t}
                      data-topic={index}
                      aria-pressed={filter === t}
                      onClick={() => setFilter(filter === t ? "All" : t)}
                    >
                      <span>
                        <Icon />
                        {count}
                      </span>
                      {t}
                    </button>
                  );
                })}
              </div>
              <div className="tabs">
                {[
                  ["All", n],
                  ["Flagged", flags],
                  ["Pending", n - reviewed],
                ].map(([f, c]) => (
                  <button
                    key={f}
                    aria-pressed={f === filter}
                    onClick={() => setFilter(f)}
                  >
                    {f} {c}
                  </button>
                ))}
              </div>
              {topics.includes(filter) && (
                <button className="reset" onClick={() => setFilter("All")}>
                  {filter} · Clear filter <X />
                </button>
              )}
              <div className="scroll cards" key={filter}>
                {n > 0 &&
                  topics.includes(filter) &&
                  !items.some((x) => !x.reason && x.tags.includes(filter)) && (
                    <p>No evidence in this topic.</p>
                  )}
                {!n ? (
                  <p>No findings. Check the speaker or add more context.</p>
                ) : (
                  items
                    .filter(
                      (x) =>
                        filter === "All" ||
                        (topics.includes(filter)
                          ? !x.reason && x.tags.includes(filter)
                          : filter === "Flagged"
                            ? x.reason
                            : !dec[x.id]),
                    )
                    .map((x) => (
                      <div
                        key={x.id}
                        data-topic={x.reason ? -1 : topics.indexOf(x.tags[0])}
                        className={
                          "card " +
                          (x.reason ? "flag " : "") +
                          (focus === x.id ? "active" : "")
                        }
                      >
                        <div className="row">
                          <b>
                            {x.reason ? <TriangleAlert /> : <i />}
                            {x.reason ? "Follow up" : x.tags.join(" · ")}
                          </b>
                          <button className="link" onClick={() => jump(x)}>
                            Line {x.line}
                            <ArrowUpRight />
                          </button>
                        </div>
                        <p>“{x.quote}”</p>
                        {x.reason && <p className="why">{x.reason}</p>}
                        {x.suggestion && (
                          <p>AI topic suggestion · {x.suggestion}</p>
                        )}
                        <div className="choices">
                          {["keep", "omit"].map((k) =>
                            k === "keep" && x.reason ? null : (
                              <button
                                key={k}
                                disabled={!!approved}
                                aria-pressed={dec[x.id] === k}
                                onClick={() => decide({ ...dec, [x.id]: k })}
                              >
                                {k === "keep" ? <Check /> : <X />}
                                {k === "keep" ? "Include" : "Exclude"}
                              </button>
                            ),
                          )}
                          {dec[x.id] && (
                            <small>
                              {dec[x.id] === "keep" ? "Included" : "Excluded"}
                            </small>
                          )}
                        </div>
                      </div>
                    ))
                )}
                {n > 0 &&
                  ((filter === "Pending" && reviewed === n) ||
                    (filter === "Flagged" && !flags)) && (
                    <p>Nothing left in this view.</p>
                  )}
              </div>
            </section>
          </div>
        )}
        <footer>
          Counts show evidence coverage only. Statements are self-reported.
          Check for omissions and remove sensitive details. No hiring
          recommendation.
        </footer>
      </main>
      {modal === "edit" && (
        <Modal title="Interview transcript" close={() => !busy && open("")}>
          <p>
            Use one speaker per line. Paste authorised, de-identified content
            only. Analysing again resets this review.
          </p>
          <div className="row">
            <label>
              Practical AI episode{" "}
              <input
                type="number"
                min="1"
                max="999"
                value={episode}
                onChange={(e) => ep(e.target.value)}
              />
            </label>
            <button
              disabled={busy || !episode}
              onClick={() =>
                action(async () => {
                  const { text, ...src } = await api("public/" + episode);
                  pendingSet(src);
                  setInput({ ...input, text, subject: "" });
                })
              }
            >
              <Globe />
              Import live excerpt
            </button>
          </div>
          {pending && <p>{pending.attribution}</p>}
          <textarea
            aria-label="Transcript"
            rows="9"
            maxLength={50000}
            placeholder={
              "Host: What did you build?\nGuest: I built a dashboard for the support team."
            }
            value={input.text}
            onChange={(e) => setInput({ ...input, text: e.target.value })}
          />
          <div className="row">
            <label>
              Review speaker
              <select
                value={input.subject}
                onChange={(e) =>
                  setInput({ ...input, subject: e.target.value })
                }
              >
                <option value="">Select speaker</option>
                {speakers.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Analysis
              <select
                value={input.mode}
                onChange={(e) => setInput({ ...input, mode: e.target.value })}
              >
                <option value="rules">Local rules</option>
                <option value="ai">Rules + local Qwen</option>
              </select>
            </label>
          </div>
          <p>
            Experimental Qwen suggestions had low accuracy (11/36). Requires
            local Ollama. Rules control flags. Neither checks whether a claim is
            true.
          </p>
          {warning}
          <button
            className="primary"
            disabled={busy || !speakers.includes(input.subject)}
            onClick={() => run(input, pending)}
          >
            {busy ? "Processing…" : "Analyse transcript"}
            <ArrowRight />
          </button>
        </Modal>
      )}
      {modal === "approve" && (
        <Modal title="Approve notes" close={() => !busy && open("")}>
          <form onSubmit={submit}>
            <p>
              {Object.values(dec).filter((v) => v === "keep").length} of {n}{" "}
              excerpts will be included. Approval covers the notes only.
            </p>
            <label>
              Reviewer name
              <input name="reviewer" required maxLength="80" />
            </label>
            <label>
              Review notes and follow-up questions
              <textarea rows="4" name="note" maxLength="1000" />
            </label>
            <label>
              <input type="checkbox" required /> I checked the source, including
              omissions and exclusions.
            </label>
            {warning}
            <button className="primary" disabled={busy}>
              Confirm approval
            </button>
          </form>
        </Modal>
      )}
      {modal === "eval" && (
        <Modal title="Synthetic evaluation" close={() => open("")}>
          <p>
            Rules only · {stats.total} scripted transcripts · one target per
            case
          </p>
          <Metric
            title="Correct labels"
            hits={stats.correct}
            total={stats.total}
          />
          <Metric
            title="Target quotes found"
            hits={stats.total - stats.missed}
            total={stats.total}
          />
          <Metric
            title="Weak claims flagged"
            hits={stats.flag_hits}
            total={stats.flag_total}
          />
          {stats.model && (
            <>
              <Metric
                title="Qwen topic agreement"
                hits={stats.model[0]}
                total={stats.model[1]}
              />
              <p>
                Qwen was tested on retrieved action statements only. Its
                suggestions cannot override the rules.
              </p>
            </>
          )}
          <h3>Errors to inspect</h3>
          {stats.analysis
            .filter((r) => r.gold !== r.predicted)
            .map((r) => (
              <p className="errorRow" key={r.case}>
                Case {r.case} · {r.gold} → {r.predicted}
              </p>
            ))}
          <p>
            Development fixtures do not establish accuracy on real interviews.
          </p>
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
