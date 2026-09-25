import Link from 'next/link';
import {
  Activity,
  BadgeDollarSign,
  Bot,
  Braces,
  CalendarCheck,
  ClipboardList,
  Coins,
  CreditCard,
  FileText,
  Gauge,
  KeyRound,
  LineChart,
  Mail,
  Megaphone,
  Rocket,
  Search,
  Settings,
  ShieldCheck,
  Target,
  Users,
  Webhook,
} from 'lucide-react';

/** Grouped admin navigation (spec 14.1). Today is always first. */
export type AdminNavLink = { href: string; label: string; icon: React.ComponentType<{ className?: string }> };
export type AdminNavGroup = { title: string; links: AdminNavLink[] };

export const ADMIN_GROUPS: AdminNavGroup[] = [
  { title: '', links: [{ icon: CalendarCheck, href: '/admin/today', label: 'Today' }] },
  {
    title: 'Grow',
    links: [
      { icon: Rocket, href: '/admin/launch', label: 'Launch' },
      { icon: Search, href: '/admin/seo', label: 'SEO' },
      { icon: FileText, href: '/admin/content', label: 'Content' },
      { icon: Megaphone, href: '/admin/marketing', label: 'Marketing' },
      { icon: Users, href: '/admin/pipeline', label: 'Leads & pipeline' },
      { icon: Target, href: '/admin/goals', label: 'Goals' },
    ],
  },
  {
    title: 'Sell & bill',
    links: [
      { icon: Gauge, href: '/admin', label: 'Overview' },
      { icon: BadgeDollarSign, href: '/admin/revenue', label: 'Revenue' },
      { icon: CreditCard, href: '/admin/plans', label: 'Plans & features' },
    ],
  },
  {
    title: 'Deliver',
    links: [
      { icon: Users, href: '/admin/clients', label: 'Clients' },
      { icon: ClipboardList, href: '/admin/delivery', label: 'Delivery monitor' },
      { icon: Users, href: '/admin/team', label: 'Team' },
      { icon: Activity, href: '/admin/jobs', label: 'Jobs' },
    ],
  },
  {
    title: 'Cost control',
    links: [
      { icon: LineChart, href: '/admin/usage', label: 'Usage & cost' },
      { icon: Coins, href: '/admin/caps', label: 'Spend caps' },
      { icon: Coins, href: '/admin/prices', label: 'Model prices' },
      { icon: Bot, href: '/admin/engines', label: 'Engines' },
    ],
  },
  {
    title: 'System',
    links: [
      { icon: Braces, href: '/admin/integrations', label: 'Integrations' },
      { icon: Settings, href: '/admin/settings', label: 'Settings' },
      { icon: Mail, href: '/admin/emails', label: 'Emails' },
      { icon: Webhook, href: '/admin/webhooks', label: 'Webhooks' },
      { icon: ShieldCheck, href: '/admin/audit', label: 'Audit log' },
      { icon: KeyRound, href: '/admin/security', label: 'Security' },
    ],
  },
];

export function AdminSidebar({ active }: { active?: string } = {}) {
  return (
    <nav className="space-y-5 text-sm">
      {ADMIN_GROUPS.map((group, index) => (
        <div key={group.title || index}>
          {group.title ? (
            <p className="text-muted-foreground mb-1.5 px-2 text-[11px] font-semibold tracking-wide uppercase">
              {group.title}
            </p>
          ) : null}
          <ul className="space-y-0.5">
            {group.links.map((link) => {
              // Exact match, except /admin itself which would light up everywhere.
              const current = active === link.href;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={current ? 'page' : undefined}
                    className={`flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 transition-colors ${
                      current
                        ? 'bg-primary/10 text-primary font-medium'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                    }`}
                  >
                    <link.icon className="size-4 shrink-0" />
                    {link.label}
                  </Link>
                </li>
              );
            })}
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
