import type { SnippetConfig } from './snippet';

/**
 * The browser side of the any-site tag. Self-contained, no dependencies, runs
 * once on load. It adds what the config holds for the current path and never
 * removes anything the site already had, except a description or title it is
 * replacing. Kept tiny: it ships to every page of the client's site.
 */
export function snippetScript(config: SnippetConfig): string {
  const payload = JSON.stringify({
    s: config.siteJsonLd ?? null,
    p: config.pages,
    r: config.redirects,
    a: config.altText,
  }).replace(/</g, '\\u003c');

  return `(function(){try{
var c=${payload},d=document,l=location;
var path=l.pathname.length>1?l.pathname.replace(/\\/$/,''):'/';
var r=c.r[path];if(r){l.replace(r.to);return;}
function ld(t){var e=d.createElement('script');e.type='application/ld+json';e.setAttribute('data-bs360','');e.text=t;d.head.appendChild(e);}
if(c.s&&path==='/')ld(c.s);
var p=c.p[path];
if(p){
if(p.title)d.title=p.title;
if(p.description){var m=d.querySelector('meta[name="description"]');if(!m){m=d.createElement('meta');m.name='description';d.head.appendChild(m);}m.content=p.description;}
(p.jsonLd||[]).forEach(ld);
if(p.faqHtml){var h=d.querySelector('[data-brandstudio-faq]');if(h)h.innerHTML=p.faqHtml;}
}
var a=c.a;if(a){d.querySelectorAll('img:not([alt]),img[alt=""]').forEach(function(i){var s=i.currentSrc||i.src;for(var k in a){if(s&&s.indexOf(k)!==-1){i.alt=a[k];break;}}});}
}catch(e){}})();`;
}

/**
 * Cloudflare Worker for sites behind Cloudflare: applies the same config with
 * HTMLRewriter before the page leaves the edge, so every crawler sees it, and
 * serves /llms.txt and the redirects as real HTTP responses.
 */
export function edgeWorkerSource(configUrl: string): string {
  return `// BrandStudio360 edge worker. Deploy on the route example.com/* in Cloudflare.
// It reads the config the platform publishes and applies it on the server side.
const CONFIG_URL = ${JSON.stringify(configUrl)};

async function loadConfig(ctx) {
  const cache = caches.default;
  const key = new Request(CONFIG_URL);
  let response = await cache.match(key);
  if (!response) {
    response = await fetch(CONFIG_URL, { cf: { cacheTtl: 300 } });
    if (response.ok) ctx.waitUntil(cache.put(key, response.clone()));
  }
  return response.ok ? response.json() : { pages: {}, redirects: {}, altText: {} };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.length > 1 ? url.pathname.replace(/\\/$/, '') : '/';
    const config = await loadConfig(ctx);

    const redirect = config.redirects && config.redirects[path];
    if (redirect) return Response.redirect(new URL(redirect.to, url).toString(), redirect.code || 301);
    if (path === '/llms.txt' && config.llmsTxt) {
      return new Response(config.llmsTxt, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
    }

    const response = await fetch(request);
    if (!(response.headers.get('content-type') || '').includes('text/html')) return response;

    const page = (config.pages && config.pages[path]) || {};
    const blocks = [...(path === '/' && config.siteJsonLd ? [config.siteJsonLd] : []), ...(page.jsonLd || [])];
    const esc = (value) => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

    let sawDescription = false;
    return new HTMLRewriter()
      .on('title', { element(el) { if (page.title) el.setInnerContent(page.title); } })
      .on('meta[name="description"]', { element(el) { sawDescription = true; if (page.description) el.setAttribute('content', page.description); } })
      .on('[data-brandstudio-faq]', { element(el) { if (page.faqHtml) el.setInnerContent(page.faqHtml, { html: true }); } })
      .on('head', {
        element(el) {
          el.onEndTag((end) => {
            if (page.description && !sawDescription) end.before('<meta name="description" content="' + esc(page.description) + '">', { html: true });
            for (const block of blocks) end.before('<script type="application/ld+json">' + block.replace(/</g, '\\\\u003c') + '</script>', { html: true });
          });
        },
      })
      .transform(response);
  },
};
`;
}
