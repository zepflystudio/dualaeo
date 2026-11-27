import { z } from 'zod';

/**
 * Per-workspace autopilot dials (Workspace.autopilotSettings). Defaults keep a
 * small business safe: four posts a month, a modest outreach pace, and hard
 * ceilings the client cannot raise past, so a mailbox never looks like a spammer.
 */
export const OUTREACH_HARD_CAP = 30;

export const autopilotSettingsSchema = z.object({
  blogPostsPerMonth: z.number().int().min(0).max(30).default(4),
  outreachPerDay: z.number().int().min(0).max(OUTREACH_HARD_CAP).default(12),
  refreshAfterDays: z.number().int().min(60).max(730).default(180),
  reviewReplies: z.boolean().default(true),
  technicalFixes: z.boolean().default(true),
  outreach: z.boolean().default(true),
  /** Sign-off for outreach emails, e.g. "Priya, Summit Roofing". */
  senderName: z.string().max(120).default(''),
});

export type AutopilotSettings = z.infer<typeof autopilotSettingsSchema>;

export function readAutopilotSettings(value: unknown): AutopilotSettings {
  const parsed = autopilotSettingsSchema.safeParse(value && typeof value === 'object' ? value : {});
  return parsed.success ? parsed.data : autopilotSettingsSchema.parse({});
}
