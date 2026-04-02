# Relevant Quotes

**Your AI conversations, distilled into bite-sized knowledge on every new tab.**

## What is this?

A Chrome extension that turns your daily conversations with AI assistants into personalized, interesting content. Every time you open a new tab, you see a fascinating fact, historical insight, mini-story, statistic, or quote — all tailored to the topics you've been exploring with your LLMs.

You use ChatGPT, Claude, and Gemini every day. These LLMs have deep context about your interests, work, and thinking. This extension leverages that context to serve you something interesting every time you open a new tab — a 30-60 second read that's personalized to *you*.

## How it works

```
┌─────────────────┐     ┌──────────────┐     ┌─────────────────┐
│  Content Script  │────>│  Background  │────>│   New Tab Page   │
│  (per platform)  │     │  Service Worker│     │  (displays content)│
│                  │     │              │     │                  │
│ 1. Scrape convos │     │ 3. Store in  │     │ 5. Pick random   │
│ 2. Send to LLM   │     │    pool      │     │    unshown piece │
│    for generation │     │ 4. Deduplicate│     │ 6. Display with  │
│                  │     │              │     │    animations    │
└─────────────────┘     └──────────────┘     └─────────────────┘
```

1. **Scrape** — Content scripts run on ChatGPT, Claude, and Gemini, reading your recent conversation topics
2. **Extract themes** — Conversation titles are analyzed to extract key topics (word frequency analysis, stopword filtering)
3. **Generate** — The extension sends a request back to the *same* LLM to generate short, interesting content based on those themes
4. **Batch** — Each platform generates **3 pieces of content** per trigger for faster pool filling
5. **Store** — Content is deduplicated and stored in a pool of up to **50 pieces**
6. **Display** — Every new tab shows a fresh piece of content with a clean dark UI
7. **Auto-refresh** — New content is generated every **1 hour** via background alarms

### The golden rule

Each LLM stays in its lane. Conversations scraped from Claude get sent back to Claude to generate content. ChatGPT data goes to ChatGPT. Gemini to Gemini. No cross-pollination — each platform generates content from its own context.

## Content types

The extension asks each LLM to generate one of these content types, keeping things varied and surprising:

- **Historical facts** — Little-known events and insights
- **Surprising statistics** — Data points that make you think
- **Mini-stories** — Real stories from history or science (30-60 second reads)
- **Quotes** — Thought-provoking quotes from notable figures
- **Surprising connections** — Links between two seemingly unrelated things

All content is personalized based on what you've been chatting about with your LLMs.

## Supported platforms

| Platform | Conversation Scraping | Content Generation | Notes |
|----------|----------------------|-------------------|-------|
| ChatGPT  | API + DOM fallback   | Working (Bearer auth) | DOM scraping with retry when API returns empty |
| Claude   | API                  | Working (streaming) | Creates conversations via Claude's completion API |
| Gemini   | DOM-based            | Not yet implemented | Scrapes sidebar; `batchexecute` API is too complex/fragile |

### Platform-specific implementation details

**ChatGPT:**
- Fetches conversations via `/backend-api/conversations` API
- Falls back to DOM scraping (`nav a[href*="/c/"]`) when API returns empty (common with server-side rendered pages)
- DOM scraping retries up to 3 times with 3-second intervals to handle slow sidebar loading
- Authenticates via `/api/auth/session` Bearer token for content generation
- Generates content via `/backend-api/conversation` (streaming SSE)

**Claude:**
- Fetches organization ID via `/api/organizations`
- Fetches conversations via `/api/organizations/{orgId}/chat_conversations`
- Creates a new conversation for each content generation request
- Generates content via `/api/organizations/{orgId}/chat_conversations/{convId}/completion` (streaming SSE)
- Generated conversations are visible in Claude history for verification

