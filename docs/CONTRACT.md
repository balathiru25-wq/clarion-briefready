# BriefReady Data Contract & Agent Rules

BriefReady by Team Clarion.
Governing principle: **AI PROPOSES, CODE CHECKS, A PERSON APPROVES.**

The language model never writes to project state directly. It returns an `AgentProposal`; deterministic TypeScript validates every rule; only valid changes are applied.

---

## 3. Data Contract

Field names in this contract are fixed and must not be renamed.

### Enums & Union Types

- `SiteType`: `ecommerce` | `restaurant` | `healthcare` | `education` | `portfolio` | `realestate` | `fitness` | `travel` | `business` | `events` | `other`
- `Category`: `goal` | `pages` | `feature` | `content` | `design` | `payment` | `operations` | `timeline` | `budget` | `technical`
- `Status`: `confirmed` | `unclear` | `missing` | `suggested` | `deferred` | `rejected`
- `Importance`: `blocker` | `important` | `nice`
- `SourceKind`: `client_quote` | `client_choice` | `client_text` | `ai_accepted` | `none`
- `Scope`: `original` | `added`
- `CardKind`: `question` | `suggestion` | `conflict`
- `CardSelect`: `one` | `many`
- `CardStatus`: `open` | `answered` | `superseded`
- `ConflictStatus`: `open` | `resolved`
- `MessageRole`: `client` | `agent` | `system`
- `LogDecision`: `ask` | `suggest` | `resolve_conflict` | `finish` | `blocked` | `fallback`
- `ApprovalRole`: `client` | `freelancer`
- `ProjectPhase`: `gathering` | `review` | `approved`
- `ProjectMode`: `ai` | `basic`
- `ProposalMove`: `ask` | `suggest` | `resolve_conflict` | `finish`

### Core Entities

#### `Requirement`
```ts
{
  id: string;
  topic: string;              // stable kebab-case key, e.g. "ordering-method"; appears once per project
  title: string;
  value: string | null;
  category: Category;
  status: Status;             // missing = open decision needed; deferred = "To be confirmed"
  importance: Importance;
  source: {
    kind: SourceKind;
    quote: string | null;
    messageId: string | null;
  };
  dependsOn: string[];        // other topic keys
  scope: Scope;               // "original" | "added"
  turn: number;
}
```

#### `Card`
```ts
{
  id: string;
  kind: CardKind;             // "question" | "suggestion" | "conflict"
  topic: string;
  title: string;
  category: Category;
  prompt: string;
  why: string;
  risk: string;               // one sentence naming the worst reasonable misreading if nobody asks
  select: CardSelect;         // "one" | "many"
  options: {
    label: string;
    explain: string;
    consequence: string;
  }[];
  dependsOn: string[];
  status: CardStatus;         // "open" | "answered" | "superseded"
  answer: CardAnswer | null;
}
```

#### `Conflict`
```ts
{
  id: string;
  topicA: string;
  topicB: string | null;
  valueA: string;
  valueB: string;
  explanation: string;
  status: ConflictStatus;     // "open" | "resolved"
}
```

#### `Message`
```ts
{
  id: string;
  role: MessageRole;          // "client" | "agent" | "system"
  text: string;
  cardId: string | null;
  at: string;                 // ISO timestamp
}
```

#### `LogEntry`
```ts
{
  id: string;
  turn: number;
  event: string;
  observed: string;
  decision: LogDecision;      // "ask" | "suggest" | "resolve_conflict" | "finish" | "blocked" | "fallback"
  reason: string;
  at: string;                 // ISO timestamp
}
```

#### `Approval`
```ts
{
  version: number;
  approvedBy: string;
  role: ApprovalRole;         // "client" | "freelancer"
  at: string;                 // ISO timestamp
  snapshot: ProjectSnapshot;  // frozen brief snapshot
}
```

#### `Project`
```ts
{
  id: string;
  schemaVersion: 1;
  title: string;
  siteType: SiteType;
  messages: Message[];
  requirements: Requirement[];
  cards: Card[];
  conflicts: Conflict[];
  rejectedTopics: string[];
  log: LogEntry[];
  approvals: Approval[];
  phase: ProjectPhase;        // "gathering" | "review" | "approved"
  revision: number;
  mode: ProjectMode;          // "ai" | "basic"
  pendingEvent: AgentEvent | null;
  createdAt: string;
  updatedAt: string;
}
```

