/** Canned replies and SOPs for the team panel. Plain data, editable in code. */

export type Template = {
  id: string;
  title: string;
  category: 'reply' | 'sop';
  body: string;
};

export const TEMPLATES: Template[] = [
  {
    id: 'reply-approval-nudge',
    title: 'Nudge: approvals waiting',
    category: 'reply',
    body: `Hi {{name}},

You have {{count}} item(s) waiting for a quick look in your dashboard. They are already checked on our side — approving takes one click and we publish the same day.

{{link}}

If anything reads wrong, hit "Request changes" and tell us what to fix. We would rather redo it than publish something you are not happy with.`,
  },
  {
    id: 'reply-score-dropped',
    title: 'Reply: the score went down',
    category: 'reply',
    body: `Hi {{name}},

Your score moved from {{before}} to {{after}} this week. That is normal week-to-week variance — assistants re-rank constantly, and a competitor picking up reviews can move your number without anything changing on your side.

What I am watching: {{watching}}.

What we are doing about it: {{action}}.

I will flag it properly if it keeps moving the same direction for three weeks.`,
  },
  {
    id: 'reply-no-guarantee',
    title: 'Reply: can you guarantee #1',
    category: 'reply',
    body: `Short answer: no, and I would not trust anyone who says they can.

AI assistants are probabilistic and change between model releases. What we can do is measure how often you are named today, remove the specific reasons you are being skipped, and show you the movement every week. That is the product.

If a fixed position is what you need, we are not the right fit and I would rather say so now.`,
  },
  {
    id: 'reply-wordpress-access',
    title: 'Reply: what access do you need',
    category: 'reply',
    body: `We never ask for your admin password.

For WordPress: download the plugin from your dashboard and activate it. It connects itself and only accepts signed requests from your workspace.

For Shopify: install our app from Connections. For Webflow or Wix: paste an API token. For any other site: add one script tag, or our Cloudflare worker.

Autopilot then publishes changes that pass its quality check. If you would rather approve each one, switch the workspace to review-first mode in Autopilot settings.`,
  },
  {
    id: 'sop-review-checklist',
    title: 'SOP: reviewing a draft',
    category: 'sop',
    body: `1. Check every fact against the client's own site. Wrong service areas and hours are the most common problem.
2. No ranking promises, no "guaranteed", no superlatives we cannot support.
3. JSON-LD must validate — the review screen blocks approval if it does not.
4. Page drafts: the lead answer is 40–60 words and answers the question before any selling.
5. Internal links must point at pages that exist.
6. If you change more than half of it, use Regenerate instead and start clean.
7. Start the timer before you read, stop it when you decide.`,
  },
  {
    id: 'sop-failed-publish',
    title: 'SOP: a publish failed',
    category: 'sop',
    body: `1. An ISSUE task is created automatically — do not open a second one.
2. Check the integration status on the client's Connections page first. Nine times out of ten it is an expired token.
3. If it is the token: send the reconnect email from the client's page, then set the task to BLOCKED with a note.
4. If it is our side: fix it, re-run the publish job from the asset, and close the task.
5. Either way, tell the client the same day. They see "publish failed" on their timeline.`,
  },
  {
    id: 'sop-onboarding',
    title: 'SOP: first week with a new client',
    category: 'sop',
    body: `Day 1: confirm business name spellings, service area and trade. Fix them in Settings — they drive every question we ask.
Day 1: run the first scan and read the site audit yourself before the client does.
Day 2: review the generated drafts. Schema and llms.txt first — they are the cheapest wins.
Day 3: send the approvals email. Call if nothing has moved in 48 hours.
Day 5: chase the WordPress or GBP connection. Without it we cannot publish and the client will not see progress.
Day 7: add a note on the account with anything the next person needs to know.`,
  },
];

export const TEMPLATE_CATEGORY_LABEL: Record<Template['category'], string> = {
  reply: 'Canned replies',
  sop: 'Standard procedures',
};
