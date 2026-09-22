import type { ToolParams } from '@/components/tools/tool-widget';
import { toSegments, variablesOf, type Shortcode } from '@/lib/content/markdown';
import { faqOf, getVisiblePage, relatedPages, type LoadedPage } from '@/lib/content/pages';
import { siteInfo } from '@/lib/seo/site';
import { ShortcodeView } from './shortcodes';

/**
 * The body of a CMS page, for routes that keep their own layout (home,
 * pricing, checker, contact, tools). Renders nothing when there is no page yet.
 */
export async function CmsBody({
  path,
  skip = [],
  params = {},
  page: given,
}: {
  path: string;
  /** Shortcodes the host route already renders itself. */
  skip?: Shortcode['name'][];
  params?: ToolParams;
  page?: LoadedPage | null;
}) {
  const page = given ?? (await getVisiblePage(path));
  if (!page) return null;
  const site = await siteInfo();
  const segments = toSegments(page.bodyMd, variablesOf(site)).filter(
    (segment) => segment.kind === 'html' || !skip.includes(segment.code.name),
  );
  const context = { page, faq: faqOf(page.faq), related: await relatedPages(page), params };
  return (
    <div className="prose prose-neutral dark:prose-invert max-w-none">
      {segments.map((segment, index) =>
        segment.kind === 'html' ? (
          <div key={index} dangerouslySetInnerHTML={{ __html: segment.html }} />
        ) : (
          <ShortcodeView key={index} code={segment.code} context={context} />
        ),
      )}
    </div>
  );
}
