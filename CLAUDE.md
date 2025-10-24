# ADK Bot Project Reference

This bot is built with the Botpress Agent Development Kit (ADK) - a convention-based framework where file structure maps to bot behavior.

## Critical Rules

1. **Always use `bun` for package management** - Never use `npm` or `yarn`
   ```bash
   bun install           # NOT npm install
   bun add [package]     # NOT npm install [package]
   bun remove [package]  # NOT npm uninstall
   bun run [script]      # NOT npm run
   ```
2. **Always import from `@botpress/runtime`** - Never from `@botpress/sdk` or `zod` directly
3. **Use static imports** - Avoid `await import()` unless loading user-defined files
4. **One export per file** - Actions, Tools, Workflows, Conversations should be the default export or named export
5. **File location = behavior** - Files in `src/actions/` become callable actions automatically

## Project Structure

```
src/
├── actions/         # Strongly-typed functions → auto-registered as bot actions
├── tools/           # LLM-callable tools → available to AI via execute()
├── workflows/       # Long-running processes → resumable, scheduled, or triggered
├── conversations/   # Message handlers → routes by channel
├── tables/          # Database schemas → auto-created tables with search
├── triggers/        # Event handlers → subscribe to integration/bot events
├── knowledge/       # RAG files → .md, .pdf indexed for semantic search
└── assets/          # Static files
```

## Core Primitives

All primitives imported from `@botpress/runtime`:

```typescript
import {
  Action,
  Autonomous,
  Workflow,
  Conversation,
  Table,
  Trigger,
  Knowledge,
  DataSource,
  z
} from "@botpress/runtime";
```

### Action
**Purpose**: Internal functions with validation
**File location**: `src/actions/*.ts`

```typescript
export const myAction = new Action({
  name: "myAction",
  input: z.object({ userId: z.string() }),
  output: z.object({ data: z.string() }),
  cached: true, // Optional: enable caching
  async handler(input) {
    // Access input.userId, not destructured
    return { data: "result" };
  },
});
```

**Important**: Actions use `async handler(input)` method syntax, NOT arrow functions.

### Tool
**Purpose**: LLM-callable functions
**File location**: `src/tools/*.ts`

```typescript
export const myTool = new Autonomous.Tool({
  name: "searchDocs",
  description: "Search documentation", // Used by LLM
  confirm: true, // Optional: require user confirmation
  input: z.object({ query: z.string() }),
  output: z.string(),
  handler: async ({ query }) => {
    // Tools CAN destructure input directly
    return "results";
  },
});
```

**Important**: Tools use arrow functions with destructuring: `handler: async ({ query }) =>`

**Converting Actions to Tools**:
```typescript
// actions.myAction becomes a tool
actions.myAction.asTool()
```

### Workflow
**Purpose**: Multi-step, resumable processes
**File location**: `src/workflows/*.ts`

```typescript
export const MyWorkflow = new Workflow({
  name: "myWorkflow",
  schedule: "0 9 * * *", // Optional: cron schedule
  timeout: "5m", // Optional: max execution time
  state: z.object({ step: z.number().default(0) }), // Persistent state
  input: z.object({ data: z.string() }),
  output: z.object({ result: z.boolean() }),
  handler: async ({ input, step }) => {
    // Each step persists automatically
    const data = await step("fetchData", async () => {
      return fetchSomething();
    });

    await step.sleep("wait", 5000); // Sleep in ms

    const processed = await step("process", async () => {
      return process(data);
    }, { maxAttempts: 3 }); // Retry config

    return { result: true };
  },
});
```

**Workflow operations**:
```typescript
// Start/get workflow instance
await MyWorkflow.getOrCreate({ input: { data: "x" } });
await MyWorkflow.create({ input: { data: "x" } });

// Access workflow state
this.state.step = 1; // Modify workflow state
```

### Conversation
**Purpose**: Handle messages per channel
**File location**: `src/conversations/*.ts`

```typescript
export const Chat = new Conversation({
  channel: "chat.channel", // Required: channel ID
  state: z.object({ count: z.number().default(0) }), // Per-conversation state

  async handler({ message, execute, type, event, request }) {
    // Access conversation state
    this.state.count += 1;

    // Send messages
    await this.send({
      type: "text",
      payload: { text: "Hello" },
    });

    // AI-powered execution
    await execute({
      instructions: "You are a helpful assistant",
      knowledge: [MyKnowledgeBase], // Optional: RAG sources
      tools: [myTool, actions.myAction.asTool()], // Optional: tools
      hooks: {
        onTrace: ({ trace }) => console.log(trace),
        onIterationEnd: async (iteration) => {
          if (iteration.isFailed()) {
            console.log(iteration.error);
          }
        },
      },
    });
  },
});
```

