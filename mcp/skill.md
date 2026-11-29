---
name: unsung
description: Look up the help people gave each other in Jira and Confluence (unblocking, answering questions, improving docs they don't own) with quoted receipts, through the Unsung MCP tools on the Atlassian MCP server.
---

# Unsung skill

Use this skill when the user wants to recognise or recall "glue work": writing a self-review, thanking
teammates, preparing a 1:1, or finding who usually helps with a topic.

## Tools (Atlassian MCP server, provided by the Unsung Forge app)

| Tool | Use it for | Inputs |
|---|---|---|
| `get-help-given` | "What did I help with this quarter?" | `accountId` (optional, default: me), `window`: `sprint` \| `month` \| `quarter` |
| `get-help-received` | "Who helped me this sprint?" | `accountId` (optional), `window` |
| `find-go-to-helpers` | "Who unblocks payments work?" | `topic` (word, Jira project key or space key), `window` |

Every event comes back with `what`, `when`, `link`, `evidence` (quotes labelled `context`, `help`,
`ack`, `outcome`), `facts` and `confidence`.

## Rules

1. Only cite events the tools return. Never invent or embellish help.
2. Always include the link for each item you mention.
3. Never rank people from least to most helpful or describe anyone as unhelpful.
4. Restricted events have no details; say only that the person helped on something the user can't open.

## Example

> **User:** Draft the "helping others" section of my review.
>
> Call `get-help-given` with `window: quarter`, group the events by kind (unblocking, answering,
> docs, cross-team, new joiners), and write 3–6 bullets in the first person, each ending with its link.
