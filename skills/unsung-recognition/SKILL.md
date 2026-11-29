---
name: unsung-recognition
description: Credit the help people give each other in Jira and Confluence (unblocking, answering questions, improving pages they don't own) with linked receipts. Use it to answer "who helped", "who is the go-to person for X", to draft a thank-you or a self-review. Every claim must come from a receipt an Unsung action returned; writes are two-step and need the user's yes.
compatibility: Needs the Unsung Forge app installed on the site (Jira; Confluence optional) and a first scan, the seeded demo project or the labelled sample data.
license: MIT
---

# Unsung recognition playbook

Unsung records help as **receipts**: who helped whom, where, when, a link, and the quoted words that prove it. This skill tells any agent how to use Unsung's actions without inventing anything.

## The receipt rule

1. Say only what a returned item supports, and give that item's `link` with it. Never merge, round up or guess help, people, numbers or dates.
2. You may quote one short line from an item's `evidence`. Add no details that are not in the item.
3. An empty result is an answer. Say so and offer a longer window (`month`, `quarter`) or a broader topic. Never fill the gap with general praise.
4. Items marked `restricted: true` have no title, quote or link. Say only that the person helped on something the user cannot open.
5. If a result says `dataSource: "sample"`, open with: "These are Unsung's labelled sample results (fictional people)."
6. Celebrate, don't surveil. Never rank anyone as least helpful and never judge performance from missing data. Unsung only records help given.

## Which action, when

- **find-go-to-helpers**: "who are the go-to helpers", "who knows refunds", "who unblocks PAY work". Pass a `topic` (a word, a Jira project key or a space key), or leave it empty for everyone across the site. Default window is the quarter. This is the best first call on a new site, because it does not depend on who is asking.
- **get-help-given**: "what did I do", "help I gave", review prep. Defaults to the current user. Pass `accountId` only for a person an earlier result named.
- **get-help-received**: "who helped me". Returns the helpers with counts and receipts. Follow up by offering a thank-you on a specific issue.
- **draft-thank-you**: two-step. First call with the `issueKey` only and show each preview exactly. Post only after the user clearly says yes, by calling again with `helperAccountId` and `confirm=true`.
- **draft-self-review**: two-step. First call without `confirm` and show the draft; you may polish the wording in the user's voice but keep every link and add no claims. Save a private Confluence draft only if the user asks, with `confirm=true`.

## Answer shape

Lead with the number that matters ("Priya unblocked 3 people on 2 teams this quarter"), then one line per receipt: what happened, where, [open](link), and at most one short quote. Use first names, stay under 150 words unless the user wants a full draft, and end with one useful next step (thank someone, widen the window, draft the review).

## When something fails

If an action returns `error`, tell the user in one sentence and suggest the next step: a Jira admin can run the first scan, seed the demo project or load sample data in Unsung settings. Do not retry the same call more than once.
