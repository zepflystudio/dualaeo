import { Button, Hr, Link, Section, Text } from '@react-email/components';
import { EmailShell, styles } from './layout';

/**
 * Every email the platform sends. Each template is a pure function of its
 * props so `renderEmail()` can produce both the HTML and the plain-text part.
 */

export type BaseProps = {
  brandName: string;
  appUrl: string;
  unsubscribeUrl?: string | null;
};

function Cta({ href, label }: { href: string; label: string }) {
  return (
    <Section style={{ margin: '8px 0 20px' }}>
      <Button href={href} style={styles.button}>
        {label}
      </Button>
    </Section>
  );
}

// ───────────────────────────── transactional ─────────────────────────────

export type MagicLinkProps = BaseProps & { url: string };

export function MagicLinkEmail({ url, ...base }: MagicLinkProps) {
  return (
    <EmailShell preview="Your sign-in link" {...base}>
      <Text style={styles.heading}>Sign in</Text>
      <Text style={styles.paragraph}>
        Use the button below to sign in. It expires in 15 minutes and can only be used once.
      </Text>
      <Cta href={url} label="Sign in" />
      <Text style={styles.muted}>
        If you did not ask for this, ignore it — nobody can sign in without the link.
      </Text>
    </EmailShell>
  );
}

export type FreeCheckReportProps = BaseProps & {
  businessName: string;
  domain: string;
  score: number;
  reportUrl: string;
};

export function FreeCheckReportEmail({
  businessName,
  domain,
  score,
  reportUrl,
  ...base
}: FreeCheckReportProps) {
  return (
    <EmailShell preview={`${businessName}: AI visibility ${score}/100`} {...base}>
      <Text style={styles.heading}>Your AI visibility report is ready</Text>
      <Text style={styles.paragraph}>
        We asked five real buyer questions about {domain} across three AI assistants and crawled
        your site.
      </Text>
      <Text style={styles.stat}>{score}/100</Text>
      <Text style={styles.muted}>Visibility score for {businessName}</Text>
      <Cta href={reportUrl} label="Open the full report" />
      <Text style={styles.muted}>
        The report shows which questions you win, who is recommended instead, and the fix list.
      </Text>
    </EmailShell>
  );
}

export type AuditReadyProps = BaseProps & {
  businessName: string;
  score: number;
  dashboardUrl: string;
  promptCount: number;
};

export function AuditReadyEmail({
  businessName,
  score,
  dashboardUrl,
  promptCount,
  ...base
}: AuditReadyProps) {
  return (
    <EmailShell preview={`${businessName}: your full audit is ready`} {...base}>
      <Text style={styles.heading}>Your full audit is ready</Text>
      <Text style={styles.paragraph}>
        We put {promptCount} buyer questions to every engine on your plan and audited the site.
      </Text>
      <Text style={styles.stat}>{score}/100</Text>
      <Text style={styles.muted}>Where {businessName} stands today</Text>
      <Cta href={dashboardUrl} label="Open the audit" />
    </EmailShell>
  );
}

export type WelcomeProps = BaseProps & { planName: string; dashboardUrl: string };

export function WelcomeEmail({ planName, dashboardUrl, ...base }: WelcomeProps) {
  return (
    <EmailShell preview={`Welcome to ${planName}`} {...base}>
      <Text style={styles.heading}>You are on {planName}</Text>
      <Text style={styles.paragraph}>Here is what happens next, in order:</Text>
      <Text style={styles.listItem}>1. Your first scan is running now.</Text>
      <Text style={styles.listItem}>
        2. We draft the fixes it implies and a person on our team checks every one.
      </Text>
      <Text style={styles.listItem}>3. You approve what you are happy with. Nothing else ships.</Text>
      <Text style={styles.listItem}>4. Every Monday you get a note on what moved.</Text>
      <Cta href={dashboardUrl} label="Open your dashboard" />
      <Text style={styles.muted}>
        The fastest thing you can do today is connect WordPress, so approved work can go live the
        same day.
      </Text>
    </EmailShell>
  );
}

export type ApprovalNeededProps = BaseProps & {
  businessName: string;
  title: string;
  count: number;
  approvalsUrl: string;
};

