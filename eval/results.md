Unsung precision eval: 63 labelled cases (35 with real help, 28 traps), default settings.

| Signal | Precision | Recall | TP | FP | FN |
|---|---|---|---|---|---|
| Unblocked | 0.92 | 0.86 | 12 | 1 | 2 |
| Answered | 0.94 | 0.80 | 16 | 1 | 4 |
| Cared for docs | 1.00 | 1.00 | 7 | 0 | 0 |
| New joiner (tag) | 0.94 | 0.88 | 15 | 1 | 2 |
| Cross-team (tag) | 0.96 | 0.86 | 25 | 1 | 4 |
| All credits | 0.95 | 0.85 | 35 | 2 | 6 |

Traps that earned any credit: 2 of 28.

Errors (case · false positives · missed):
- J11: Help that lands after the 48 h window: the fix comment is 3 days before the unblock. A fair reader still calls it help. · missed unblock:theo→nadia
- J12: Helper is the reporter, not the assignee: Sofia reported it, Kai owns it, Sofia supplies the missing log line that unblocks Kai. · missed unblock:sofia→kai
- J14 (trap): TRAP: someone else says they are blocked too; the vendor fixed it. · FP unblock:rina→sofia
- J26: Answer with a link and no thanks: a short but complete pointer. · missed answer:kai→sofia
- J27: Two questions in one thread, each answered by a different person and acknowledged. · missed answer:omar→theo
- J32: A good answer from a peer on the same team, no ack. · missed answer:omar→jun
- J43 (trap): TRAP: question, then the asker is thanked for raising it (thanks flows the wrong way). · FP answer:theo→rina
- J57: Four genuine answers from the same person to the same asker on one day (the engine keeps at most three per pair per day, by design). · missed answer:sofia→rina
