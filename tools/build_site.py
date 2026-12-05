"""Builds the VerumVine website pages and search-engine files.

  python3 tools/build_site.py

Makes:
  blog/<slug>.html     one page per post in content/blog/*.md
  blog/index.html      list of posts
  blog/feed.xml        RSS feed of posts
  privacy.html, terms.html, delete-account.html, 404.html  (from content/pages)
  index.html           refreshes the blog cards, FAQ and structured data
  sitemap.xml, robots.txt

To add a blog post: copy a file in content/blog, change the top part
(title, description, date …) and the text, then push. GitHub runs this script.
"""
import html, json, math, re
from datetime import date, datetime
from email.utils import format_datetime
from pathlib import Path
import markdown

SITE = 'https://verumvine.co.za'
ROOT = Path(__file__).resolve().parent.parent
AUTHOR = 'Enos Mojela'
EMAIL = 'emojela@yahoo.com'
TEMPLATE = (ROOT / 'tools/page-template.html').read_text(encoding='utf-8')
esc = lambda s: html.escape(str(s), quote=True)

ORG = {
    '@type': 'Organization', '@id': f'{SITE}/#organization',
    'name': 'VerumVine', 'url': f'{SITE}/',
    'logo': {'@type': 'ImageObject', 'url': f'{SITE}/assets/logo.png', 'width': 192, 'height': 192},
    'slogan': 'Rooted in Truth. Connected in Faith.',
    'description': 'VerumVine is a free Christian community app for South Africa: church services, prayer requests, fellowship groups and Christian opportunities in one safe place.',
    'email': EMAIL,
    'founder': {'@type': 'Person', 'name': AUTHOR},
    'areaServed': {'@type': 'Country', 'name': 'South Africa'},
    'contactPoint': {'@type': 'ContactPoint', 'contactType': 'customer support', 'email': EMAIL,
                     'areaServed': 'ZA', 'availableLanguage': ['English']},
}
WEBSITE = {'@type': 'WebSite', '@id': f'{SITE}/#website', 'name': 'VerumVine', 'url': f'{SITE}/',
           'inLanguage': 'en-ZA', 'publisher': {'@id': f'{SITE}/#organization'}}


def ld(*items):
    data = {'@context': 'https://schema.org', '@graph': list(items)}
    return '  <script type="application/ld+json">\n' + json.dumps(data, ensure_ascii=False, indent=1) + '\n  </script>'


def crumbs(*pairs):
    """pairs of (name, url) → BreadcrumbList schema + visible breadcrumb."""
    schema = {'@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': u} for i, (n, u) in enumerate(pairs)]}
    parts = []
    for i, (n, u) in enumerate(pairs):
        last = i == len(pairs) - 1
        parts.append(f'<span aria-current="page" class="text-slate-700">{esc(n)}</span>' if last
                     else f'<a href="{u.replace(SITE, "") or "/"}" class="hover:text-vine-blue">{esc(n)}</a>')
    nav = ('    <nav aria-label="Breadcrumb" class="max-w-4xl mx-auto mb-4 text-sm text-slate-600 flex flex-wrap gap-2">'
           + ' <span aria-hidden="true">›</span> '.join(parts) + '</nav>')
    return schema, nav


def page(path, *, title, desc, canonical, content, schema='', breadcrumb='', after='', og_type='website',
         robots='index, follow, max-image-preview:large', head_extra='', og_title=None):
    out = (TEMPLATE.replace('{{TITLE}}', esc(title)).replace('{{DESC}}', esc(desc))
           .replace('{{CANONICAL}}', canonical).replace('{{ROBOTS}}', robots).replace('{{OG_TYPE}}', og_type)
           .replace('{{OG_TITLE}}', esc(og_title or title)).replace('{{HEAD_EXTRA}}', head_extra)
           .replace('{{SCHEMA}}', schema).replace('{{BREADCRUMB}}', breadcrumb)
           .replace('{{CONTENT}}', content).replace('{{AFTER}}', after))
    (ROOT / path).parent.mkdir(parents=True, exist_ok=True)
    (ROOT / path).write_text(out, encoding='utf-8')
    print('wrote', path)


