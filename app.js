"use strict";

/* Three Ages — a council of your selves.
   Browser-only. Pollinations is the only backend: visitors connect their own
   account with the official <polli-connect> drop-in and every model call is
   billed to their balance (quest credit works with the default model). */

const MODEL = "openai/gpt-5.4-nano"; // paid_only: false — quest credit works
const API_URL = "https://gen.pollinations.ai/v1/chat/completions";

const VOICES = [
  {
    age: 17,
    name: "You at 17",
    role: "hunger, courage, and no patience for a small life",
    persona:
      "You are the asker's imagined 17-year-old self: hungry, brave, allergic " +
      "to playing it safe, and convinced that regret comes from the things " +
      "never tried. You speak first, so you have heard nobody yet.",
  },
  {
    age: 38,
    name: "You at 38",
    role: "rent, people who count on you, and what things actually cost",
    persona:
      "You are the asker's imagined 38-year-old self: you carry real " +
      "responsibilities, you know what things cost in money, time and other " +
      "people's trust, and you distrust both recklessness and excuses. You " +
      "have heard your 17-year-old self and may push back on them directly.",
  },
  {
    age: 80,
    name: "You at 80",
    role: "what turned out to matter, and what nobody remembers",
    persona:
      "You are the asker's imagined 80-year-old self, looking back over a " +
      "whole life. You know which worries were noise and which choices " +
      "quietly became the story. You have heard both younger selves; speak " +
      "to the asker, and to them, with warmth and no illusions.",
  },
];

const EXAMPLES = [
  {
    q: "Should I quit my stable job to start the small studio I keep sketching at night?",
    c: "Two years of savings, no kids, partner is supportive but nervous.",
  },
  {
    q: "Should I move back to my hometown to be near my parents?",
    c: "I love my life in the city; my parents are healthy but getting older.",
  },
  {
    q: "I have one free year before life gets busy. Travel, or save the money?",
    c: "The savings would become a house deposit. The trip is a long-held dream.",
  },
  {
    q: "Should I tell my best friend their business idea will probably fail?",
    c: "They asked for honesty, but they have already quit their job for it.",
  },
];

/* A built-in sample so anyone can see a full council before signing in.
   Written to match what the live prompts produce; no model was billed. */
const SAMPLE = {
  question: EXAMPLES[0].q,
  context: EXAMPLES[0].c,
  voices: [
    "Quit. Not recklessly — quit like you mean it. You are already spending your nights on this studio, which means the job is just the thing funding your real life while slowly eating it. Two years of savings is more runway than most people who make it ever had. The version of us who stays will still be sketching at 40, only angrier.",
    "Seventeen is right about the direction and wrong about the timing. Before you resign, get one paying client or a signed letter of intent, and agree with your partner on the exact month you both re-evaluate. Two years of savings is not two years of runway once taxes, insurance and a slow first year show up — call it fourteen months and plan to that.",
    "Here is what I remember: not the salary, and not the fear. I remember whether the work had my name on it. But I also remember that the people who loved me carried the cost of my brave years, so spend their trust like it is finite — because it is. Go, but go in a way your partner can still be proud of if it fails.",
  ],
  verdict: {
    agree:
      "All three selves think the studio is the real question, not the job — staying put is also a decision, and it has a cost.",
    split:
      "17 wants to leap now; 38 wants proof of demand and a shared deadline first; 80 cares less about timing than about how the risk is shared.",
    step:
      "This week, pitch the studio to three potential clients and see if one will pay a deposit. That answer tells you which self is right.",
    line: "“You will not remember being careful. You will remember whether you were honest about what you wanted.” — you at 80",
  },
};

function voiceSystemPrompt(voice) {
  return [
    voice.persona,
    "Answer the asker's real-life question in first person, as this self.",
    "Rules: 3–5 short sentences. Take a clear position — no hedging lists,",
    "no bullet points, no headings. Be concrete about this person's",
    "situation, not generic advice. Do not invent facts about them beyond",
    "what they wrote. Reply in the same language as the question.",
  ].join(" ");
}

function voiceUserPrompt(question, context, earlier) {
  let text = "My question: " + question;
  if (context) text += "\nContext: " + context;
  for (const e of earlier) {
    text += "\n\nWhat I said at " + e.age + ": " + e.text;
  }
  return text;
}

