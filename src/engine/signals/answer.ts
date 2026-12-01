/**
 * S2 — Answered a question.
 * X asks a question (on a Jira issue or a Confluence page). Y replies within the window
 * (threaded reply, @mention of X, or simply the next person to speak). Confidence comes mostly
 * from X acknowledging it afterwards ("thanks", "that worked", 🙏, "makasih"…).
 */
import type { EngineContext, HelpEvent, TextItem, Timeline } from '../types';
import { clamp01, hoursBetween, humanDuration, isNonAnswer, isQuestion, isSmallTalk, isSubstantive, isThanks, mentionsName, quote, wordCount } from '../text';
import { firstName, isBot, nameOf, withTeams } from './common';

export function detectAnswers(t: Timeline, ctx: EngineContext): HelpEvent[] {
  const cfg = ctx.config;
  const cs = t.comments;
  const events: HelpEvent[] = [];
  const credited = new Set<string>(); // replyId

  for (let i = 0; i < cs.length; i++) {
    const q = cs[i];
    if (isBot(ctx, q.authorId) || !isQuestion(q.text) || isSmallTalk(q.text)) continue;
    const askerId = q.authorId;

    // Find the reply: first threaded reply, else first reply mentioning the asker, else next speaker.
    const later = cs
      .slice(i + 1)
      .filter((c) => c.authorId !== askerId && !isBot(ctx, c.authorId) && hoursBetween(q.createdAt, c.createdAt) <= cfg.answerWindowHours);
    const threaded = later.find((c) => c.parentId === q.id);
    const mentioning = later.find((c) => c.mentions.includes(askerId) || mentionsName(c.text, nameOf(ctx, askerId)));
    const nextSpeaker = cs.slice(i + 1).find((c) => !isBot(ctx, c.authorId));
    const reply: TextItem | undefined =
      threaded ?? mentioning ?? (nextSpeaker && nextSpeaker.authorId !== askerId && later.includes(nextSpeaker) ? nextSpeaker : undefined);
    if (!reply || credited.has(reply.id) || wordCount(reply.text) < 5) continue;
    if (isQuestion(reply.text) && !isSubstantive(reply.text)) continue; // a counter-question isn't an answer
    if (isNonAnswer(reply.text)) continue; // "no idea, ask Legal" / "I'll check and get back to you"

    const ackDeadline = Date.parse(reply.createdAt) + cfg.ackWindowDays * 86_400_000;
    const helperName = nameOf(ctx, reply.authorId);
    const acks = cs.filter(
      (c) =>
        c.authorId === askerId &&
        c.createdAt > reply.createdAt &&
        Date.parse(c.createdAt) <= ackDeadline &&
        isThanks(c.text, cfg.extraThanksWords),
    );
    const ack = acks.find((c) => c.mentions.includes(reply.authorId) || mentionsName(c.text, helperName) || c.parentId === reply.id || c.parentId === q.id) ?? acks[0];

    let conf = 0.35;
    if (ack) conf += 0.3;
    if (ack && (ack.mentions.includes(reply.authorId) || mentionsName(ack.text, helperName))) conf += 0.1;
    if (isSubstantive(reply.text)) conf += 0.1;
    if (reply === threaded || reply === mentioning) conf += 0.05;
    credited.add(reply.id);

    const sourceKey = t.source === 'jira' ? t.key : t.id;
    const title = t.source === 'jira' ? t.summary : t.title;
    const container = t.source === 'jira' ? t.projectKey : t.spaceKey;
    const helper = firstName(ctx, reply.authorId);
    const asker = firstName(ctx, askerId);
    const quotes: HelpEvent['receipt']['quotes'] = [
      { authorId: askerId, at: q.createdAt, text: quote(q.text, 160), url: q.url, role: 'context' },
      { authorId: reply.authorId, at: reply.createdAt, text: quote(reply.text), url: reply.url, role: 'help' },
    ];
    if (ack) quotes.push({ authorId: askerId, at: ack.createdAt, text: quote(ack.text, 160), url: ack.url, role: 'ack' });

    events.push(
      withTeams(ctx, {
        id: `answer:${t.source}:${t.id}:${reply.authorId}:${reply.id}`,
        kind: 'answer',
        helperId: reply.authorId,
        helpedId: askerId,
        sourceType: t.source,
        sourceId: t.id,
        sourceKey,
        sourceTitle: title,
        container,
        url: reply.url ?? t.url,
        occurredAt: reply.createdAt,
        confidence: clamp01(conf),
        receipt: {
          headline: `${helper} answered ${asker}'s question${t.source === 'jira' ? ` on ${sourceKey}` : ` on “${title}”`}`,
          quotes,
          facts: [
            `Replied ${humanDuration(hoursBetween(q.createdAt, reply.createdAt))} after the question`,
            ack ? `${asker} confirmed it helped` : 'Not confirmed by the asker yet',
          ],
        },
      }),
    );
  }
  return events;
}
