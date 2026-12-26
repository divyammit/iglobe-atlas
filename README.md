# iGlobe

**Everyone shows you what is open. Atlas also shows you what is about to open.**

Say what you want. Atlas sends five scouts across the live web and comes back with up to three leads, each one checked against its own page. If a programme has closed, he works out when it is likely to come back.

## The problem
Students miss internships, scholarships and programmes because they find out too late, or because the page they found belongs to a round that has already closed. A search engine gives a long list to check by hand. A chatbot can answer with a deadline from last year, or one it made up.

## The solution
Type a goal, such as "A VLSI internship in India for summer 2027".

1. **Five scouts leave together.** Atlas chooses five places to look, and every scout searches the live web at the same time. You watch them fly on a globe lit by the real position of the sun.
2. **Closed pages are thrown out.** Code reads the dates on every page before Atlas sees it.
3. **The best pages are opened again**, and every detail is proven.
4. **Up to three leads come back:** one to apply for now, one to get ready for, and one long shot. Each shows the sentence that proves its status and why you match.

Courses, events and people to contact are searched and shown in their own way.

## The forecast
Most programmes come back at the same time every year. When a good match has closed, `trip.js` searches for its past rounds and for a newer one:

- If a newer round is already open or announced, that page replaces the closed one.
- If not, `proof.js` takes the opening and closing dates of past rounds, keeps the ones that agree to within about six weeks, and repeats that time of year.

The card shows every past date it used, with a link, and says that it is an estimate. A page only counts if its title or address names the same programme. No AI is involved in this step, so it can't invent a date. **Remind me** adds a calendar event early enough to prepare.

## The proof check
The AI does not decide what is true. `proof.js` is plain code with tests:

| What you see | What it takes to be shown |
|---|---|
| Open until 15 January 2027 | A full deadline date in the future, in the page's own words |
| Open any time | The page says so, for example "rolling basis" or "self-paced" |
| Closed | A deadline that has passed, or words like "registrations closed" |
| Not confirmed | Anything else. It is never shown as open |

Every reason and every fact needs a quote. If the quote is not on the page, that line is deleted. If Atlas invents a deadline, his answer is sent back. The date patterns were written from real internship pages. The check matches words, so it can still miss something: open the page before you apply.

## How it works

| Step | Who does it |
|---|---|
| Choose the kind of goal, five places and five searches | AI |
| Search and read, all five at once, and check the dates | Code |
| Judge the leads and pick up to four pages | AI |
| Open those pages again, live | Code |
| Report what is on them | AI |
| Prove it, or send it back | Code |
| Find past rounds of closed programmes and make the forecast | Code |

A normal trip needs three AI calls. The first version asked the AI before every small step, ran out of free quota in the middle of a trip and took ten minutes.

| File | What it does |
|---|---|
| `trip.js` | One trip, from goal to results |
| `proof.js` | Open or closed, and is it really on the page |
| `globe.js` | The globe |
| `app.js`, `style.css` | The screens |
| `api/atlas.js` | Talks to Gemini, with Groq as backup |
| `api/scout.js` | Searches and reads pages with Tavily |
| `test/proof.test.js` | Tests. Run `node --test` |

No framework, no build step and no packages to install.

## Privacy
Your goals and details stay in your browser. During a trip, your goal and what you wrote about yourself go to the AI provider, and the search words go to Tavily. Atlas never sends an email; he only drafts one.

## Run your own copy
1. Put these files in a GitHub repository, keeping the folders.
2. Import it on [vercel.com](https://vercel.com) with the framework preset **Other**.
3. Add `GEMINI_API_KEY` (aistudio.google.com), `GROQ_API_KEY` (console.groq.com) and `TAVILY_API_KEY` (tavily.com), then deploy.

Set `ATLAS_PASSWORD` only if you want the site to be private.