function verdictMessages(question, context, answers) {
  const system =
    "You chair a council of the asker's imagined selves at 17, 38 and 80. " +
    "Reply with ONLY a JSON object, no markdown fences, with keys: " +
    '"agree" (what all three selves share, 1–2 sentences), ' +
    '"split" (where they genuinely disagree and why, 1–2 sentences), ' +
    '"step" (one concrete, small step the asker can take this week, 1 sentence), ' +
    '"line" (one memorable sentence from the 80-year-old self, in quotes, ' +
    'ending with an em dash and "you at 80"). ' +
    "Write in the same language as the question.";
  let user = "Question: " + question;
  if (context) user += "\nContext: " + context;
  for (const a of answers) user += "\n\nAt " + a.age + ": " + a.text;
  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

/* Defensive JSON extraction: models sometimes wrap JSON in fences or prose. */
function parseVerdict(raw) {
  if (!raw) return null;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const obj = JSON.parse(raw.slice(start, end + 1));
    const keys = ["agree", "split", "step", "line"];
    for (const k of keys) {
      if (typeof obj[k] !== "string" || !obj[k].trim()) return null;
    }
    return obj;
  } catch {
    return null;
  }
}

function friendlyError(status) {
  if (status === 401 || status === 403)
    return "Your Pollinations sign-in was refused or has expired. Disconnect and connect again (top right), then retry.";
  if (status === 402)
    return "Your Pollinations balance could not cover this call. Top up or earn quest credit, then retry — nothing was charged for the failed call.";
  if (status === 429)
    return "Pollinations is rate-limiting right now. Wait a minute and convene again.";
  if (status >= 500)
    return "Pollinations had a server hiccup (" + status + "). Try again in a moment.";
  return "The model call failed (" + status + "). Try again.";
}

async function callModel(apiKey, messages, temperature, maxTokens) {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      temperature,
      max_tokens: maxTokens,
    }),
  });
  if (!res.ok) {
    const err = new Error(friendlyError(res.status));
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  const text =
    data && data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content
      : "";
  if (!text || !text.trim()) throw new Error("The model returned an empty answer. Try again.");
  return text.trim();
}

function transcript(question, context, answers, verdict) {
  let out = "# Three Ages — a council of your selves\n\n**Question:** " + question + "\n";
  if (context) out += "**Context:** " + context + "\n";
  for (const a of answers) out += "\n## You at " + a.age + "\n\n" + a.text + "\n";
  if (verdict) {
    out +=
      "\n## The table closes\n\n" +
      "**Where all three agree:** " + verdict.agree + "\n\n" +
      "**Where they split:** " + verdict.split + "\n\n" +
      "**One step this week:** " + verdict.step + "\n\n" +
      "> " + verdict.line + "\n";
  }
  return out;
}

/* ---------- browser wiring (skipped under Node tests) ---------- */