def nice_date(d):
    return f'{d.day} {d:%B %Y}'


# ---------------------------------------------------------------- blog posts
def read_post(p):
    raw = p.read_text(encoding='utf-8')
    m = re.match(r'^---\n(.*?)\n---\n(.*)$', raw, re.S)
    meta = dict(line.split(':', 1) for line in m.group(1).splitlines() if ':' in line)
    meta = {k.strip(): v.strip() for k, v in meta.items()}
    body_md = m.group(2).strip()
    words = len(re.findall(r'\w+', body_md))
    return {
        'slug': p.stem, 'title': meta['title'], 'seo_title': meta.get('seo_title', meta['title']),
        'description': meta['description'], 'date': date.fromisoformat(meta['date']),
        'keywords': meta.get('keywords', ''), 'image': meta.get('image', '/assets/og-image.jpg'),
        'html': markdown.markdown(body_md), 'minutes': max(1, math.ceil(words / 220)),
        'url': f'{SITE}/blog/{p.stem}.html',
    }


posts = sorted((read_post(p) for p in (ROOT / 'content/blog').glob('*.md')),
               key=lambda x: (x['date'], x['title']), reverse=True)


def card(p, heading='h3'):
    return f'''          <article class="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col">
            <p class="text-xs text-slate-500"><time datetime="{p['date'].isoformat()}">{nice_date(p['date'])}</time> · {p['minutes']} min read</p>
            <{heading} class="font-bold text-lg text-vine-navy mt-2 leading-snug"><a href="/blog/{p['slug']}.html" class="hover:text-vine-blue">{esc(p['title'])}</a></{heading}>
            <p class="text-sm text-slate-600 mt-2 leading-relaxed flex-1">{esc(p['description'])}</p>
            <a href="/blog/{p['slug']}.html" class="mt-4 text-sm font-bold text-vine-blue hover:text-vine-navy" aria-label="Read: {esc(p['title'])}">Read the article →</a>
          </article>'''


for p in posts:
    others = [o for o in posts if o['slug'] != p['slug']][:2]
    bc_schema, bc_nav = crumbs(('Home', f'{SITE}/'), ('Blog', f'{SITE}/blog/'), (p['title'], p['url']))
    posting = {
        '@type': 'BlogPosting', '@id': p['url'] + '#article', 'headline': p['title'],
        'description': p['description'], 'datePublished': p['date'].isoformat(), 'dateModified': p['date'].isoformat(),
        'author': {'@type': 'Person', 'name': AUTHOR}, 'publisher': {'@id': f'{SITE}/#organization'},
        'image': SITE + p['image'], 'mainEntityOfPage': p['url'], 'inLanguage': 'en-ZA',
        'keywords': p['keywords'], 'isPartOf': {'@id': f'{SITE}/blog/#blog'},
    }
    content = f'''      <header>
        <p class="text-xs font-bold uppercase tracking-wider text-vine-blue">VerumVine blog</p>
        <h1 class="text-3xl sm:text-4xl font-extrabold text-vine-navy mt-2 leading-tight">{esc(p['title'])}</h1>
        <p class="text-sm text-slate-500 mt-3"><time datetime="{p['date'].isoformat()}">{nice_date(p['date'])}</time> · By {AUTHOR} · {p['minutes']} min read</p>
      </header>
      <div class="legal mt-6">
{p['html']}
      </div>
      <aside class="mt-10 rounded-2xl bg-vine-navy text-white p-6 sm:p-8">
        <p class="text-lg font-extrabold">Be among the first on VerumVine</p>
        <p class="text-sky-100 mt-1 text-sm">Free for every believer. Launching first in South Africa on Android.</p>
        <a href="/#waitlist" class="inline-flex mt-4 px-5 py-2.5 rounded-xl bg-vine-gold text-vine-navy font-bold text-sm hover:bg-amber-300">Join the early access waitlist</a>
      </aside>'''
    after = ''
    if others:
        after = ('    <section class="max-w-4xl mx-auto mt-10" aria-labelledby="more-title">\n'
                 '      <h2 id="more-title" class="text-2xl font-extrabold text-vine-navy mb-4">More from the blog</h2>\n'
                 '      <div class="grid md:grid-cols-2 gap-6">\n' + '\n'.join(card(o) for o in others) + '\n      </div>\n    </section>')
    page(f'blog/{p["slug"]}.html', title=f'{p["seo_title"]} | VerumVine Blog', og_title=p['title'],
         desc=p['description'], canonical=p['url'], content=content, after=after, og_type='article',
         head_extra=(f'\n  <meta name="author" content="{AUTHOR}" />'
                     f'\n  <meta property="article:published_time" content="{p["date"].isoformat()}" />'
                     f'\n  <meta name="keywords" content="{esc(p["keywords"])}" />'),
         schema=ld(ORG, WEBSITE, posting, bc_schema), breadcrumb=bc_nav)

