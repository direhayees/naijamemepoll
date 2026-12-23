import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { STATES } from "./states";
import NigeriaMap from "./NigeriaMap";
import Turnstile from "./Turnstile";
import "./App.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:5000";
const STEP_LABELS = [
  "Verify your email",
  "Choose your state",
  "Thumbprint your pick",
];

// Last results are kept in the browser so a refresh shows numbers at once
const CACHE_KEY = "naija-poll-cache-v1";

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY)) || {};
  } catch {
    return {};
  }
}

async function post(path, body, extraHeaders = {}) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...extraHeaders },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

// Smoothly counts a number up (or down) to its new value
function useCountUp(value, ms = 600) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const duration = reduced ? 1 : ms;
    const begin = from.current;
    const start = performance.now();
    let raf;

    const tick = (now) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(begin + (value - begin) * eased);
      from.current = current;
      setShown(current);
      if (t < 1) raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);

  return shown;
}

function Fingerprint() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="print">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      >
        <path d="M32 8c-13 0-22 9-22 22 0 6 1 11 3 15" />
        <path d="M32 14c-9.5 0-16 6.5-16 16 0 7 1.5 12 4 17" />
        <path d="M32 20c-6 0-10.5 4.5-10.5 10.5 0 8 2 13 4.5 18" />
        <path d="M32 26c-3 0-5 2.2-5 5 0 7.5 2 13 4 19" />
        <path d="M32 8c13 0 22 9 22 22 0 9-1 15-4 21" />
        <path d="M32 14c9.5 0 16 6.5 16 16 0 8-1.2 14-4 20" />
        <path d="M32 20c6 0 10.5 4.5 10.5 10.5 0 6.5-1 12-3.5 17" />
        <path d="M32 26c3 0 5 2.2 5 5 0 5-1 10-2.5 14" />
      </g>
    </svg>
  );
}

function splitParty(party = "") {
  const m = party.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  return m ? { name: m[1], acronym: m[2] } : { name: party, acronym: party };
}

function Portrait({ c }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="badge">
      {c.memeImage && !broken ? (
        <img
          src={c.memeImage}
          alt={`${c.name} meme`}
          onError={() => setBroken(true)}
        />
      ) : (
        <span>{c.name.charAt(0)}</span>
      )}
    </div>
  );
}

function PartyMark({ c }) {
  const [broken, setBroken] = useState(false);
  const { acronym } = splitParty(c.party);
  const showLogo = c.partyLogo && !broken;
  return (
    <span className={`mark ${showLogo ? "mark--logo" : ""}`} title={c.party}>
      {showLogo ? (
        <img
          src={c.partyLogo}
          alt={`${acronym} logo`}
          onError={() => setBroken(true)}
        />
      ) : (
        <b>{acronym}</b>
      )}
    </span>
  );
}

function Scoreboard({
  candidates,
  results,
  total,
  statesReporting,
  feed,
  loaded,
}) {
  const shownTotal = useCountUp(total);
  const ranked = [...candidates].sort(
    (a, b) => (results[b._id] || 0) - (results[a._id] || 0),
  );
  const top = ranked[0];
  const topCount = top ? results[top._id] || 0 : 0;
  const tied =
    ranked.length > 1 &&
    topCount > 0 &&
    (results[ranked[1]._id] || 0) === topCount;

  let headline = loaded ? "No votes yet. Be the first." : "Loading results...";
  if (total > 0) headline = tied ? "The race is tied" : `${top.name} leads`;

  return (
    <section className="board" aria-label="Live results">
      <div className="board-top">
        <div>
          <p className="board-label">Total votes</p>
          <p className="board-total">{shownTotal.toLocaleString()}</p>
        </div>
        <div className="board-states">
          <p className="board-label">States reporting</p>
          <p className="board-total board-total--sm">
            {statesReporting}
            <span> / {STATES.length}</span>
          </p>
        </div>
      </div>

      <p className="board-lead">{headline}</p>

      <ul className="board-rows">
        {ranked.map((c) => {
          const n = results[c._id] || 0;
          const pct = total ? ((n / total) * 100).toFixed(1) : "0.0";
          return (
            <li key={c._id}>
              <PartyMark c={c} />
              <span className="nm">{c.name}</span>
              <b className="pc">{pct}%</b>
              <span className="ct">{n.toLocaleString()}</span>
            </li>
          );
        })}
      </ul>

      <p className="board-feed" key={feed[0]?.id || "none"}>
        {feed[0]
          ? `Latest vote: ${feed[0].state}`
          : "Waiting for the next vote..."}
      </p>
    </section>
  );
}

