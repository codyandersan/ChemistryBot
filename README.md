# ChemBot

A small chat website that helps CBSE students with chemistry doubts (NCERT, Classes 9 to 12).

You type a question, and ChemBot answers it using Google's Gemini AI. It is set up to behave like a study helper, not an answer machine.

> **Why this exists:** ChemBot was built for my school exhibition. The brief was a simple chemistry-based chatbot, and it had to be ready within about 4 hours. So it is intentionally small and simple. It is a thin layer on top of Gemini with a carefully written set of instructions that shapes how the AI behaves.

---

## What it does

- **Explains theory** at NCERT level, in short, exam-friendly answers.
- **Gives hints for numericals** instead of the final answer. It names the formula or concept, asks where you are stuck, and points out the exact step where your working went wrong. If you clearly ask for the answer, it will give it.
- **Stays on syllabus.** If you ask about something outside NCERT chemistry (Classes 9 to 12), it politely says so and brings you back.
- **Shows chemical formulas and equations properly**, like H₂SO₄ or ΔG, using LaTeX rendering.
- Works well on phones, including when the on-screen keyboard opens.
- Has an "About" page inside the app with credits.

---

## How it works

There are only two parts:

1. **The website** (the `public/` folder). This is what students see and use.
2. **The worker** (`worker.js`). This is a small server program that sits between the website and Gemini.

```
  Student's browser            Cloudflare Worker              Google Gemini
 ┌─────────────────┐  POST   ┌──────────────────┐   POST    ┌──────────────┐
 │ index.html      │ ──────> │ worker.js        │ ────────> │ Gemini API   │
 │ chat.js         │ /api/   │ - adds the rules │           │              │
 │ style.css       │  chat   │   (system prompt)│ <──────── │              │
 │                 │ <────── │ - picks API key  │   reply   └──────────────┘
 └─────────────────┘  reply  │ - retries if fail│
                             └──────────────────┘
```

**Why not call Gemini directly from the browser?** Because that would expose the secret API keys to anyone who opens the page. The worker keeps the keys hidden on the server side.

### The Flow of Control

1. The student types a question and presses Enter (or the send button).
2. `chat.js` sends the question, plus the earlier messages of the conversation, to `/api/chat`.
3. `worker.js` adds the **system prompt** (the rulebook for the AI, described below) and forwards everything to Gemini.
4. Gemini replies, and the worker sends the text back.
5. `chat.js` turns the reply into nicely formatted text and draws the math, then shows it in the chat.

---

## File structure

```
ChemistryBot/
├── public/              ← Everything the student's browser loads
│   ├── index.html       ← Page layout: header, chat area, input box, About page
│   ├── style.css        ← All the styling (teal colour theme, chat bubbles, mobile fixes)
│   └── chat.js          ← Chat logic that runs in the browser
├── worker.js            ← The server side: talks to Gemini
├── wrangler.toml        ← Cloudflare configuration (how to deploy)
└── .gitignore           ← Keeps secrets and local files out of git
```

### `public/index.html`
The page itself. It has two screens inside one page: **Chat** and **About**. A small menu in the top right switches between them. It also loads three helper libraries from a CDN:
- **marked**: turns Markdown (bold, lists) from the AI into HTML
- **DOMPurify**: cleans that HTML so nothing unsafe can run
- **KaTeX**: draws math and chemical formulas

### `public/chat.js`
Handles everything in the browser:
- Sending messages and showing a "typing" animation while waiting
- Keeping the **conversation history** in memory, so the AI remembers earlier messages
- Rendering replies with Markdown + math
- Switching between the Chat and About screens
- Resizing the app properly on phones when the keyboard opens
- Showing "Something went wrong — try again" if the request fails

### `public/style.css`
Looks and layout: chat bubbles, the input box, the menu, the About page, and the mobile-friendly sizing.

### `worker.js`
The brain of the backend. It does three things:

1. **Holds the system prompt.** This is a block of instructions that tells Gemini how to behave: hints not answers for numericals, direct answers for theory, the exact NCERT chapters it may cover for each class, how to format formulas, and what to do with off-syllabus questions. **Most of ChemBot's personality lives here**, so this is the place to edit if you want to change how it behaves.
2. **Receives chat requests** at `/api/chat` and sends them to Gemini.
3. **Keeps going when things fail.** It can use up to 4 Gemini API keys and 3 different Gemini models. If one key runs out of quota or is blocked, it moves to the next key. If one model fails, it tries the next model. Only if everything fails does the student see an error. This was added so a single free-tier limit would not break the bot in the middle of an exhibition.

### `wrangler.toml`
Tells Cloudflare the project name, that `worker.js` is the server code, and that the `public/` folder holds the website files.

---

## Running it yourself

You will need a free [Cloudflare](https://cloudflare.com) account, Node.js, and at least one [Gemini API key](https://aistudio.google.com/apikey).

**1. Install dependencies and log in**
```bash
npm install -g wrangler
wrangler login
```

**2. Add your API key for local testing.** Create a file named `.dev.vars` in the project root:
```
GEMINI_API_KEY=your_key_here
```
Optionally add `GEMINI_API_KEY_2`, `GEMINI_API_KEY_3` and `GEMINI_API_KEY_4` as backups. Only the first is required.

**3. Start it locally**
```bash
wrangler dev
```
Then open the address it prints.

**4. Deploy**
```bash
wrangler secret put GEMINI_API_KEY
wrangler deploy
```
(Run `wrangler secret put` once for each key you want to use.)

---

## Known limitations

Being upfront about what this version does not do:

- **No memory between visits.** The conversation lives only in the browser tab. Refresh the page and it is gone.
- **No usage limits per user.** Anyone with the link can send as many messages as the API quota allows.
- **No streaming.** The reply appears all at once after Gemini finishes, not word by word.
- **Syllabus control is only as strict as the prompt.** The AI is *told* to stay on syllabus, but it is not technically blocked from going off-topic.
- **No automated tests.**

---

## Ideas for the future

- Stream replies word by word
- Save chat history in the browser (`localStorage`)
- Add per-user rate limiting
- Add chapter-wise quick-start buttons
- Support images, such as a photo of a numerical problem
- Add tests for the worker's retry logic

---

Powered by Gemini and hosted on Cloudflare Workers.
