import {
  Body,
  Container,
  Head,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from '@react-email/components';

/**
 * Shared shell for every email. Inline styles only — email clients ignore
 * stylesheets, so Tailwind tokens cannot reach here.
 */
export const colors = {
  text: '#18181b',
  muted: '#71717a',
  border: '#e4e4e7',
  primary: '#2f5bd0',
  background: '#f4f4f5',
  panel: '#ffffff',
};

const body = {
  backgroundColor: colors.background,
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  margin: 0,
  padding: '24px 0',
};

const container = {
  backgroundColor: colors.panel,
  border: `1px solid ${colors.border}`,
  borderRadius: '10px',
  margin: '0 auto',
  maxWidth: '560px',
  padding: '32px',
};

export const styles = {
  heading: { color: colors.text, fontSize: '22px', fontWeight: 600, margin: '0 0 16px' },
  subheading: { color: colors.text, fontSize: '16px', fontWeight: 600, margin: '24px 0 8px' },
  paragraph: { color: colors.text, fontSize: '15px', lineHeight: '24px', margin: '0 0 16px' },
  muted: { color: colors.muted, fontSize: '13px', lineHeight: '20px', margin: '0 0 8px' },
  button: {
    backgroundColor: colors.primary,
    borderRadius: '8px',
    color: '#ffffff',
    display: 'inline-block',
    fontSize: '15px',
    fontWeight: 600,
    padding: '12px 20px',
    textDecoration: 'none',
  },
  stat: { color: colors.text, fontSize: '34px', fontWeight: 700, margin: '0' },
  listItem: { color: colors.text, fontSize: '15px', lineHeight: '24px', margin: '0 0 6px' },
};

export type EmailShellProps = {
  preview: string;
  brandName: string;
  appUrl: string;
  /** Present on marketing-ish mail, absent on transactional mail. */
  unsubscribeUrl?: string | null;
  children: React.ReactNode;
};

export function EmailShell({
  preview,
  brandName,
  appUrl,
  unsubscribeUrl,
  children,
}: EmailShellProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={body}>
        <Container style={container}>
          <Text style={{ ...styles.muted, letterSpacing: '1px', textTransform: 'uppercase' }}>
            {brandName}
          </Text>

          {children}

          <Hr style={{ borderColor: colors.border, margin: '28px 0 16px' }} />

          <Section>
            <Text style={styles.muted}>
              {brandName} is not affiliated with OpenAI, Google, Anthropic or Perplexity. AI answers
              are probabilistic — we improve how often you are recommended, and no one can guarantee
              a position.
            </Text>
            <Text style={styles.muted}>
              <Link href={appUrl} style={{ color: colors.muted }}>
                {appUrl.replace(/^https?:\/\//, '')}
              </Link>
              {unsubscribeUrl ? (
                <>
                  {' · '}
                  <Link href={unsubscribeUrl} style={{ color: colors.muted }}>
                    Unsubscribe from these updates
                  </Link>
                </>
              ) : null}
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}