export default function App() {
  const [cached] = useState(readCache);
  const [candidates, setCandidates] = useState(cached.candidates || []);
  const [results, setResults] = useState(cached.results || {});
  const [byState, setByState] = useState(cached.byState || []);
  const [loaded, setLoaded] = useState(Boolean(cached.candidates));

  const [state, setState] = useState("");
  const [note, setNote] = useState({ text: "", kind: "ok" });
  const [live, setLive] = useState(false);
  const [feed, setFeed] = useState([]);

  // email -> code -> verified -> voted
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [captcha, setCaptcha] = useState("");
  const [captchaKey, setCaptchaKey] = useState(0);
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [votedId, setVotedId] = useState("");

  const say = (text, kind = "ok") => setNote({ text, kind });

  async function loadData() {
    try {
      const [cRes, rRes, sRes] = await Promise.all([
        fetch(`${API}/candidates`),
        fetch(`${API}/votes/results`),
        fetch(`${API}/votes/by-state`),
      ]);
      if (!cRes.ok || !rRes.ok || !sRes.ok) throw new Error("bad response");

      const cands = await cRes.json();
      const rows = await rRes.json();
      const states = await sRes.json();

      const map = {};
      rows.forEach((r) => (map[r._id] = r.count));

      setCandidates(cands);
      setResults(map);
      setByState(states);
      setLoaded(true);

      try {
        localStorage.setItem(
          CACHE_KEY,
          JSON.stringify({ candidates: cands, results: map, byState: states }),
        );
      } catch {
        // storage full or blocked: just skip saving
      }
    } catch {
      say("Could not reach the server. Check that it is running.", "error");
    }
  }

  useEffect(() => {
    loadData();

    const socket = io(SOCKET_URL);
    let timer;

    socket.on("connect", () => setLive(true));
    socket.on("disconnect", () => setLive(false));
    socket.on("vote:new", ({ state }) => {
      setFeed((prev) =>
        [{ id: `${Date.now()}-${Math.random()}`, state }, ...prev].slice(0, 4),
      );
      // one reload for a burst of votes, not one per vote
      clearTimeout(timer);
      timer = setTimeout(loadData, 600);
    });

    // safety net in case a message is missed
    const poll = setInterval(loadData, 30000);

    return () => {
      socket.disconnect();
      clearTimeout(timer);
      clearInterval(poll);
    };
  }, []);

  async function sendCode() {
    if (!confirmed) {
      return say("Please confirm the statement above first.", "error");
    }
    if (!captcha) {
      return say("Please complete the human check first.", "error");
    }
    setBusy(true);
    say("");
    const { ok, data } = await post("/otp/send", { email, confirmed, captcha });
    setBusy(false);

    // a human-check token only works once, so ask for a fresh one
    setCaptcha("");
    setCaptchaKey((k) => k + 1);

    if (ok) {
      setStep("code");
      say(
        data.channel === "email"
          ? "Code sent. Check your inbox, and your spam folder if it is not there."
          : "Code sent. (Dev mode: look in the server terminal.)",
      );
    } else {
      say(data.error || "Could not send the code. Try again.", "error");
    }
  }

  async function verifyCode() {
    setBusy(true);
    say("");
    const { ok, data } = await post("/otp/verify", { email, code });
    setBusy(false);
    if (ok) {
      setToken(data.token);
      setStep("verified");
      say(
        "Email verified. Choose your state, then tap the box next to your pick.",
      );
    } else {
      say(data.error || "Could not verify the code. Try again.", "error");
    }
  }

  async function vote(candidateId) {
    if (!state) return say("Choose your state first.", "error");
    setBusy(true);
    say("");
    const { ok, status, data } = await post(
      "/votes",
      { candidateId, state },
      { Authorization: `Bearer ${token}` },
    );
    setBusy(false);

    if (ok) {
      setVotedId(candidateId);
      setStep("voted");
      say("Your vote is counted.");
      loadData();
    } else if (status === 401) {
      setStep("email");
      setToken("");
      setCode("");
      say("Your verification expired. Verify your email again.", "error");
    } else {
      say(data.error || "Something went wrong. Try again.", "error");
    }
  }

  const total = Object.values(results).reduce((a, b) => a + b, 0);
  const statesReporting = new Set(byState.map((r) => r.state)).size;
  const stage =
    step === "voted" ? 3 : step === "verified" ? (state ? 2 : 1) : 0;
  const tweetUrl =
    "https://twitter.com/intent/tweet?text=" +
    encodeURIComponent(
      "I voted in the Naija Meme Poll. Verify your email and cast yours.",
    ) +
    "&url=" +
    encodeURIComponent(window.location.origin);

  return (
    <>
      <div className="flag" />
      <main className="page">
        <header className="masthead">
          <span className={`live ${live ? "live--on" : ""}`}>
            <i />
            {live ? "Live" : "Reconnecting"}
          </span>
          <h1>Naija Meme Poll</h1>
          <p>
            Verify your email, then thumbprint your pick. For voters aged 18 and
            over. One vote per person, even if you have more than one email
            address.
          </p>
        </header>

        <div className="layout">
          {/* column 1: live results */}
          <section className="col col-results">
            <Scoreboard
              candidates={candidates}
              results={results}
              total={total}
              statesReporting={statesReporting}
              feed={feed}
              loaded={loaded}
            />
          </section>

          {/* column 2: vote */}
          <section className="col col-vote">
            <ol className="steps">
              {STEP_LABELS.map((label, i) => (
                <li
                  key={label}
                  className={i < stage ? "done" : i === stage ? "current" : ""}
                >
                  <span className="n">{i + 1}</span>
                  {label}
                </li>
              ))}
            </ol>

            <section className="panel">
              {step === "email" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendCode();
                  }}
                >
                  <label htmlFor="email">Your email address</label>
                  <div className="field">
                    <input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@gmail.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                    <button
                      className="btn"
                      type="submit"
                      disabled={busy || !email || !confirmed || !captcha}
                    >
                      Send code
                    </button>
                  </div>

                  <label className="check">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      onChange={(e) => setConfirmed(e.target.checked)}
                    />
                    <span>
                      I am 18 or older, and I have not voted in this poll with
                      another email address.
                    </span>
                  </label>

                  <Turnstile onToken={setCaptcha} resetKey={captchaKey} />

                  <p className="hint">
                    Gmail, Yahoo, Outlook, iCloud and Proton addresses work.
                    Dots and +tags in a Gmail address count as the same voter.
                    We keep a scrambled version of your email to stop double
                    voting, never the address itself.
                  </p>
                </form>
              )}

              {step === "code" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    verifyCode();
                  }}
                >
                  <label htmlFor="code">Enter the 6-digit code</label>
                  <div className="field">
                    <input
                      id="code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="123456"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                    />
                    <button
                      className="btn"
                      type="submit"
                      disabled={busy || code.length < 6}
                    >
                      Verify
                    </button>
                    <button
                      className="btn btn--ghost"
                      type="button"
                      onClick={() => {
                        setStep("email");
                        setCode("");
                        say("");
                      }}
                    >
                      Change email
                    </button>
                  </div>
                </form>
              )}

              {step === "verified" && (
                <div>
                  <label htmlFor="state">Your state</label>
                  <div className="field">
                    <select
                      id="state"
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                    >
                      <option value="">Select your state</option>
                      {STATES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {step === "voted" && (
                <div>
                  <strong>Thank you. Your thumbprint is on the ballot.</strong>
                  <div className="done-actions">
                    <a
                      className="btn"
                      href={tweetUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Share on X
                    </a>
                  </div>
                </div>
              )}

              {note.text && (
                <p
                  className={`note ${note.kind === "error" ? "note--error" : ""}`}
                  role="status"
                >
                  {note.text}
                </p>
              )}
            </section>

            <div className="ballot-head">
              <h2>Your ballot</h2>
              <span>One vote per person</span>
            </div>

            <ul className="rows">
              {candidates.length === 0 && (
                <li className="empty">
                  {loaded
                    ? "No candidates on the ballot yet."
                    : "Loading candidates..."}
                </li>
              )}

              {candidates.map((c) => {
                const mine = votedId === c._id;
                const ready = step === "verified";

                return (
                  <li key={c._id} className="row">
                    <Portrait c={c} />

                    <div className="who">
                      <h3>{c.name}</h3>
                      <p className="party">
                        <PartyMark c={c} />
                        {splitParty(c.party).name}
                      </p>
                    </div>

                    <button
                      type="button"
                      className={`thumb ${ready ? "thumb--ready" : ""} ${mine ? "thumb--mine" : ""}`}
                      onClick={() => vote(c._id)}
                      disabled={!ready || busy}
                      aria-label={
                        mine ? `You voted for ${c.name}` : `Vote for ${c.name}`
                      }
                    >
                      {mine ? (
                        <Fingerprint />
                      ) : ready ? (
                        "Tap to vote"
                      ) : step === "voted" ? (
                        ""
                      ) : (
                        "Verify first"
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* column 3: map */}
          <section className="col col-map">
            <div className="ballot-head">
              <h2>Votes by state</h2>
              <span>As chosen by voters</span>
            </div>
            <NigeriaMap candidates={candidates} byState={byState} />
          </section>
        </div>

        <footer className="foot">
          <div>
            <h3>About this poll</h3>
            <p>
              A fun, unscientific meme poll. Results reflect people who voted
              on this site only. Not affiliated with INEC or any political
              party.
            </p>
            <p>
              Showing 10 of the 18 presidential candidates on INEC's final
              list.
            </p>
          </div>

          <div>
            <h3>Who can vote</h3>
            <p>
              People aged 18 and over. One vote per person, even if you have
              more than one email address.
            </p>
          </div>

          <div>
            <h3>Your privacy</h3>
            <p>
              We keep a scrambled (hashed) version of your email address to
              stop double voting, plus the state and candidate you choose. We
              never store the address itself, and we don't store your age. A
              human check by Cloudflare Turnstile protects the sign-in.
            </p>
          </div>

          <div>
            <h3>Credits</h3>
            <p>Map boundaries: geoBoundaries (geoboundaries.org), CC BY 4.0.</p>
            {/* add your candidate photo and party logo credits here */}
          </div>
        </footer>
      </main>
    </>
  );
}