export function ApprovalNeededEmail({
  businessName,
  title,
  count,
  approvalsUrl,
  ...base
}: ApprovalNeededProps) {
  return (
    <EmailShell preview={`Ready for your approval: ${title}`} {...base}>
      <Text style={styles.heading}>Ready for your approval</Text>
      <Text style={styles.paragraph}>
        We drafted and checked <strong>{title}</strong> for {businessName}.
        {count > 1 ? ` There ${count === 2 ? 'is 1 other item' : `are ${count - 1} other items`} waiting too.` : ''}
      </Text>
      <Cta href={approvalsUrl} label="Review and approve" />
      <Text style={styles.muted}>
        If anything reads wrong, press &ldquo;Request changes&rdquo; and tell us what to fix. We
        would rather redo it.
      </Text>
    </EmailShell>
  );
}

export type ChangesRequestedProps = BaseProps & {
  businessName: string;
  title: string;
  note: string;
  reviewUrl: string;
};

export function ChangesRequestedEmail({
  businessName,
  title,
  note,
  reviewUrl,
  ...base
}: ChangesRequestedProps) {
  return (
    <EmailShell preview={`${businessName} sent back: ${title}`} {...base}>
      <Text style={styles.heading}>{businessName} asked for changes</Text>
      <Text style={styles.paragraph}>
        <strong>{title}</strong> came back with a note:
      </Text>
      <Text
        style={{
          ...styles.paragraph,
          borderLeft: '3px solid #1F56D6',
          paddingLeft: '12px',
          fontStyle: 'italic',
        }}
      >
        {note}
      </Text>
      <Cta href={reviewUrl} label="Open the draft" />
    </EmailShell>
  );
}

export type AssetPublishedProps = BaseProps & {
  title: string;
  publishedUrl: string;
  dashboardUrl: string;
};

export function AssetPublishedEmail({
  title,
  publishedUrl,
  dashboardUrl,
  ...base
}: AssetPublishedProps) {
  return (
    <EmailShell preview={`Published: ${title}`} {...base}>
      <Text style={styles.heading}>{title} is live</Text>
      <Text style={styles.paragraph}>
        It went out exactly as you approved it. Assistants usually pick changes up within two to
        four weeks.
      </Text>
      <Cta href={publishedUrl} label="View the live page" />
      <Text style={styles.muted}>
        <Link href={dashboardUrl}>See everything we have shipped</Link>
      </Text>
    </EmailShell>
  );
}

export type IntegrationDisconnectedProps = BaseProps & {
  kind: string;
  connectionsUrl: string;
};

export function IntegrationDisconnectedEmail({
  kind,
  connectionsUrl,
  ...base
}: IntegrationDisconnectedProps) {
  return (
    <EmailShell preview={`Reconnect ${kind}`} {...base}>
      <Text style={styles.heading}>We cannot reach your {kind} connection</Text>
      <Text style={styles.paragraph}>
        Approved work is queued but cannot be published until it is reconnected. It usually takes a
        minute — tokens expire.
      </Text>
      <Cta href={connectionsUrl} label={`Reconnect ${kind}`} />
    </EmailShell>
  );
}

export type PaymentReceiptProps = BaseProps & {
  planName: string;
  amount: string;
  reference: string;
  billingUrl: string;
};

export function PaymentReceiptEmail({
  planName,
  amount,
  reference,
  billingUrl,
  ...base
}: PaymentReceiptProps) {
  return (
    <EmailShell preview={`Receipt — ${planName}`} {...base}>
      <Text style={styles.heading}>Receipt</Text>
      <Text style={styles.paragraph}>
        Thanks — we received <strong>{amount}</strong> for {planName}.
      </Text>
      <Text style={styles.muted}>Reference: {reference}</Text>
      <Cta href={billingUrl} label="View billing" />
    </EmailShell>
  );
}

export type PaymentFailedProps = BaseProps & {
  step: 0 | 3 | 7;
  billingUrl: string;
};

const FAILED_COPY: Record<number, { heading: string; body: string }> = {
  0: {
    heading: 'Your payment did not go through',
    body: 'Your card was declined. Nothing has changed on your account yet — updating the card takes a minute.',
  },
  3: {
    heading: 'Your payment is still failing',
    body: 'We have retried without success. Your account stays active for a few more days.',
  },
  7: {
    heading: 'Your workspace has been paused',
    body: 'After a week we have paused scans and publishing. Update your card and everything resumes where it left off — nothing is lost.',
  },
};

export function PaymentFailedEmail({ step, billingUrl, ...base }: PaymentFailedProps) {
  const copy = FAILED_COPY[step];
  return (
    <EmailShell preview={copy.heading} {...base}>
      <Text style={styles.heading}>{copy.heading}</Text>
      <Text style={styles.paragraph}>{copy.body}</Text>
      <Cta href={billingUrl} label="Update your card" />
    </EmailShell>
  );
}

