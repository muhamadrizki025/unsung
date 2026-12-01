Unsung precision eval: 63 labelled cases (35 with real help, 28 traps), default settings.

| Signal | Precision | Recall | TP | FP | FN |
|---|---|---|---|---|---|
| Unblocked | 1.00 | 0.86 | 12 | 0 | 2 |
| Answered | 1.00 | 0.80 | 16 | 0 | 4 |
| Cared for docs | 1.00 | 1.00 | 7 | 0 | 0 |
| New joiner (tag) | 1.00 | 0.88 | 15 | 0 | 2 |
| Cross-team (tag) | 1.00 | 0.86 | 25 | 0 | 4 |
| All credits | 1.00 | 0.85 | 35 | 0 | 6 |

Traps that earned any credit: 0 of 28.

Errors (case · false positives · missed):
- J11: Help that lands after the 48 h window: the fix comment is 3 days before the unblock. A fair reader still calls it help. · missed unblock:theo→nadia
- J12: Helper is the reporter, not the assignee: Sofia reported it, Kai owns it, Sofia supplies the missing log line that unblocks Kai. · missed unblock:sofia→kai
- J26: Answer with a link and no thanks: a short but complete pointer. · missed answer:kai→sofia
- J27: Two questions in one thread, each answered by a different person and acknowledged. · missed answer:omar→theo
- J32: A good answer from a peer on the same team, no ack. · missed answer:omar→jun
- J57: Four genuine answers from the same person to the same asker on one day (the engine keeps at most three per pair per day, by design). · missed answer:sofia→rina

---

## Synthetic scale set, DEV split (seed 20261201; errors shown, used to find bugs)

400 threads: 211 with real help (223 credits expected), 189 noise-only.

| Signal | Precision | Recall | TP | FP | FN |
|---|---|---|---|---|---|
| Unblocked | 1.00 | 0.83 | 86 | 0 | 17 |
| Answered | 1.00 | 0.84 | 77 | 0 | 15 |
| Cared for docs | 1.00 | 1.00 | 28 | 0 | 0 |
| New joiner (tag) | 1.00 | 0.84 | 51 | 0 | 10 |
| Cross-team (tag) | 1.00 | 0.86 | 184 | 0 | 30 |
| All credits | 1.00 | 0.86 | 191 | 0 | 32 |

False credits on noise-only threads: **0** credits on 0 of 189 threads.

| Scenario | Threads | Noise? | Expected credits | False credits | Missed |
|---|---|---|---|---|---|
| answer | 51 |  | 51 | 0 | 14 |
| answerConf | 29 |  | 29 | 0 | 0 |
| answerShort | 12 |  | 12 | 0 | 1 |
| doc | 28 |  | 28 | 0 | 0 |
| lateHelp | 7 |  | 7 | 0 | 7 |
| reporterHelp | 10 |  | 10 | 0 | 10 |
| unblock | 62 |  | 62 | 0 | 0 |
| unblock2 | 12 |  | 24 | 0 | 0 |
| bot | 10 | yes | 0 | 0 | 0 |
| counter | 20 | yes | 0 | 0 | 0 |
| defer | 17 | yes | 0 | 0 | 0 |
| docBot | 6 | yes | 0 | 0 | 0 |
| docOwn | 10 | yes | 0 | 0 | 0 |
| docTypo | 11 | yes | 0 | 0 | 0 |
| meToo | 14 | yes | 0 | 0 | 0 |
| nonAnswer | 22 | yes | 0 | 0 | 0 |
| pings | 15 | yes | 0 | 0 | 0 |
| self | 21 | yes | 0 | 0 | 0 |
| social | 22 | yes | 0 | 0 | 0 |
| tia | 21 | yes | 0 | 0 | 0 |

Errors (32, first 40):
- D001: Full answer, ack: none. · missed answer:dimas→grace
- D025: The reporter supplies the fix that unblocks the assignee. · missed unblock:elena→ayu
- D046: Help that lands 74 h before the unblock (window is 48 h). · missed unblock:farid→budi
- D064: The reporter supplies the fix that unblocks the assignee. · missed unblock:nia→hana
- D069: Help that lands 54 h before the unblock (window is 48 h). · missed unblock:dimas→elena
- D086: Full answer, ack: none. · missed answer:farid→lucia
- D092: Full answer, ack: none. · missed answer:ayu→lucia
- D112: Full answer, ack: none. · missed answer:grace→ivan
- D136: The reporter supplies the fix that unblocks the assignee. · missed unblock:nia→ayu
- D156: Full answer, ack: none. · missed answer:tomi→farid
- D173: The reporter supplies the fix that unblocks the assignee. · missed unblock:nia→elena
- D175: Full answer, ack: none. · missed answer:farid→nia
- D182: Full answer, ack: none. · missed answer:hana→grace
- D190: The reporter supplies the fix that unblocks the assignee. · missed unblock:nia→hana
- D192: Full answer, ack: none. · missed answer:hana→ivan
- D200: Help that lands 60 h before the unblock (window is 48 h). · missed unblock:farid→elena
- D233: Full answer, ack: none. · missed answer:nia→elena
- D240: Help that lands 89 h before the unblock (window is 48 h). · missed unblock:hana→ivan
- D244: The reporter supplies the fix that unblocks the assignee. · missed unblock:tomi→ayu
- D249: Full answer, ack: none. · missed answer:dimas→marco
- D257: Short answer, ack: none. · missed answer:marco→dimas
- D275: Help that lands 68 h before the unblock (window is 48 h). · missed unblock:budi→hana
- D295: The reporter supplies the fix that unblocks the assignee. · missed unblock:elena→budi
- D309: The reporter supplies the fix that unblocks the assignee. · missed unblock:farid→budi
- D310: Help that lands 84 h before the unblock (window is 48 h). · missed unblock:nia→ivan
- D334: Full answer, ack: none. · missed answer:nia→budi
- D336: Full answer, ack: none. · missed answer:dimas→budi
- D340: Full answer, ack: none. · missed answer:ayu→budi
- D341: Help that lands 67 h before the unblock (window is 48 h). · missed unblock:dimas→tomi
- D361: The reporter supplies the fix that unblocks the assignee. · missed unblock:ivan→ayu
- D370: The reporter supplies the fix that unblocks the assignee. · missed unblock:lucia→nia
- D382: Full answer, ack: none. · missed answer:tomi→ivan