**Gemini:**
- Detects login state via multiple DOM checks (avatar, email, URL path)
- Scrapes conversation titles from sidebar using multiple CSS selectors
- Monitors URL changes via MutationObserver for SPA navigation
- Content generation not yet implemented (Google's `batchexecute` protocol is proprietary and changes frequently)

## Features

- **New tab override** — Replaces Chrome's default new tab with personalized content
- **Batch content generation** — Each platform generates 3 pieces per trigger
- **Content pool** — Stores up to 50 pieces, rotates through unshown content, resets when all are viewed
- **Popup dashboard** — Shows platform connection status (green/red dots), pool stats (total/unshown), source breakdown, and debug logs
- **Auto-refresh** — Generates new content every 1 hour via Chrome alarms
- **Manual refresh** — Trigger content generation on demand from the popup or new tab page
- **Auto-generate on page load** — Content scripts generate immediately when you visit a supported platform
- **Platform status indicators** — See which LLMs are connected at a glance (on new tab and popup)
- **Fallback content** — Default quotes shown when no LLM-generated content is available yet
- **Dark theme UI** — Clean, minimal design with platform-specific accent colors:
  - ChatGPT: teal (#10a37f)
  - Claude: amber (#d97706)
  - Gemini: blue (#4285f4)
  - Default: indigo (#6366f1)

## Installation

1. Clone this repository:
   ```bash
   git clone https://github.com/aniruddhgupta/get-new-quotes.git
   ```
2. Open Chrome and go to `chrome://extensions`
3. Enable **Developer mode** (top right toggle)
4. Click **Load unpacked**
5. Select the `Relevant Quotes -2` folder inside the cloned repo
6. Open a new tab — you should see the extension in action

**Important:** Make sure you're logged into at least one supported platform (ChatGPT, Claude, or Gemini) in the same Chrome profile. The extension needs active sessions to scrape conversations and generate content.

## Architecture

```
Relevant Quotes -2/
├── manifest.json              # Extension config (Manifest V3)
├── background.js              # Service worker — manages content pool (max 50),
│                              #   alarms (1hr), message routing, deduplication
├── newtab.html / .css / .js   # New tab page — displays content with fade
│                              #   animations, platform badges, status indicators
├── popup.html / .js           # Extension popup — dashboard with platform status,
│                              #   pool stats, source breakdown, debug log
├── content-scripts/
│   ├── chatgpt.js             # ChatGPT integration — API + DOM fallback for
│   │                          #   scraping, Bearer auth, streaming SSE generation
│   ├── claude.js              # Claude integration — org-based API, creates
│   │                          #   conversations, streaming SSE generation
│   └── gemini.js              # Gemini integration — DOM scraping with multiple
│                              #   selectors, MutationObserver for SPA navigation
├── utils/
│   ├── defaults.js            # Fallback quotes and pool initialization
│   ├── prompts.js             # Prompt templates (structured for future use)
│   └── storage.js             # Storage utility functions (structured for future use)
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

### Data flow

```
User visits ChatGPT/Claude/Gemini
    │
    ▼
Content script loads (5s delay for page render)
    │
    ├── Scrape conversation titles (API or DOM)
    ├── Extract themes (word frequency analysis)
    ├── Report platform status to background
    └── Generate 3 content pieces via platform API
            │
            ▼
        Background service worker
            │
            ├── Validate & deduplicate
            ├── Add to content pool (max 50)
            └── Broadcast to new tab if open
                    │
                    ▼
                New tab opens
                    │
                    ├── Request pool from background
                    ├── Pick random unshown piece
                    ├── Display with animations
                    └── Mark as shown
```

## Configuration

Current defaults (adjustable in source):

| Setting | Value | File |
|---------|-------|------|
| Max pool size | 50 | `background.js` |
| Batch size per platform | 3 | `chatgpt.js`, `claude.js` |
| Auto-refresh interval | 1 hour | `background.js` |
| Initial load delay | 5 seconds | `chatgpt.js`, `claude.js` |
| DOM scraping retries | 3 attempts, 3s apart | `chatgpt.js` |
| Conversations fetched | 30 per platform | `chatgpt.js`, `claude.js` |

## Known limitations

- **Gemini content generation** is not implemented due to Google's complex and frequently changing `batchexecute` API protocol
- **ChatGPT API sometimes returns empty conversations** — mitigated by DOM scraping fallback with retry logic
- **Claude creates visible conversations** in your chat history for each content generation request
- **Rate limiting** — No built-in rate limiting; rapid manual refreshes could hit platform API limits
- **Single profile** — Works with the active Chrome profile's sessions only

## Tech stack

- **Manifest V3** Chrome Extension
- Vanilla JavaScript (no frameworks)
- Chrome Storage API for persistence
- Chrome Alarms API for scheduling
- Streaming SSE parsing for real-time API responses
- Content scripts with DOM scraping fallbacks

## Credits

Built by **Aniruddh** | Inspired by **[Paras](https://twitter.com/paraschopra)**
