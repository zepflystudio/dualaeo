import { PageHeader } from '@/components/layout/app-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TEMPLATE_CATEGORY_LABEL, TEMPLATES } from '@/content/team-templates';
import { requireRole } from '@/lib/session';
import { CopyButton } from './copy-button';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Templates' };

export default async function TemplatesPage() {
  await requireRole(['TEAM', 'SUPER_ADMIN']);

  const groups = (['reply', 'sop'] as const).map((category) => ({
    category,
    label: TEMPLATE_CATEGORY_LABEL[category],
    items: TEMPLATES.filter((template) => template.category === category),
  }));

  return (
    <>
      <PageHeader
        title="Templates"
        description="Canned replies and the procedures we follow. Placeholders look like {{name}}."
      />

      <div className="space-y-10">
        {groups.map((group) => (
          <section key={group.category}>
            <h2 className="text-muted-foreground mb-4 text-xs font-medium tracking-wide uppercase">
              {group.label}
            </h2>
            <div className="space-y-4">
              {group.items.map((template) => (
                <Card key={template.id}>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <CardTitle className="text-lg">{template.title}</CardTitle>
                      <CopyButton text={template.body} />
                    </div>
                  </CardHeader>
                  <CardContent>
                    <pre className="bg-muted/50 overflow-auto rounded-lg border p-4 text-xs leading-relaxed whitespace-pre-wrap">
                      {template.body}
                    </pre>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