if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id);
  let apiKey = null;
  let lastRun = null;
  let running = false;

  function setStatus(msg) {
    $("status").textContent = msg || "";
  }

  function refreshConnectHint() {
    $("connect-hint").textContent = apiKey
      ? "Connected — a live council will be billed to your Pollinations balance."
      : "Connect your Pollinations account (top right) to convene a live council.";
  }

  function voiceCard(voice, text, state) {
    const el = document.createElement("article");
    el.className = "voice" + (state ? " " + state : "");
    el.dataset.age = voice.age;
    const badge = document.createElement("span");
    badge.className = "age";
    badge.textContent = voice.age;
    const h = document.createElement("h3");
    h.textContent = voice.name;
    const role = document.createElement("p");
    role.className = "role";
    role.textContent = voice.role;
    const p = document.createElement("p");
    p.textContent = text;
    el.append(badge, h, role, p);
    return { el, p };
  }

  function showVerdict(verdict) {
    $("verdict-agree").textContent = verdict.agree;
    $("verdict-split").textContent = verdict.split;
    $("verdict-step").textContent = verdict.step;
    $("verdict-line").textContent = verdict.line;
    $("verdict").hidden = false;
  }

  function renderSample() {
    const timeline = $("timeline");
    timeline.innerHTML = "";
    $("results").hidden = false;
    $("verdict").hidden = true;
    SAMPLE.voices.forEach((text, i) => {
      timeline.appendChild(voiceCard(VOICES[i], text).el);
    });
    showVerdict(SAMPLE.verdict);
    lastRun = {
      question: SAMPLE.question,
      context: SAMPLE.context,
      answers: SAMPLE.voices.map((text, i) => ({ age: VOICES[i].age, text })),
      verdict: SAMPLE.verdict,
    };
    setStatus("Sample council — no sign-in, nothing billed. Connect your account to ask your own question.");
    $("results").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function runCouncil() {
    if (running) return;
    const question = $("question").value.trim();
    const context = $("context").value.trim();
    if (question.length < 8) {
      setStatus("Ask a real question first — a sentence is enough.");
      $("question").focus();
      return;
    }
    if (!apiKey) {
      setStatus("Connect your Pollinations account first (top right). You approve a small budget there; each voice is billed to your own balance, and quest credit works.");
      return;
    }
    running = true;
    $("run").disabled = true;
    setStatus("");
    const timeline = $("timeline");
    timeline.innerHTML = "";
    $("results").hidden = false;
    $("verdict").hidden = true;
    $("results").scrollIntoView({ behavior: "smooth", block: "start" });

    const answers = [];
    let stopped = false;
    for (const voice of VOICES) {
      const card = voiceCard(voice, "Thinking…", "thinking");
      timeline.appendChild(card.el);
      try {
        const text = await callModel(
          apiKey,
          [
            { role: "system", content: voiceSystemPrompt(voice) },
            { role: "user", content: voiceUserPrompt(question, context, answers) },
          ],
          0.85,
          320
        );
        card.el.classList.remove("thinking");
        card.p.textContent = text;
        answers.push({ age: voice.age, text });
      } catch (err) {
        card.el.classList.remove("thinking");
        card.el.classList.add("error");
        card.p.textContent = err.message;
        if (err.status === 401 || err.status === 402 || err.status === 403) {
          stopped = true;
          break;
        }
      }
    }

    if (!stopped && answers.length >= 2) {
      setStatus("The table is closing…");
      try {
        const raw = await callModel(apiKey, verdictMessages(question, context, answers), 0.4, 420);
        const verdict = parseVerdict(raw);
        if (verdict) {
          showVerdict(verdict);
          lastRun = { question, context, answers, verdict };
          setStatus("");
        } else {
          lastRun = { question, context, answers, verdict: null };
          setStatus("The voices spoke, but the closing summary could not be read. Convene again to retry the summary.");
        }
      } catch (err) {
        lastRun = { question, context, answers, verdict: null };
        setStatus("The voices spoke, but the closing summary failed: " + err.message);
      }
    } else {
      lastRun = { question, context, answers, verdict: null };
    }
    running = false;
    $("run").disabled = false;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const connect = document.querySelector("polli-connect");
    if (connect) {
      connect.addEventListener("change", () => {
        apiKey = connect.apiKey || null;
        refreshConnectHint();
      });
    }
    refreshConnectHint();

    const bindCount = (inputId, countId) => {
      const input = $(inputId);
      const update = () => {
        $(countId).textContent = input.value.length + " / " + input.maxLength;
      };
      input.addEventListener("input", update);
      update();
    };
    bindCount("question", "question-count");
    bindCount("context", "context-count");

    const chips = $("chips");
    for (const ex of EXAMPLES) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.textContent = ex.q;
      b.addEventListener("click", () => {
        $("question").value = ex.q;
        $("context").value = ex.c;
        $("question").dispatchEvent(new Event("input"));
        $("context").dispatchEvent(new Event("input"));
        setStatus("");
      });
      chips.appendChild(b);
    }

    $("run").addEventListener("click", runCouncil);
    $("sample").addEventListener("click", renderSample);
    $("again").addEventListener("click", () => {
      $("question").value = "";
      $("context").value = "";
      $("question").dispatchEvent(new Event("input"));
      $("context").dispatchEvent(new Event("input"));
      window.scrollTo({ top: 0, behavior: "smooth" });
      $("question").focus();
    });
    $("copy").addEventListener("click", async () => {
      if (!lastRun) return;
      try {
        await navigator.clipboard.writeText(
          transcript(lastRun.question, lastRun.context, lastRun.answers, lastRun.verdict)
        );
        setStatus("Transcript copied.");
      } catch {
        setStatus("Copy was blocked by the browser. Select the text manually instead.");
      }
    });
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    VOICES, EXAMPLES, SAMPLE, MODEL,
    voiceSystemPrompt, voiceUserPrompt, verdictMessages,
    parseVerdict, friendlyError, transcript,
  };
}