# blog index
bc_schema, bc_nav = crumbs(('Home', f'{SITE}/'), ('Blog', f'{SITE}/blog/'))
blog_schema = {'@type': 'Blog', '@id': f'{SITE}/blog/#blog', 'name': 'VerumVine blog', 'url': f'{SITE}/blog/',
               'description': 'Articles on Christian family life, prayer and church community in South Africa.',
               'inLanguage': 'en-ZA', 'publisher': {'@id': f'{SITE}/#organization'},
               'blogPost': [{'@type': 'BlogPosting', 'headline': p['title'], 'url': p['url'],
                             'datePublished': p['date'].isoformat()} for p in posts]}
page('blog/index.html', title='VerumVine Blog – Faith, Family and Christian Community',
     desc='Articles on Christian family life, prayer, finding a church and growing in faith together, from the team behind VerumVine.',
     canonical=f'{SITE}/blog/',
     content=('      <h1 class="text-3xl sm:text-4xl font-extrabold text-vine-navy">The VerumVine blog</h1>\n'
              '      <p class="text-slate-600 mt-3">Faith, family and Christian community in South Africa.</p>\n'
              '      <div class="grid md:grid-cols-2 gap-6 mt-8">\n' + '\n'.join(card(p, 'h2') for p in posts) + '\n      </div>'),
     schema=ld(ORG, WEBSITE, blog_schema, bc_schema), breadcrumb=bc_nav)

# RSS feed
items = '\n'.join(f'''  <item>
    <title>{esc(p['title'])}</title>
    <link>{p['url']}</link>
    <guid>{p['url']}</guid>
    <pubDate>{format_datetime(datetime(p['date'].year, p['date'].month, p['date'].day, 8, 0))}</pubDate>
    <description>{esc(p['description'])}</description>
  </item>''' for p in posts)