**Common channel IDs**:
- `chat.channel` - Botpress chat
- `slack.dm` - Slack DM
- `slack.channel` - Slack channel
- `webchat.channel` - Webchat

**Handler props**:
- `message` - Incoming message object
- `type` - Event type (message, workflow_request, etc.)
- `event` - Raw event
- `execute` - AI execution function
- `this.state` - Conversation state
- `this.send()` - Send message

### Table
**Purpose**: Structured data storage
**File location**: `src/tables/*.ts`

```typescript
export const MyTable = new Table({
  name: "myTable",
  description: "Table description",
  columns: {
    id: z.string(),
    name: z.string(),
    content: {
      schema: z.string(),
      searchable: true, // Enable semantic search on this column
    },
    metadata: z.object({}).passthrough(), // Flexible object
    createdAt: z.date(),
  },
  factor: 20, // Optional: search optimization factor
});
```

**Table operations**:
```typescript
// Create rows
await MyTable.createRows({
  rows: [{ id: "1", name: "John", content: "...", createdAt: new Date() }]
});

// Upsert (insert or update)
await MyTable.upsertRows({
  rows: [{ id: "1", name: "Jane" }],
  keyColumn: "id", // Column to match on
});

// Find rows
const { rows } = await MyTable.findRows({
  where: { id: "1" },
  orderBy: "createdAt",
  orderDirection: "desc",
  limit: 10,
});

// Search (semantic search on searchable columns)
const { rows } = await MyTable.searchRows({
  query: "search query",
  limit: 5,
});

// Delete rows
await MyTable.deleteRows({ id: "1" });
```

### Trigger
**Purpose**: React to events
**File location**: `src/triggers/*.ts`

```typescript
export default new Trigger({
  name: "myTrigger",
  description: "Trigger description",
  events: ["user.created", "integration:eventName"], // Event names
  handler: async ({ event }) => {
    console.log(event.type, event.payload);

    // Start workflows, update tables, etc.
    await MyWorkflow.create({ input: { data: event.payload.id } });
  },
});
```

**Event patterns**:
- Bot events: `user.created`, `conversation.started`, `message.created`
- Integration events: `integrationName:eventName` (e.g., `linear:issueCreated`)

### Knowledge Base
**Purpose**: RAG (Retrieval Augmented Generation)
**File location**: `src/knowledge/*.ts`

```typescript
import { Knowledge, DataSource } from "@botpress/runtime";

// Data source types:

// 1. Local files (dev only)
const docsSource = DataSource.Directory.fromPath("src/knowledge", {
  id: "docs",
  filter: (path) => path.endsWith(".md") || path.endsWith(".pdf"),
});

// 2. Website crawling
const websiteSource = DataSource.Website.fromSitemap(
  "https://example.com/sitemap.xml",
  {
    maxPages: 500,
    maxDepth: 3,
    filter: (context) => !context.url.includes("/archive/"),
  }
);

// 3. Direct URLs
const urlsSource = DataSource.Website.fromUrls([
  "https://example.com/page1",
  "https://example.com/page2",
]);

// 4. Table-based
const tableSource = DataSource.Table.fromTable(MyTable, {
  id: "table_kb",
  transform: ({ row }) => `${row.name}\n\n${row.content}`,
});

// Create knowledge base
export const MyKnowledgeBase = new Knowledge({
  name: "myKB",
  description: "KB description",
  sources: [docsSource, websiteSource, tableSource],
});
```

**Knowledge base operations**:
```typescript
// Manual refresh (checks changed files via SHA256)
await MyKnowledgeBase.refresh();
await MyKnowledgeBase.refresh({ force: true }); // Force full re-index

// Refresh specific source
await MyKnowledgeBase.refreshSource("docs");
```

**Important**: Knowledge bases don't auto-refresh. Trigger manually via conversation handlers or scheduled workflows.

## Configuration

### agent.config.ts

```typescript
import { defineConfig, z } from "@botpress/runtime";

export default defineConfig({
  name: "bot-name",
  description: "Bot description",

  defaultModels: {
    autonomous: "openai:gpt-4o", // Model for execute()
    zai: "openai:gpt-4o-mini",   // Model for AI operations
  },

  user: {
    state: z.object({
      // Per-user state schema
      preferredLanguage: z.string().default("en"),
    }),
  },

  bot: {
    state: z.object({
      // Global bot state schema
      version: z.number().default(1),
    }),
  },
});
```

**Accessing state**:
```typescript
import { bot, user } from "@botpress/runtime";

// In handlers
bot.state.version = 2;
user.state.preferredLanguage = "fr";
```

### dependencies.json

