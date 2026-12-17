# Nova for Jira

Every phone call that **Nova**, an AI phone receptionist for trades businesses, answers becomes a Jira ticket. The ticket holds the caller's name and number, what they need, how urgent it is (a gas smell is urgent, a spring fence quote is not), and any time Nova booked. Staff ask the **Nova Call Desk** Rovo agent things like *"what calls came in today?"* or *"which ones are urgent?"*.

Built on Atlassian Forge for Codegeist 2026.

## How it works

```mermaid
flowchart LR
  P[Caller] -->|phone| N[Nova AI receptionist]
  N -->|call log| B[bridge.js, read-only]
  B -->|POST + secret| W[Forge web trigger]
  W -->|create issue + call property| J[Jira]
  J --> I[Issue panel: Nova call]
  J --> R[Rovo agent: Nova Call Desk]
  J --> M[Rovo MCP server: Nova calls]
```

| Forge module | What it does |
|---|---|
| `webtrigger` | Takes one finished call, scores urgency, creates the issue (priority, labels `nova-call` / `urgent` / `booked`) and saves the call as an issue property |
| `jira:projectPage` (UI Kit) | **Nova calls** tab: this week's calls, urgent first, plus a **Send a test call** button so anyone can try it without a phone line |
| `jira:issuePanel` (UI Kit) | Shows the caller, phone, urgency badge, booked time and summary on the ticket |
| `rovo:agent` | Nova Call Desk: answers "what came in today", "which are urgent", marks calls as called back |
| `action` x2 | `get-calls` (JQL over `nova-call` issues) and `mark-called-back` (comment + label) |
| `rovo:mcp` | Exposes the same two actions as an MCP server |

The bridge only **reads** Nova's call files and never changes Nova.

## Run it

```
npm install
forge register
forge variables set --encrypt NOVA_SECRET <long random string>
forge variables set NOVA_PROJECT NOVA
forge deploy
forge install --site <your-site>.atlassian.net --product jira
forge webtrigger    # copy the URL into bridge/.env as NOVA_JIRA_URL, plus the same NOVA_SECRET
node bridge/bridge.js --demo   # makes one test ticket
node bridge/bridge.js          # watches for real calls
```

`npm test` checks the urgency rules and the call-to-booking matching.

## License

MIT