export type PaymentLinkProps = BaseProps & {
  planName: string;
  amount: string;
  dueDate: string;
  payUrl: string;
};

/** PAYMENT_LINK billing: the next period's link, sent 3 days before it is due. */
export function PaymentLinkEmail({ planName, amount, dueDate, payUrl, ...base }: PaymentLinkProps) {
  return (
    <EmailShell preview={`Your ${planName} renewal is due ${dueDate}`} {...base}>
      <Text style={styles.heading}>Your next period is due {dueDate}</Text>
      <Text style={styles.paragraph}>
        {planName} renews for <strong>{amount}</strong>. Pay with the secure link below and your
        access carries on without a break.
      </Text>
      <Cta href={payUrl} label="Pay now" />
    </EmailShell>
  );
}

export type ToolResultProps = BaseProps & { toolName: string; target: string; resultUrl: string };

/** "Email me this result" from a free tool. */
export function ToolResultEmail({ toolName, target, resultUrl, ...base }: ToolResultProps) {
  return (
    <EmailShell preview={`Your ${toolName} result for ${target}`} {...base}>
      <Text style={styles.heading}>Your {toolName} result</Text>
      <Text style={styles.paragraph}>
        Here is the result for <strong>{target}</strong>. The link runs the check again, so it always shows
        the site as it is today.
      </Text>
      <Cta href={resultUrl} label="Open the result" />
    </EmailShell>
  );
}

export type CheckoutReminderProps = BaseProps & { planName: string; resumeUrl: string };

/** Sent once or twice when a checkout is started and not finished. */
export function CheckoutReminderEmail({ planName, resumeUrl, ...base }: CheckoutReminderProps) {
  return (
    <EmailShell preview={`Your ${planName} checkout is waiting`} {...base}>
      <Text style={styles.heading}>You were one step from starting {planName}</Text>
      <Text style={styles.paragraph}>
        Your details are saved. If something went wrong with the payment, reply to this email and
        we will sort it out.
      </Text>
      <Cta href={resumeUrl} label="Finish checkout" />
    </EmailShell>
  );
}

// ───────────────────────── non-transactional ─────────────────────────

export type MondayBriefProps = BaseProps & {
  businessName: string;
  score: number;
  delta: number | null;
  mentionedPrompts: number;
  totalPrompts: number;
  competitors: string[];
  shipped: { title: string; url: string | null }[];
  awaitingApproval: number;
  dashboardUrl: string;
};

export function MondayBriefEmail({
  businessName,
  score,
  delta,
  mentionedPrompts,
  totalPrompts,
  competitors,
  shipped,
  awaitingApproval,
  dashboardUrl,
  ...base
}: MondayBriefProps) {
  const movement =
    delta === null
      ? 'This is your first week of tracking.'
      : delta > 0
        ? `Up ${delta} points from last week.`
        : delta < 0
          ? `Down ${Math.abs(delta)} points from last week.`
          : 'Unchanged from last week.';

  return (
    <EmailShell preview={`${businessName}: AI visibility ${score}/100`} {...base}>
      <Text style={styles.heading}>{businessName} — this week</Text>
      <Text style={styles.stat}>{score}/100</Text>
      <Text style={styles.muted}>{movement}</Text>

      <Text style={styles.paragraph}>
        You were named for {mentionedPrompts} of {totalPrompts} buyer questions.
      </Text>

      {competitors.length > 0 ? (
        <>
          <Text style={styles.subheading}>Recommended instead</Text>
          <Text style={styles.paragraph}>{competitors.join(', ')}</Text>
        </>
      ) : null}

      <Text style={styles.subheading}>What we shipped</Text>
      {shipped.length === 0 ? (
        <Text style={styles.paragraph}>Nothing published last week.</Text>
      ) : (
        shipped.map((item) => (
          <Text key={item.title} style={styles.listItem}>
            · {item.url ? <Link href={item.url}>{item.title}</Link> : item.title}
          </Text>
        ))
      )}

      {awaitingApproval > 0 ? (
        <>
          <Hr style={{ borderColor: '#e4e4e7', margin: '20px 0' }} />
          <Text style={styles.paragraph}>
            <strong>{awaitingApproval} item(s) need your approval.</strong>
          </Text>
        </>
      ) : null}

      <Cta href={dashboardUrl} label="Open your dashboard" />
    </EmailShell>
  );
}

