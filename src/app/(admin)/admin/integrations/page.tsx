import { PageHeader } from '@/components/layout/app-shell';
import { maskSecret } from '@/lib/crypto';
import { isAiMock } from '@/lib/env';
import { PROVIDER_GROUP_LABELS, PROVIDERS, type ProviderDefinition } from '@/lib/providers';
import { getProviderConfig, listProviderCredentials } from '@/lib/settings';
import { requireRole } from '@/lib/session';
import { ProviderCard, type ProviderCardState } from './provider-card';

export const metadata = { title: 'Integrations' };
export const dynamic = 'force-dynamic';

function maskedValues(definition: ProviderDefinition, config: Record<string, string>) {
  const masked: Record<string, string> = {};
  for (const field of definition.fields) {
    const value = config[field.name];
    if (!value) continue;
    masked[field.name] = field.secret ? maskSecret(value) : value;
  }
  return masked;
}

export default async function IntegrationsPage() {
  await requireRole(['SUPER_ADMIN']);

  const credentials = await listProviderCredentials();
  const states: ProviderCardState[] = await Promise.all(
    PROVIDERS.map(async (definition) => {
      const config = await getProviderConfig(definition.key);
      const row = credentials.get(definition.key);
      const hasValues = definition.fields.some((field) => Boolean(config[field.name]));
      return {
        definition,
        masked: maskedValues(definition, config),
        status: row?.status === 'ERROR' ? 'ERROR' : hasValues ? 'CONNECTED' : 'NOT_SET',
        lastTestedAt: row?.lastTestedAt ? row.lastTestedAt.toISOString().slice(0, 16) : null,
        lastTestResult: row?.lastTestResult ?? null,
      };
    }),
  );

  const groups = (['ai', 'payments', 'email', 'platform', 'seo'] as const).map((group) => ({
    group,
    label: PROVIDER_GROUP_LABELS[group],
    items: states.filter((state) => state.definition.group === group),
  }));

  return (
    <>
      <PageHeader
        title="Integrations"
        description="Every credential is stored encrypted in the database — nothing lives in environment variables."
      />

      {isAiMock() ? (
        <div className="border-border bg-muted/50 text-muted-foreground mb-8 rounded-lg border p-4 text-sm">
          <strong className="text-foreground">AI_MOCK is on.</strong> Test connection validates the
          stored fields without calling the provider. Set <code>AI_MOCK=0</code> to make real calls.
        </div>
      ) : null}

      <div className="space-y-10">
        {groups.map((group) => (
          <section key={group.group}>
            <h2 className="text-muted-foreground mb-4 text-xs font-medium tracking-wide uppercase">
              {group.label}
            </h2>
            <div className="grid gap-4">
              {group.items.map((state) => (
                <ProviderCard key={state.definition.key} state={state} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