(ROOT / 'blog/feed.xml').write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>VerumVine blog</title>
  <link>{SITE}/blog/</link>
  <description>Faith, family and Christian community in South Africa.</description>
  <language>en-za</language>
{items}
</channel>
</rss>
''', encoding='utf-8')
print('wrote blog/feed.xml')

# ---------------------------------------------------------------- other pages
PAGES = {
    'privacy': ('Privacy Policy | VerumVine', 'How VerumVine collects, uses and protects your personal information under POPIA, and the choices you have.'),
    'terms': ('Terms of Use | VerumVine', 'The rules for using the VerumVine Christian community app and website.'),
    'delete-account': ('Delete Your Account | VerumVine', 'How to delete your VerumVine account and all your data, in the app or by sending us a request.'),
}
for slug, (title, desc) in PAGES.items():
    frag = (ROOT / f'content/pages/{slug}.html').read_text(encoding='utf-8')
    name = title.split(' |')[0]
    bc_schema, bc_nav = crumbs(('Home', f'{SITE}/'), (name, f'{SITE}/{slug}.html'))
    webpage = {'@type': 'WebPage', '@id': f'{SITE}/{slug}.html', 'name': name, 'description': desc,
               'url': f'{SITE}/{slug}.html', 'inLanguage': 'en-ZA', 'isPartOf': {'@id': f'{SITE}/#website'}}
    page(f'{slug}.html', title=title, desc=desc, canonical=f'{SITE}/{slug}.html', content=frag,
         schema=ld(ORG, WEBSITE, webpage, bc_schema), breadcrumb=bc_nav)

page('404.html', title='Page not found | VerumVine', desc='This page could not be found.',
     canonical=f'{SITE}/404.html', robots='noindex, follow',
     content=(ROOT / 'content/pages/404.html').read_text(encoding='utf-8'))

# ---------------------------------------------------------------- home page
idx = (ROOT / 'index.html').read_text(encoding='utf-8')


def between(text, name, new):
    """Replace what sits between <!--NAME--> and <!--/NAME--> (adds the end marker the first time)."""
    if f'<!--/{name}-->' not in text:
        text = text.replace(f'<!--{name}-->', f'<!--{name}-->\n<!--/{name}-->', 1)
    return re.sub(rf'<!--{name}-->.*?<!--/{name}-->', lambda _: f'<!--{name}-->\n{new}\n<!--/{name}-->', text, flags=re.S)


faq = json.loads((ROOT / 'content/faq.json').read_text(encoding='utf-8'))
faq_html = '\n'.join(f'''          <details class="faq group bg-white border border-slate-200 rounded-2xl shadow-sm">
            <summary class="flex justify-between items-center gap-4 cursor-pointer p-5 font-bold text-vine-navy">{esc(f['q'])}<span class="faq-icon text-vine-blue text-xl leading-none" aria-hidden="true">+</span></summary>
            <p class="px-5 pb-5 -mt-1 text-slate-700 leading-relaxed">{esc(f['a'])}</p>
          </details>''' for f in faq)
app = {
    '@type': 'MobileApplication', '@id': f'{SITE}/#app', 'name': 'VerumVine', 'url': f'{SITE}/',
    'operatingSystem': 'Android', 'applicationCategory': 'SocialNetworkingApplication',
    'description': 'Watch church services live, share prayer requests, join church groups and connect with believers across South Africa.',
    'image': f'{SITE}/assets/logo.png', 'inLanguage': 'en-ZA', 'countriesSupported': 'ZA',
    'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'ZAR'},
    'publisher': {'@id': f'{SITE}/#organization'},
}
faq_schema = {'@type': 'FAQPage', '@id': f'{SITE}/#faq', 'mainEntity': [
    {'@type': 'Question', 'name': f['q'], 'acceptedAnswer': {'@type': 'Answer', 'text': f['a']}} for f in faq]}
home_page = {'@type': 'WebPage', '@id': f'{SITE}/#webpage', 'url': f'{SITE}/',
             'name': 'VerumVine – Christian Community App for South Africa', 'inLanguage': 'en-ZA',
             'isPartOf': {'@id': f'{SITE}/#website'}, 'about': {'@id': f'{SITE}/#app'},
             'primaryImageOfPage': f'{SITE}/assets/og-image.jpg'}

idx = between(idx, 'BLOG_CARDS', '\n'.join(card(p) for p in posts[:3]))
idx = between(idx, 'FAQ_ITEMS', faq_html)
idx = between(idx, 'SCHEMA', ld(ORG, WEBSITE, home_page, app, faq_schema))
(ROOT / 'index.html').write_text(idx, encoding='utf-8')
print('updated index.html')

# ---------------------------------------------------------------- sitemap + robots
today = max(p['date'] for p in posts).isoformat() if posts else date.today().isoformat()
urls = [(f'{SITE}/', today, '1.0'), (f'{SITE}/blog/', today, '0.8')]
urls += [(p['url'], p['date'].isoformat(), '0.7') for p in posts]
urls += [(f'{SITE}/{s}.html', today, '0.3') for s in PAGES]
(ROOT / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n'
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + '\n'.join(f'  <url><loc>{u}</loc><lastmod>{d}</lastmod><priority>{pr}</priority></url>' for u, d, pr in urls)
    + '\n</urlset>\n', encoding='utf-8')
(ROOT / 'robots.txt').write_text(f'User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n', encoding='utf-8')
print('wrote sitemap.xml, robots.txt')