export type MonthlyReportProps = BaseProps & {
  businessName: string;
  month: string;
  startScore: number;
  endScore: number;
  published: number;
  reportUrl: string;
  dashboardUrl: string;
};

export function MonthlyReportEmail({
  businessName,
  month,
  startScore,
  endScore,
  published,
  reportUrl,
  dashboardUrl,
  ...base
}: MonthlyReportProps) {
  const delta = endScore - startScore;
  return (
    <EmailShell preview={`${businessName}: ${month} report`} {...base}>
      <Text style={styles.heading}>
        {businessName} — {month}
      </Text>
      <Text style={styles.stat}>{endScore}/100</Text>
      <Text style={styles.muted}>
        {delta === 0
          ? `Unchanged from ${startScore} at the start of the month.`
          : `${delta > 0 ? 'Up' : 'Down'} ${Math.abs(delta)} points from ${startScore}.`}
      </Text>
      <Text style={styles.paragraph}>{published} item(s) published this month.</Text>
      <Cta href={reportUrl} label="Download the PDF" />
      <Text style={styles.muted}>
        <Link href={dashboardUrl}>Open your dashboard</Link>
      </Text>
    </EmailShell>
  );
}

export type AdminAlertProps = BaseProps & {
  title: string;
  detail: string;
  adminUrl: string;
};

export function AdminAlertEmail({ title, detail, adminUrl, ...base }: AdminAlertProps) {
  return (
    <EmailShell preview={title} {...base}>
      <Text style={styles.heading}>{title}</Text>
      <Text style={styles.paragraph}>{detail}</Text>
      <Cta href={adminUrl} label="Open the admin" />
    </EmailShell>
  );
}

export type WorkspaceInviteProps = BaseProps & {
  invitedBy: string;
  workspaceName: string;
  loginUrl: string;
};

export function WorkspaceInviteEmail({
  invitedBy,
  workspaceName,
  loginUrl,
  ...base
}: WorkspaceInviteProps) {
  return (
    <EmailShell preview={`You were added to ${workspaceName}`} {...base}>
      <Text style={styles.heading}>You were added to {workspaceName}</Text>
      <Text style={styles.paragraph}>
        {invitedBy} gave you access to their AI visibility workspace. Sign in with this email
        address — there is no password to create.
      </Text>
      <Cta href={loginUrl} label="Sign in" />
    </EmailShell>
  );
}

// ───────────────────────── nurture and internal ─────────────────────────

export type NurtureProps = BaseProps & {
  businessName: string;
  headline: string;
  lines: string[];
  ctaLabel: string;
  ctaUrl: string;
};

/** Days 2, 5, 9 and 16 of the lead nurture sequence (spec 14.7). */
export function NurtureEmail({ businessName, headline, lines, ctaLabel, ctaUrl, ...base }: NurtureProps) {
  return (
    <EmailShell preview={headline} {...base}>
      <Text style={styles.heading}>{headline}</Text>
      <Text style={styles.paragraph}>Hi {businessName},</Text>
      {lines.map((line) => (
        <Text key={line} style={styles.paragraph}>
          {line}
        </Text>
      ))}
      <Cta href={ctaUrl} label={ctaLabel} />
    </EmailShell>
  );
}

export type DailyDigestProps = BaseProps & {
  dateLabel: string;
  sections: { title: string; items: string[] }[];
  kpis: { label: string; value: string }[];
  todayUrl: string;
};

/** The Today page as an email, 08:00 in the site timezone (spec 14.2). */
export function DailyDigestEmail({ dateLabel, sections, kpis, todayUrl, ...base }: DailyDigestProps) {
  return (
    <EmailShell preview={`Today: ${dateLabel}`} {...base}>
      <Text style={styles.heading}>Today · {dateLabel}</Text>
      <Text style={styles.paragraph}>{kpis.map((kpi) => `${kpi.label}: ${kpi.value}`).join(' · ')}</Text>
      {sections.map((section) => (
        <Section key={section.title}>
          <Hr />
          <Text style={styles.paragraph}>
            <strong>{section.title}</strong>
          </Text>
          {section.items.length === 0 ? (
            <Text style={styles.muted}>Nothing waiting.</Text>
          ) : (
            section.items.map((item) => (
              <Text key={item} style={styles.muted}>
                • {item}
              </Text>
            ))
          )}
        </Section>
      ))}
      <Cta href={todayUrl} label="Open Today" />
    </EmailShell>
  );
}