```json
{
  "integrations": {
    "slack": {
      "version": "slack@2.5.5",
      "enabled": true,
      "config": {
        "botToken": "xoxb-..."
      }
    },
    "linear": {
      "version": "agi/linear@2.0.0",
      "enabled": true,
      "configurationType": "apiKey",
      "config": {
        "apiKey": "lin_api_..."
      }
    }
  }
}
```

## Context Access

Available imports from `@botpress/runtime`:

```typescript
import { context, actions, bot, user } from "@botpress/runtime";

// Get client
const client = context.get("client");

// Call integration actions
await actions.slack.sendMessage({ channel: "...", text: "..." });
await actions.linear.issueList({ nextToken: undefined });

// Access bot/user state
bot.state.version;
user.state.preferredLanguage;

// Citations (for RAG)
const citations = context.get("citations");
const { tag } = citations.registerSource({ url: "...", title: "..." });
```

## Common Patterns

### RAG with Citations
```typescript
import { ThinkSignal } from "llmz";

const citations = context.get("citations");
const { tag: example } = citations.registerSource({});

// Search knowledge
const { passages } = await client.searchFiles({
  query: "search query",
  tags: { type: "knowledge", kb: ["myKB"] },
});

// Build response with citations
let message = ["Search results:"];
for (const p of passages) {
  const { tag } = citations.registerSource({ file: p.file.key });
  message.push(`<${tag} file="${p.file.key}">`);
  message.push(`**${p.file.tags.title}**`);
  message.push(p.content);
  message.push(`</${tag}>`);
}

// Return to LLM
throw new ThinkSignal(
  `Add citations inline (eg: "Answer${example}")`,
  message.join("\n")
);
```

### Workflow State Management
```typescript
export const MyWorkflow = new Workflow({
  name: "myWorkflow",
  state: z.object({
    currentStep: z.number().default(0),
    data: z.string().optional(),
  }),
  handler: async ({ input, step }) => {
    // Access/modify state
    this.state.currentStep = 1;
    this.state.data = "stored data";

    // State persists across steps
    await step("step1", async () => {
      this.state.currentStep = 2;
    });
  },
});
```

### Conditional Conversation Logic
```typescript
export const Chat = new Conversation({
  channel: "chat.channel",
  async handler({ message, execute, type, event }) {
    // Command handling
    if (message?.type === "text") {
      const text = message.payload.text;

      if (text.startsWith("/refresh")) {
        await MyKB.refresh();
        await this.send({ type: "text", payload: { text: "Refreshed!" } });
        return;
      }

      if (text.startsWith("/workflow")) {
        await MyWorkflow.getOrCreate({ input: { data: text } });
        return;
      }
    }

    // Workflow data request
    if (type === "workflow_request") {
      await request.workflow.provide("dataKey", { data: "value" });
      return;
    }

    // Default AI execution
    await execute({
      instructions: "...",
      tools: [...],
    });
  },
});
```

## Common Mistakes

❌ **Wrong import**:
```typescript
import { z } from "zod"; // Wrong
import { Action } from "@botpress/sdk"; // Wrong
```

✅ **Correct import**:
```typescript
import { z, Action, Autonomous } from "@botpress/runtime";
```

❌ **Dynamic import**:
```typescript
const { myAction } = await import("./actions/myAction"); // Avoid
```

✅ **Static import**:
```typescript
import { myAction } from "./actions/myAction";
```

❌ **Wrong Action handler syntax**:
```typescript
export const myAction = new Action({
  handler: async ({ userId }) => { ... } // Wrong - arrow function
});
```

✅ **Correct Action handler**:
```typescript
export const myAction = new Action({
  async handler(input) {
    // Use input.userId
  }
});
```

❌ **Forgetting async on step**:
```typescript
const result = step("name", () => { return data }); // Missing async
```

✅ **Correct step usage**:
```typescript
const result = await step("name", async () => { return data });
```

❌ **Wrong table column syntax**:
```typescript
columns: {
  searchableField: z.string().searchable() // Wrong
}
```

✅ **Correct searchable column**:
```typescript
columns: {
  searchableField: {
    schema: z.string(),
    searchable: true,
  }
}
```

## File Naming Conventions

- **Actions**: `myAction.ts`, `fetchUser.ts` (camelCase)
- **Tools**: `searchDocs.ts`, `createTicket.ts` (camelCase)
- **Workflows**: `syncData.ts`, `onboardUser.ts` (camelCase)
- **Tables**: `Users.ts`, `Orders.ts` (PascalCase)
- **Conversations**: `chat.ts`, `slack.ts` (lowercase)
- **Triggers**: `linear.ts`, `userCreated.ts` (lowercase)

Export names should match the primitive type:
- Action: `myAction = new Action(...)`
- Workflow: `MyWorkflow = new Workflow(...)`
- Table: `UsersTable = new Table(...)`
- Conversation: `Chat = new Conversation(...)`
