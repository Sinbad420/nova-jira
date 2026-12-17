# Codegeist 2026: Nova for Jira

Deadline: **Tue Dec 22, 2026, 1:00 pm Calgary time** (12:00 pm Pacific).

## 1. Reigan's steps (about 15 minutes, you type all passwords)

1. **Make a free Atlassian developer site.** Open http://go.atlassian.com/cloud-dev and sign up with your email. Name the site something like `dolen-nova`. You get free Jira and Confluence.
   Video: https://www.youtube.com/results?search_query=atlassian+forge+getting+started+developer+site
2. **Make a Jira project for the calls.** In Jira: Projects > Create project > Kanban > Team-managed. Name it `Nova Calls` and set the key to **NOVA**.
   Video: https://www.youtube.com/results?search_query=jira+create+kanban+project+team+managed
3. **Make an API token.** Open https://id.atlassian.com/manage-profile/security/api-tokens, click Create API token, name it `forge`, then copy it.
   Video: https://www.youtube.com/results?search_query=atlassian+api+token+create
4. **Log the Forge tool in.** Once the Forge CLI is installed, run this in PowerShell, then type your email and paste the token:
   ```powershell
   forge login
   ```
5. Tell Claude "logged in". Claude registers, deploys and installs the app, then makes the test ticket.
6. **Judges' install link.** Open https://developer.atlassian.com/console/myapps/ > Nova for Jira > Distribution > Edit, and turn sharing on. Copy the install link into Devpost.
   Video: https://www.youtube.com/results?search_query=forge+app+distribution+share+install+link

## 2. Devpost text

**Name:** Nova for Jira

**Tagline:** Every call your AI receptionist answers lands in Jira, sorted by urgency, ready to ask Rovo about.

**Category:** Apps for Specialized Industries (trades). Bonus prizes: Rovo agent, and a Forge app with an MCP server.

**Inspiration.** Small trades businesses (decks, fences, plumbing, heating) lose jobs because the owner is on a roof when the phone rings. Nova, our AI phone receptionist, already answers those calls and books estimates. But the calls ended up as text messages that got buried. A gas smell at 7 am and a spring fence quote looked the same.

**What it does.** Every call Nova finishes becomes a Jira ticket with the caller's name and number, what they need, and any booked time. Each ticket is scored for urgency: gas or CO, fire or sparks, flooding, no heat in winter and injuries are Urgent (Highest priority, `urgent` label). Leaks and broken things are High. The rest are Normal. A panel on each ticket shows the call at a glance. The **Nova Call Desk** Rovo agent answers "what calls came in today?", "which are urgent?" and "who still needs a call back this week?", and it marks calls as called back when you tell it.

**How we built it.** Forge, all on Atlassian's platform:
- a `webtrigger` that takes each finished call (shared secret), creates the issue through the Jira REST API, and stores the structured call as an issue property
- a UI Kit `jira:issuePanel` that reads that property
- a `rovo:agent` with two `action`s: `get-calls` (JQL over `nova-call` issues) and `mark-called-back` (comment + label)
- the same two actions exposed as a `rovo:mcp` server, so any MCP client can ask about calls

Nova runs on Twilio ConversationRelay. A small bridge reads Nova's call log (read-only) and posts each new call to the web trigger.

**Challenges.** Keeping the live phone line untouched: the bridge only reads Nova's files. Some Jira project types hide the priority field, so the app retries without it rather than lose a call. We also kept urgency rules plain and visible, so staff can see *why* a call was flagged.

**What's next.** Jira Service Management queues and SLAs for urgent calls, a Confluence daily call report, and two-way sync, so "called back" in Jira tells Nova on the caller's next call.

**Testing instructions for judges (about 2 minutes, no phone line needed):**
1. Open the installation link and install Nova for Jira on your Jira site.
2. Open any Jira software project (or create a Kanban project). In the project's tabs, open **Nova calls**.
3. Press **Send a test call** a few times. Each press makes a realistic sample call (gas smell, burst pipe, fence quote, leaking deck, stain question) as a work item. Urgent ones go to the top with Highest priority and an `urgent` label.
4. Open a ticket, click the apps icon next to its title, then **Nova call** to see the call panel.
5. Open **Ask Rovo**, switch the agent to **Nova Call Desk**, and ask "Which calls are urgent?" Then say "I called NOVA-1 back" (use your own ticket key) and confirm.
6. The same two actions are exposed as Rovo MCP tools (`get-calls`, `mark-called-back`) through the `rovo:mcp` module.

In production, the read-only bridge (`bridge/bridge.js`) posts each real call that Nova answers to the app's web trigger. See the README.

**Built with:** Atlassian Forge, Jira, Rovo, UI Kit, Node.js, Twilio ConversationRelay.

## 3. Video shot list (under 5 min, film with the Twilio video)

| Time | Shot | Say |
|---|---|---|
| 0:00-0:20 | You on camera, or the phone | "Trades owners miss calls on the job. Nova answers them. Now every call lands in Jira." |
| 0:20-1:20 | Screen + speaker: call 587-847-5430, say you smell gas by the furnace, book a callback | (let the call play) |
| 1:20-2:00 | Jira board: the new ticket appears, URGENT, Highest priority | "Seconds later: a ticket. Gas smell, so it's flagged urgent." |
| 2:00-2:40 | Open the ticket: the Nova call panel | "Name, number, booked time, and why it's urgent." |
| 2:40-3:40 | Rovo chat: "What calls came in today?", then "Which are urgent?", then "I called NOVA-1 back" | "Staff just ask." |
| 3:40-4:20 | manifest.yml on screen: web trigger, issue panel, Rovo agent, MCP server | "All Forge: web trigger, UI Kit panel, a Rovo agent, and the same actions as an MCP server." |
| 4:20-4:45 | You | "Nova for Jira: no call lost, the urgent ones first." |

Tip: before filming, run `node bridge/bridge.js --demo` twice to put a couple of example tickets on the board. Upload to YouTube as **Public** (the rules say public; unlisted is not enough), then paste the link in Devpost.

**Video rules (from the official rules):** one video, under 5 minutes (judges stop at 5:00); show the app actually working in Jira; English; no copyrighted music and no other companies' logos (say "Twilio" if you like, but don't show logos); point out the bonus-prize parts (Rovo agent, MCP server).

**Judges score 5 things equally:** working non-trivial tech, complete product feel, real problem for a real audience, new idea, and a clear video. So the video must say who it's for (trades owners who miss calls), show it working end to end, and show it's more than one hard-coded path.

## 4. Where things are (Dec 17)

- Demo site with Rovo: https://one-atlas-tlrp.atlassian.net (free, expires about Mar 17, 2027). Backup site: dolen-nova.atlassian.net (no Rovo).
- **Judges' install link:** https://developer.atlassian.com/console/myapps/f5445323-1ed2-4d98-8eaf-1162f3f571fb/manage/distribution > Installation link > copy icon. Paste it into Devpost.
- Repo: https://github.com/Sinbad420/nova-jira (private until Reigan OKs public; the privacy/terms links need it public).
- Film from the demo site: the board, a ticket, Apps icon > Nova call, then Ask Rovo > switch agent > Nova Call Desk.
