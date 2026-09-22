import Link from 'next/link';

/** Grouped admin navigation (spec 14.1). Today is always first. */
export type AdminNavGroup = { title: string; links: { href: string; label: string }[] };

export const ADMIN_GROUPS: AdminNavGroup[] = [
  { title: '', links: [{ href: '/admin/today', label: 'Today' }] },
  {
    title: 'Grow',
    links: [
      { href: '/admin/launch', label: 'Launch' },
      { href: '/admin/seo', label: 'SEO' },
      { href: '/admin/content', label: 'Content' },
      { href: '/admin/marketing', label: 'Marketing' },
      { href: '/admin/pipeline', label: 'Leads & pipeline' },
      { href: '/admin/goals', label: 'Goals' },
    ],
  },
  {
    title: 'Sell & bill',
    links: [
      { href: '/admin', label: 'Overview' },
      { href: '/admin/revenue', label: 'Revenue' },
      { href: '/admin/plans', label: 'Plans & features' },
    ],
  },
  {
    title: 'Deliver',
    links: [
      { href: '/admin/clients', label: 'Clients' },
      { href: '/admin/delivery', label: 'Delivery monitor' },
      { href: '/admin/team', label: 'Team' },
      { href: '/admin/jobs', label: 'Jobs' },
    ],
  },
  {
    title: 'Cost control',
    links: [
      { href: '/admin/usage', label: 'Usage & cost' },
      { href: '/admin/caps', label: 'Spend caps' },
      { href: '/admin/prices', label: 'Model prices' },
      { href: '/admin/engines', label: 'Engines' },
    ],
  },
  {
    title: 'System',
    links: [
      { href: '/admin/integrations', label: 'Integrations' },
      { href: '/admin/settings', label: 'Settings' },
      { href: '/admin/emails', label: 'Emails' },
      { href: '/admin/webhooks', label: 'Webhooks' },
      { href: '/admin/audit', label: 'Audit log' },
      { href: '/admin/security', label: 'Security' },
    ],
  },
];

export function AdminSidebar() {
  return (
    <nav className="space-y-6 text-sm">
      {ADMIN_GROUPS.map((group, index) => (
        <div key={group.title || index}>
          {group.title ? (
            <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">{group.title}</p>
          ) : null}
          <ul className="space-y-1">
            {group.links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-muted-foreground hover:bg-accent hover:text-foreground block rounded-md px-2 py-1.5 transition-colors"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** "What to do here" line plus a link to the matching playbook section. */
export function TabIntro({ children, playbook }: { children: React.ReactNode; playbook?: { href: string; label: string } }) {
  return (
    <p className="text-muted-foreground mb-6 text-sm">
      {children}{' '}
      {playbook ? (
        <Link href={playbook.href} className="underline underline-offset-4">
          {playbook.label}
        </Link>
      ) : null}
    </p>
  );
}

export function SubTabs({ items, active }: { items: { href: string; label: string }[]; active: string }) {
  return (
    <div className="mb-6 flex flex-wrap gap-1 border-b pb-2">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
            item.href === active ? 'bg-accent text-foreground font-medium' : 'text-muted-foreground hover:bg-accent/60'
          }`}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}
