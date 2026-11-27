/**
 * Links the first plain-text mention of each anchor in an HTML body. Never
 * inside an existing link or a heading, never twice to the same href. The
 * same rules as the WordPress plugin (class-aeo-ops.php), for platforms whose
 * bodies we edit from here.
 */
export function insertLinks(html: string, links: { anchor: string; href: string }[]): { html: string; added: number } {
  let result = html;
  let added = 0;

  for (const link of links) {
    if (!link.anchor.trim() || !link.href || result.includes(`href="${link.href}"`)) continue;
    const parts = result.split(/(<[^>]+>)/);
    let blocked = 0;
    const pattern = new RegExp(`\\b(${link.anchor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})\\b`, 'i');

    for (let index = 0; index < parts.length; index++) {
      const part = parts[index];
      if (/^<(a|h[1-6])\b/i.test(part)) {
        blocked++;
        continue;
      }
      if (/^<\/(a|h[1-6])>/i.test(part)) {
        blocked = Math.max(0, blocked - 1);
        continue;
      }
      if (blocked || part.startsWith('<')) continue;
      if (pattern.test(part)) {
        parts[index] = part.replace(pattern, `<a href="${link.href.replace(/"/g, '&quot;')}">$1</a>`);
        result = parts.join('');
        added++;
        break;
      }
    }
  }
  return { html: result, added };
}

/** JSON-LD wrapped for pages that take raw HTML in their body. */
export function jsonLdScript(jsonLd: string): string {
  return `<script type="application/ld+json">${jsonLd.replace(/</g, '\\u003c')}</script>`;
}
