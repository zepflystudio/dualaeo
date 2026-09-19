=== AEO Platform ===
Contributors: aeoplatform
Tags: seo, aeo, schema, structured data, llms.txt
Requires at least: 6.0
Tested up to: 6.8
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Publishes the AI-visibility fixes you approved in your AEO Platform dashboard: schema, FAQ blocks, llms.txt, pages and meta descriptions.

== Description ==

This plugin is the publishing end of AEO Platform. Your dashboard drafts the
work, a human on our team reviews it, you approve it, and only then does this
plugin write it to your site.

What it can write:

* **LocalBusiness JSON-LD** on your homepage
* **FAQ pages** with FAQPage JSON-LD
* **/llms.txt** — a short summary AI assistants can read
* **Pages** drafted from the buyer questions you are losing
* **A meta description**, only if no other SEO plugin is providing one

What it does not do:

* It never receives or stores your WordPress password.
* It never publishes anything you have not approved in the dashboard.
* It does not track your visitors or add any front-end JavaScript.

== Security ==

Every request from the platform is signed with HMAC-SHA256 using the connection
key shown on the settings screen, carries a timestamp that must be within five
minutes, and carries a nonce that cannot be reused. Requests failing any of
those checks are rejected with a 401.

If you ever suspect the key has leaked, press "Generate a new key" — the old key
stops working immediately.

== Installation ==

1. Upload the plugin and activate it.
2. Go to Settings → AEO Platform.
3. Copy the Site URL and Connection key.
4. Paste both into Connections → WordPress in your AEO Platform dashboard.
5. Press "Test connection" there. You should see a green tick.

== Frequently Asked Questions ==

= Does this change my existing content? =

Only pages it created itself, matched by slug. It never edits posts or pages
that came from anywhere else.

= I already use Yoast. Will this conflict? =

No. The meta description is skipped entirely when Yoast, Rank Math or AIOSEO is
active. The JSON-LD is additive and does not replace theirs.

= What happens if I deactivate it? =

The pages it created stay. The JSON-LD, meta description and /llms.txt stop
being served, because those come from the plugin.

== Changelog ==

= 1.0.0 =
* First release: signed publish endpoint, schema, FAQ, llms.txt, pages and meta descriptions.
