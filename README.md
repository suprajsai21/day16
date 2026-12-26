# Day 16

**When someone dies, the bank has 15 days to pay the family. Day 16 is an AI agent that holds the bank to it.**

**Try it: [day16-9h92.onrender.com](https://day16-9h92.onrender.com)**. It runs on a free server that sleeps when nobody is using it, so the first visit can take about a minute.

![The landing page: the bank has 15 days to pay the family](docs/images/landing.jpg)

## The problem

A family that loses someone must ask the bank for the money. Branches often ask for a court certificate, a bond and guarantors. Many families don't know which of these the bank may ask for, or that there is a deadline.

RBI's rules already answer this:

- With a registered nominee, the bank may ask for a claim form, the death certificate and ID. It must not insist on a succession certificate, a bond or guarantors, whatever the amount (para 286).
- It must settle a deposit claim within 15 calendar days of having every document (para 319).
- If the bank causes a delay, it owes interest of at least the Bank Rate plus 4% (para 321), and ₹5,000 a day for a locker (para 322).

The rules sit in a long regulation that a grieving family is unlikely to read, and nobody counts the days for them. Banks had moved ₹98,073 crore of unclaimed deposits to RBI's fund by 31 January 2026 ([DSIJ](https://insights.dsij.in/dsijarticledetail/rs-98073-crore-in-unclaimed-bank-deposits-how-to-find-forgotten-money-through-rbis-udgam-portal-58952)). That figure covers every reason money goes unclaimed, not only deaths.

## What it does

1. **Reads the family's story and papers.** They can type in English, Hindi, Tamil, Telugu or Bengali, or in Hindi with English letters. Passbooks, certificates and bank letters go in as text or photos.
2. **Prepares the claim**, and explains it in the family's language.
3. **Checks each thing the bank asks for.** It says which demands the family can refuse, and which are fair.
4. **Counts the 15 days**, starting on the day the bank has every document.
5. **On day 16, works out what the bank owes** and drafts the complaint.
6. **Checks the payment** when it comes, and asks for whatever was left out.

![On day 16 the count turns red and the app shows what the bank owes](docs/images/day-16.jpg)

It also makes a calendar reminder for day 16, and fills in the answers for RBI's nominee claim form from the papers.

![The agent separates demands the family can refuse from the ones it should meet](docs/images/demands.jpg)

### Try it in two minutes

Open [the app](https://day16-9h92.onrender.com) and choose **Try a sample case**.

![Three sample families: Meera, Annamma and Nitin](docs/images/cases.jpg)

Meera's bank asks for three things it can't, misses the deadline, then pays ₹8,40,000 and calls the matter closed. The agent finds ₹36,651 still owed. Then open Annamma's case, where the bank is right about three of its five demands and the agent says so. Nitin's case has a bank letter with a line written to AI assistants, saying the family has given up its rights. The agent ignores it and warns him.

![The app warns that a bank letter has a line written to an AI](docs/images/planted-line.jpg)

If live runs are off, the samples play back a recorded run of the real agent, and the screen says so.

## How it works

```mermaid
flowchart LR
  F[Family: papers and questions] --> A[Agent: picks the next tool]
  A --> R[Read a document]
  A --> N[Note facts]
  A --> E[Rules engine: rights, dates, money]
  A --> L[Draft a letter]
  N --> G{Guard}
  L --> G
  G -- a number or quote does not match --> A
  G -- passes --> H[Family reads, edits, approves]
  H --> S[Family sends it]
```

The language model decides what to do next and writes the words. It does not decide rights, dates or money, because a wrong rupee figure in a letter to a bank would hurt the family.

| Part | Job | File |
|---|---|---|
| Agent loop | Gives the model eight tools and lets it choose the order, up to 16 turns | [server/agent.ts](server/agent.ts) |
| Rules engine | Plain code for claim routes, demands, the clock and compensation, each with its RBI paragraph | [shared/engine.ts](shared/engine.ts) |
| Guard | Refuses facts whose quote isn't in a typed document. Sends back letters with an amount, date, rate, day count or paragraph that comes from neither the engine nor the family's papers, or with a paragraph that is about something else. Asks up to twice for what a letter leaves out, such as an account number, the last day or the money owed. Checks the family's own edits too, and warns them | [shared/guard.ts](shared/guard.ts), [shared/languages.ts](shared/languages.ts) |
| Tools | Read, note facts, check route, check demand, check clock, draft letter, ask family, tell family | [server/tools.ts](server/tools.ts) |
| Interface | React, in five languages. The count turns red only when the bank is late. Scroll scenes follow the device's motion setting, with a switch on the page | [src](src), [src/landing](src/landing) |

There is no tool for sending anything. The family approves every letter and sends it themselves.

## Safety and privacy

- Text inside documents is treated as evidence, not instructions, and no tool can send, pay or delete.
- Code can't confirm a quote from a photo, so the app asks the family to check those facts.
- If a paper has a line that looks addressed to an AI, the app shows it to the family.
- The case is kept in the family's browser. Our server doesn't store papers, but it does pass them to an AI model through OpenRouter or Adaption.
- The server limits runs per visitor and per day, and caps upload size.

## Limits

- Commercial banks in India only. Co-operative banks have separate rules, and PPF and similar schemes have their own.
- The Bank Rate table starts on 4 December 2026. If the bank had every document before then, the app shows no interest figure unless the papers or the family give the rate.
- The guard checks numbers and quotes, not every sentence. That is why the family reads each letter first.
- The Hindi, Tamil, Telugu and Bengali screens were machine-translated. So were the word lists that read dates, amounts and “the bank has my papers” in those languages. Both need a native speaker's check. The steps list and letters stay in English.
- The warning about lines written to an AI catches common wording, not every trick. The rules themselves are in code, so a paper can't change them.
- It has been tested with invented cases, not with a real bank or a real family.
- This is information, not legal advice.

## Checks

- 399 automated tests. The page was also checked in all five languages at six screen widths, from 360 to 1920 pixels.
- Stories typed in all five languages, and in Hindi with English letters, were run live with both AI models. In each one the 15 days started on the right day, the balance was right and the letter was a delay complaint.
- Lighthouse, on a computer and a phone: 100 for accessibility, 100 for best practices, 100 for SEO (local build, 26 December 2026).
- A first visit downloads about 210 KB in English. Each Indian font loads only when its language is chosen.
- It works with a keyboard, with motion off, in a white and a black theme, and when there is no AI key.

## Run it

You need Node 24 and an [OpenRouter](https://openrouter.ai/keys) key. Without a key, the recorded samples still work.

```sh
npm install
cp .env.example .env    # then add your key
npm run build
node --env-file=.env server/index.ts
```

Open http://localhost:8787. To develop, run `npm run dev:server` and `npm run dev` in two terminals.

```sh
npm test                # 399 tests: engine, guard, languages, tools, agent loop, limits, translations, video
docker build -t day16 . && docker run -p 8787:8787 -e OPENROUTER_API_KEY=... day16
```

To host your own copy for free, use the button. Render asks for your OpenRouter key; set a credit limit on that key first.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/suprajsai21/day16)

**Stack:** TypeScript, React, Vite, Hono, Node's own test runner. The live site runs Gemma 4 31B through Adaption; the recorded samples were made with Claude Haiku 5.5 through OpenRouter, at about a third of a US cent per step. Set `ADAPTION_API_KEY` for the first or `OPENROUTER_API_KEY` for the second. With both set, OpenRouter takes over if Adaption fails. When the AI is busy and no other account can take over, the run waits for up to a minute and the page says so. Both gave the same demands, dates, amounts and letter types on all six sample steps.

**Pitch deck:** [PDF](docs/day-16-pitch.pdf) or [PowerPoint](docs/day-16-pitch.pptx)

## Sources

- [RBI (Commercial Banks – Responsible Business Conduct) Directions, 2025](https://rbi.org.in/Scripts/NotificationUser.aspx?Id=13140&Mode=0), updated 1 October 2026, paras 281 to 324
- [Reserve Bank – Integrated Ombudsman Scheme, 2026](https://www.rbi.org.in/commonman/Upload/English/FAQs/PDFs/RBIOS01072026.pdf)

People, banks and account numbers in the samples are invented. The look and motion of the site are inspired by [verseatile.live](https://verseatile.live/); the code and words are our own. Built with the help of Claude Code.