#### `AgentProposal`
Every field is always present. When `move` is `finish` or `resolve_conflict`, `card` has empty strings and empty arrays; deterministic code builds conflict cards directly from the conflict record.

```ts
{
  projectTitle: string;
  siteType: SiteType;
  reply: string;
  found: {
    topic: string;
    title: string;
    value: string;
    category: Category;
    status: "confirmed" | "unclear";
    quote: string;
    dependsOn: string[];
  }[];
  gaps: {
    topic: string;
    title: string;
    category: Category;
    importance: Importance;
    dependsOn: string[];
  }[];
  conflicts: {
    topicA: string;
    topicB: string;
    explanation: string;
  }[];
  move: "ask" | "suggest" | "resolve_conflict" | "finish";
  moveReason: string;
  card: {
    topic: string;
    title: string;
    category: Category;
    prompt: string;
    why: string;
    risk: string;
    select: "one" | "many";
    options: {
      label: string;
      explain: string;
      consequence: string;
    }[];
    dependsOn: string[];
  };
}
```

#### Events That Wake the Agent
- `request.submitted`
- `question.answered`
- `message.sent`
- `answer.edited`
- `suggestion.decided`
- `conflict.resolved`

---

## 4. Agent Loop

On every event the server runs:
`OBSERVE state -> PRIORITISE open decisions -> DECIDE a move -> VALIDATE in code -> ACT with one card -> wait for the next event.`

### API Endpoints
- `POST /api/agent/turn`
  - Request: `{ projectId, revision, event, state }`
  - Response: `{ revision, mode, proposal, blocked: string[], log: LogEntry[] }`
  - Stateless: the client sends compact project state on every call.
- `POST /api/agent/brief`
  - Request: `{ state }`
  - Response: `{ overview: string, deliverables: { text: string, topics: string[] }[], acceptance: { text: string, topics: string[] }[] }`
- `GET /api/health`
  - Response: `{ ok: boolean, aiConfigured: boolean }` (never returns the API key)

### Turn Lifecycle
1. Client applies the user action locally first so the live brief updates immediately before any network request.
2. Server makes one Gemini call returning an `AgentProposal`.
3. Server parses the response with Zod and runs `/shared/engine/validate.ts`.
4. If any hard rule fails, server sends the exact violations back to Gemini once for repair.
5. If repair still fails, or on timeout, quota, or network error, the rule-based engine produces a proposal of the same shape and the same validator checks it.
6. Client verifies `projectId` and `revision` match, applies the valid proposal through the reducer, and increments `revision`.

---

## 5. Hard Rules (Enforced in Code)

- **R1 Evidence**: Every `found` item needs a `quote` that exists in a client message (ignoring case, whitespace, and quote style). No match means it is dropped and logged.
- **R2 Confirmation Authority**: A requirement becomes `confirmed` only from the client's own words, a chosen option, typed text, or an accepted suggestion.
- **R3 One Open Card & Options**: At most one open card at a time. A `question` card has 3 to 5 distinct options. Code always appends `"Something else"` (free text) and `"I'm not sure"` after them.
- **R4 No Redundant Asks**: Never ask about a topic that is already `confirmed`, `deferred`, or `rejected`.
- **R5 Gaps Before Extras**: No `suggestion` while a `blocker` is `missing` or a `conflict` is `open`. At most 3 suggestions per project. Stop suggesting after 3 rejections in a row. A rejected topic never returns.
- **R6 Scope Tracking**: Accepted suggestions and new features added in a later free message get `scope: "added"`. Answers to the agent's own questions stay `scope: "original"`.
- **R7 Dependency Editing**: Editing an answer removes requirements that depend on it, directly or indirectly. Dependent requirements carrying the client's own quote become `unclear` instead of being removed. Cycles in `dependsOn` must not cause an infinite loop.
- **R8 Completion Gate**: `finish` is allowed only when no `blocker` is `missing`, no `conflict` is `open`, and `goal`, `feature`, `content`, and `timeline` each have at least one settled (`confirmed`) or `deferred` item. After 12 questions, force `finish` and list remaining open items as `"To be confirmed"`.
- **R9 Human Approval**: Approval is strictly a human action. The agent can never approve.
- **R10 Revision Guard**: Any agent reply whose `projectId` or `revision` is out of date is discarded.