## Synthetic scale set, HELD-OUT A (seed 7000007; blind for round 1, NOT blind after round 2, see docs/EVAL.md)

400 threads: 203 with real help (219 credits expected), 197 noise-only.

| Signal | Precision | Recall | TP | FP | FN |
|---|---|---|---|---|---|
| Unblocked | 1.00 | 0.89 | 90 | 0 | 11 |
| Answered | 1.00 | 0.81 | 73 | 0 | 17 |
| Cared for docs | 1.00 | 1.00 | 28 | 0 | 0 |
| New joiner (tag) | 1.00 | 0.80 | 45 | 0 | 11 |
| Cross-team (tag) | 1.00 | 0.86 | 178 | 0 | 28 |
| All credits | 1.00 | 0.87 | 191 | 0 | 28 |

False credits on noise-only threads: **0** credits on 0 of 197 threads.

| Scenario | Threads | Noise? | Expected credits | False credits | Missed |
|---|---|---|---|---|---|
| answer | 57 |  | 57 | 0 | 12 |
| answerConf | 16 |  | 16 | 0 | 0 |
| answerShort | 17 |  | 17 | 0 | 5 |
| doc | 28 |  | 28 | 0 | 0 |
| lateHelp | 4 |  | 4 | 0 | 4 |
| reporterHelp | 7 |  | 7 | 0 | 7 |
| unblock | 58 |  | 58 | 0 | 0 |
| unblock2 | 16 |  | 32 | 0 | 0 |
| bot | 13 | yes | 0 | 0 | 0 |
| counter | 13 | yes | 0 | 0 | 0 |
| defer | 23 | yes | 0 | 0 | 0 |
| docBot | 13 | yes | 0 | 0 | 0 |
| docOwn | 7 | yes | 0 | 0 | 0 |
| docTypo | 13 | yes | 0 | 0 | 0 |
| meToo | 11 | yes | 0 | 0 | 0 |
| nonAnswer | 24 | yes | 0 | 0 | 0 |
| pings | 21 | yes | 0 | 0 | 0 |
| self | 18 | yes | 0 | 0 | 0 |
| social | 21 | yes | 0 | 0 | 0 |
| tia | 20 | yes | 0 | 0 | 0 |

## Synthetic scale set, HELD-OUT B (seed 31337; written after all fixes, run once; the number to quote)

400 threads: 216 with real help (230 credits expected), 184 noise-only.

| Signal | Precision | Recall | TP | FP | FN |
|---|---|---|---|---|---|
| Unblocked | 0.93 | 0.89 | 83 | 6 | 10 |
| Answered | 0.70 | 0.77 | 76 | 32 | 23 |
| Cared for docs | 1.00 | 1.00 | 38 | 0 | 0 |
| New joiner (tag) | 0.77 | 0.80 | 53 | 16 | 13 |
| Cross-team (tag) | 0.84 | 0.86 | 184 | 35 | 29 |
| All credits | 0.84 | 0.86 | 197 | 38 | 33 |

False credits on noise-only threads: **38** credits on 38 of 184 threads.

| Scenario | Threads | Noise? | Expected credits | False credits | Missed |
|---|---|---|---|---|---|
| answer | 63 |  | 63 | 0 | 17 |
| answerConf | 24 |  | 24 | 0 | 0 |
| answerShort | 12 |  | 12 | 0 | 6 |
| doc | 38 |  | 38 | 0 | 0 |
| lateHelp | 5 |  | 5 | 0 | 5 |
| reporterHelp | 5 |  | 5 | 0 | 5 |
| unblock | 55 |  | 55 | 0 | 0 |
| unblock2 | 14 |  | 28 | 0 | 0 |
| bot | 17 | yes | 0 | 0 | 0 |
| counter | 20 | yes | 0 | 0 | 0 |
| defer | 9 | yes | 0 | 4 | 0 |
| docBot | 8 | yes | 0 | 0 | 0 |
| docOwn | 9 | yes | 0 | 0 | 0 |
| docTypo | 13 | yes | 0 | 0 | 0 |
| meToo | 6 | yes | 0 | 6 | 0 |
| nonAnswer | 17 | yes | 0 | 15 | 0 |
| pings | 17 | yes | 0 | 0 | 0 |
| self | 18 | yes | 0 | 0 | 0 |
| social | 27 | yes | 0 | 13 | 0 |
| tia | 23 | yes | 0 | 0 | 0 |
