import { generateText } from '@/lib/ai/text';
import { prisma } from '@/lib/db';
import { logAutopilotEvent } from './events';
import { ensureBrandFacts, factsBlock } from './facts';
import { readAutopilotSettings } from './settings';
import { HOUSE_RULES } from './writer';

/**
 * Owner replies to Google reviews (spec 20, A7). Positive reviews get a short
 * thank-you; critical ones get an apology and an offer to talk offline. Replies
 * never offer incentives, never argue, never reveal customer details, and go
 * through the same quality gate as every other asset before they are posted.
 */
export function mockReviewReply(input: { reviewer: string; stars: number; business: string; contact?: string }): string {
  const name = input.reviewer.split(' ')[0] || 'there';
  if (input.stars >= 4) {
    return `Thank you, ${name}. We are glad it went well, and we appreciate you taking the time to write this. We hope to help again whenever you need us.`;
  }
  return `Thank you for telling us, ${name}, and we are sorry this fell short. We would like to understand what happened and put it right. Please get in touch with ${input.business}${input.contact ? ` at ${input.contact}` : ''} so we can talk it through.`;
}

export async function replyToNewReviews(workspaceId: string, jobId?: string): Promise<{ drafted: number }> {
  const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  if (!readAutopilotSettings(workspace.autopilotSettings).reviewReplies) return { drafted: 0 };

  const { listGbpReviews } = await import('@/lib/integrations/gbp');
  const reviews = (await listGbpReviews(workspaceId).catch(() => [])).filter((review) => !review.hasReply).slice(0, 10);
  if (reviews.length === 0) return { drafted: 0 };
  const facts = await ensureBrandFacts(workspaceId, jobId);
  const contact = facts.contact.phone ?? facts.contact.email ?? facts.contact.contactUrl;

  let drafted = 0;
  for (const review of reviews) {
    const exists = await prisma.asset.findFirst({ where: { workspaceId, type: 'REVIEW_REPLY', meta: { path: ['reviewName'], equals: review.name } } });
    if (exists) continue;
    const mock = mockReviewReply({ reviewer: review.reviewer, stars: review.starRating, business: workspace.name, contact });
    const result = await generateText({
      task: 'short',
      kind: 'CONTENT',
      attribution: { workspaceId, jobId },
      maxTokens: 300,
      system: `You write owner replies to Google reviews for ${workspace.name}: 25-70 words, warm, specific to the review, no incentives, no arguing, no customer details, no claims beyond the facts.\n\nHouse rules:\n${HOUSE_RULES}`,
      prompt: `FACTS:\n${factsBlock(facts)}\n\nReview (${review.starRating} stars) by ${review.reviewer}:\n"${review.comment || '(no text)'}"\n\nWrite the reply only.`,
      mock,
    }).catch(() => ({ text: mock }));
    const asset = await prisma.asset.create({
      data: {
        workspaceId,
        type: 'REVIEW_REPLY',
        title: `Reply to ${review.reviewer} (${review.starRating}★)`,
        content: result.text.trim() || mock,
        createdBy: 'autopilot',
        meta: { reviewName: review.name, stars: review.starRating },
      },
    });
    const { enqueue } = await import('@/jobs/boss');
    const { QUEUES } = await import('@/jobs/queues');
    await enqueue(QUEUES.autopilotAsset, { assetId: asset.id }, { singletonKey: `autopilot:${asset.id}` });
    drafted++;
  }
  if (drafted) await logAutopilotEvent({ workspaceId, kind: 'reviews.drafted', title: `Wrote replies to ${drafted} new Google reviews` });
  return { drafted };
}
