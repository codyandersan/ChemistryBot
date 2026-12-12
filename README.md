# ChemBot

ChemBot is a chat website where CBSE students can ask their chemistry doubts (NCERT, Classes 9 to 12).

It uses Google's Gemini AI to answer. We have given it instructions so that it helps you study and doesn't just give away answers.

We kept it simple on purpose. It is plain HTML, CSS and JavaScript, with no frameworks and no build step.

## What it can do

- **Theory questions:** gives short answers at NCERT level, the kind you can use in exams.
- **Numericals:** gives a hint first. It tells you which formula or concept to use, asks where you are stuck, and points out the step where you went wrong. If you clearly ask for the answer, it will give it.
- **Syllabus only:** if you ask something outside NCERT chemistry, it politely says no and brings you back to the topic.
- **Formulas:** things like H₂SO₄ and ΔG show up properly (we used KaTeX for this).
- **Works on phones:** on small screens the menu turns into a hamburger menu.
- **Starter questions:** an empty chat shows 4 questions you can click.
- **Copy and New chat:** every answer has a Copy button. New chat is turned off while a reply is loading.
- **History:** your chats are saved in your browser, so you can open them again later (up to 20 messages per chat).

## How it works

There are two parts:

1. **The website** (`public/` folder), which is what you see and use.
2. **The worker** (`worker.js`), a small server program between the website and Gemini.

```
  Browser                 Cloudflare Worker            Google Gemini
 ┌──────────────┐        ┌──────────────────┐        ┌────────────┐
 │ index.html   │ ─────> │ worker.js        │ ─────> │ Gemini API │
 │ chat.js      │  /api/ │ adds our rules   │        │            │
 │ style.css    │ <───── │ picks an API key │ <───── │            │
 └──────────────┘  chat  └──────────────────┘        └────────────┘
```

**Why not call Gemini straight from the browser?** Then anyone who opens the page could see our API keys. The worker keeps them hidden.

### What happens when you ask something

1. You type a question (or click a starter question) and press Enter or Send.
2. `chat.js` sends it to `/api/chat`, along with up to 20 earlier messages so the bot remembers the conversation.
3. `worker.js` adds the system prompt (our rules for the AI) and sends everything to Gemini.
4. The worker takes Gemini's reply and sends it back.
5. `chat.js` formats the reply, cleans it so nothing unsafe can run, draws the equations and saves the chat.

## Files

```
ChemistryBot/
├── public/
│   ├── index.html     # the page: navbar, chat, History and About
│   ├── style.css      # design and mobile layout
│   └── chat.js        # everything that happens in the browser
├── worker.js          # server code that talks to Gemini
├── wrangler.toml      # Cloudflare settings
└── .gitignore         # keeps secret files out of git
```

We used three libraries from a CDN:

- **marked** to turn the AI's Markdown into HTML
- **DOMPurify** to clean that HTML
- **KaTeX** for formulas and equations

One problem with formulas is that the Markdown library can break them. So `chat.js` swaps the maths with placeholders first and puts it back afterwards.

### When something fails

The free API has limits, so the worker can use up to 4 API keys (`GEMINI_API_KEY` to `GEMINI_API_KEY_4`) and tries 3 models in this order:

- `gemini-3.5-flash-lite`
- `gemini-3.1-flash-lite`
- `gemini-4-hydrogen`

If a model hits its rate limit (error 429), it tries the next model with the same key, and then moves to the next key. If a key is invalid or blocked (403), or there is a location error (400), it goes straight to the next key.

## Running it yourself

You need a free [Cloudflare](https://cloudflare.com) account, Node.js and at least one [Gemini API key](https://aistudio.google.com/apikey).

**1. Install Wrangler and log in**

```bash
npm install -g wrangler
wrangler login
```

**2. Add your key.** Make a file called `.dev.vars` in the main folder:

```
GEMINI_API_KEY=your_key_here
```

You can also add `GEMINI_API_KEY_2`, `_3` and `_4` as backups. Only the first one is required.

**3. Run it on your computer**

```bash
npx wrangler dev
```

Open the address it shows.

**4. Put it online**

```bash
npx wrangler secret put GEMINI_API_KEY
npx wrangler deploy
```

Run the `secret put` command once for each key.

## Limitations

- Chats are saved only on your device, so they don't show up on other devices.
- There is no limit per user, so anyone with the link can use up our API quota.
- The answer appears all at once, not word by word.
- The bot is only *told* to stay on syllabus. It can still slip sometimes.
- We haven't written automated tests.

## Made by

Class XII A1:

- [Prakhar Aditya Tripathi](https://prakhartri.me)
- Shreyansh Srivastava
- Aditya Kumar
- Parth Dubey

---

Powered by Gemini, hosted on Cloudflare Workers.