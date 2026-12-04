"""Builds privacy.html and terms.html from the app's legal text (src/legal/*.ts),
so the website and the app always say the same thing.
Usage: python3 tools/build_legal.py /path/to/app"""
import json, re, sys, html
import markdown

APP = sys.argv[1] if len(sys.argv) > 1 else '../verumvine'
TEMPLATE = open('tools/page-template.html', encoding='utf-8').read()

def read_ts(path):
    src = open(path, encoding='utf-8').read()
    updated = re.search(r"export const UPDATED = '([^']*)'", src).group(1)
    body = json.loads(re.search(r'export default (".*");\s*$', src, re.S).group(1))
    return updated, body

for slug, title, desc in [
    ('privacy', 'Privacy Policy', 'How VerumVine collects, uses and protects your personal information under POPIA.'),
    ('terms', 'Terms of Use', 'The rules for using the VerumVine app and website.'),
]:
    updated, md = read_ts(f'{APP}/src/legal/{slug}.ts')
    body = markdown.markdown(md, extensions=['tables'])
    body = body.replace('<table>', '<div class="table-wrap"><table>').replace('</table>', '</table></div>')
    content = (f'<h1 class="text-3xl sm:text-4xl font-extrabold text-vine-navy">{html.escape(title)}</h1>'
               f'<p class="text-sm text-slate-500 mt-2">Last updated: {html.escape(updated)}</p>'
               f'<div class="legal mt-6">{body}</div>')
    page = (TEMPLATE.replace('{{TITLE}}', html.escape(title)).replace('{{DESC}}', html.escape(desc))
                    .replace('{{SLUG}}', slug).replace('{{CONTENT}}', content))
    open(f'{slug}.html', 'w', encoding='utf-8').write(page)
    print('wrote', f'{slug}.html')
