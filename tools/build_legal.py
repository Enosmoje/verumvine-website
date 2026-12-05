"""Copies the app's Privacy Policy and Terms (src/legal/*.ts) into the website,
so the website and the app always say the same thing.

  python3 tools/build_legal.py C:/verumvine/verumvine
  python3 tools/build_site.py
"""
import html, json, re, sys
from pathlib import Path
import markdown

APP = Path(sys.argv[1] if len(sys.argv) > 1 else '../verumvine')
ROOT = Path(__file__).resolve().parent.parent

for slug, title in [('privacy', 'Privacy Policy'), ('terms', 'Terms of Use')]:
    src = (APP / f'src/legal/{slug}.ts').read_text(encoding='utf-8')
    updated = re.search(r"export const UPDATED = '([^']*)'", src).group(1)
    md = json.loads(re.search(r'export default (".*");\s*$', src, re.S).group(1))
    body = markdown.markdown(md, extensions=['tables'])
    body = body.replace('<table>', '<div class="table-wrap"><table>').replace('</table>', '</table></div>')
    # links between the two documents point to the website pages
    body = re.sub(r'href="(?:https://verumvine\.co\.za)?/?(privacy|terms)"', r'href="/\1.html"', body)
    frag = (f'      <h1 class="text-3xl sm:text-4xl font-extrabold text-vine-navy">{html.escape(title)}</h1>\n'
            f'      <p class="text-sm text-slate-500 mt-2">Last updated: {html.escape(updated)}</p>\n'
            f'      <div class="legal mt-6">\n{body}\n      </div>\n')
    (ROOT / f'content/pages/{slug}.html').write_text(frag, encoding='utf-8')
    print('wrote', f'content/pages/{slug}.html')
