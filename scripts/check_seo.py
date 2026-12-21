"""Run python3 scripts/check_seo.py after npm run build. No external requests."""
from collections import Counter
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser
import xml.etree.ElementTree as ET

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else 'dist')
BASE = 'https://www.gpaul.xyz/'
errors = []


def check(ok, message):
    if not ok:
        errors.append(message)


class Page(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.tags = []
        self.ids = set()
        self.text = {'title': '', 'h1': ''}
        self.data = []
        self.field = None
        self.feed(source)
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.tags.append((tag, a))
        if 'id' in a:
            self.ids.add(a['id'])
        if tag in self.text:
            self.field = tag
        if tag == 'script' and a.get('type') == 'application/ld+json':
            self.field = 'schema'

    def handle_endtag(self, tag):
        if tag == self.field or tag == 'script':
            self.field = None

    def handle_data(self, data):
        if self.field == 'schema':
            obj = json.loads(data)
            self.data.extend(obj.get('@graph', [obj]))
        elif self.field:
            self.text[self.field] += data

    def select(self, tag, **attrs):
        return [a for t, a in self.tags if t == tag and all(a.get(k) == v for k, v in attrs.items())]


def canonical(file):
    name = file.relative_to(ROOT).as_posix()
    return BASE + name.removesuffix('index.html')


pages = {canonical(f): Page(f.read_text()) for f in ROOT.rglob('*.html')}
check(BASE in pages, 'Missing homepage')
sitemap = ET.parse(ROOT / 'sitemap.xml').getroot()
locations = {entry.findtext('{*}loc'): entry for entry in sitemap}
check(len(locations) == len(sitemap), 'Duplicate sitemap URL')
check(pages.keys() == locations.keys(), f'Sitemap mismatch: {pages.keys() ^ locations.keys()}')
robots = RobotFileParser()
robots.parse((ROOT / 'robots.txt').read_text().splitlines())
check(robots.site_maps() == [BASE + 'sitemap.xml'], 'Wrong sitemap declaration')
bots = ['Googlebot', 'Bingbot', 'YandexBot', 'OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot', 'Applebot']
llms = set(re.findall(r'\]\((https://www\.gpaul\.xyz/[^)]*)\)', (ROOT / 'llms.txt').read_text()))
check(not (pages.keys() - llms), f'Missing llms.txt links: {pages.keys() - llms}')
for url in llms - pages.keys():
    check((ROOT / url.removeprefix(BASE)).is_file(), 'Missing resource ' + url)

graph = {url: set() for url in pages}
titles, descriptions = [], []
links = 0
for url, page in pages.items():
    check(all(robots.can_fetch(bot, url) for bot in bots), 'Access policy ' + url)
    path = url.removeprefix(BASE)
    lang = 'ru' if path.startswith('ru/') else 'en'
    en = BASE + path.removeprefix('ru/')
    ru = BASE + 'ru/' + path.removeprefix('ru/')
    expected = {'en': en, 'ru': ru, 'x-default': en}
    check(page.select('html', lang=lang), 'Wrong language ' + url)
    check(len(page.select('h1')) == 1 and page.text['h1'].strip(), 'Invalid h1 ' + url)
    check(len(page.select('title')) == 1 and page.text['title'].strip(), 'Invalid title ' + url)
    titles.append(page.text['title'])
    desc = page.select('meta', name='description')
    check(len(desc) == 1 and desc[0].get('content'), 'Missing description ' + url)
    descriptions.extend(m.get('content') for m in desc)
    check([a.get('href') for a in page.select('link', rel='canonical')] == [url], 'Canonical ' + url)
    check(page.select('meta', property='og:url', content=url), 'OG mismatch ' + url)
    if url == BASE:
        tags = page.select('meta', name='business-profile-verification')
        check(len(tags) == 1 and tags[0].get('content'), 'Missing business profile verification')
    if path in ('', 'ru/'):
        services = ['strategy', 'cjm', 'products', 'ecommerce', 'ai']
        tabs = page.select('button', **{'class': 'service-tab'})
        panels = page.select('section', **{'class': 'service-panel'})
        check([tab.get('id') for tab in tabs] == ['service-' + s for s in services],
              'Missing or mismatched service link targets ' + url)
        check([p.get('id') for p in panels] == ['panel-' + s for s in services],
              'Missing service content ' + url)
        check(all(tab.get('aria-expanded') == 'false' for tab in tabs),
              'Services should start collapsed ' + url)
        slides = page.select('a', **{'class': 'arch-slide'})
        catalog = {u for u in pages if u.startswith(url + 'case-')}
        check(len(slides) == len(catalog) == 8 and
              {urljoin(url, a['href']) for a in slides} == catalog, 'Incomplete project arch ' + url)
        check([a['href'] for a in slides if 'hidden' not in a] == ['case-monoblend.html'],
              'Expected Monoblend as initial project ' + url)
        check(page.select('a', href='cases.html'), 'Missing catalog link ' + url)
        for tab, panel in zip(tabs, panels):
            check(tab.get('aria-controls') == panel.get('id') and
                  panel.get('aria-labelledby') == tab.get('id'), 'Invalid service tab ' + url)
        check(len(page.select('ol', **{'class': 'service-steps'})) == len(services),
              'Missing service steps in static HTML ' + url)
    for tag in page.select('meta', property='og:image'):
        check((ROOT / tag['content'].removeprefix(BASE)).is_file(), 'Missing preview ' + url)
    for img in page.select('img'):
        check('alt' in img, 'No alt attribute ' + url)
        if 'srcset' in img:
            for part in img['srcset'].split(','):
                alternate = urljoin(url, part.split()[0])
                check((ROOT / alternate.removeprefix(BASE)).is_file(), 'Missing srcset ' + alternate)
    directives = ','.join(m.get('content', '') for m in page.select('meta', name='robots')).lower()
    check(not re.search(r'noindex|nofollow|nosnippet|none|max-snippet:0', directives), 'Robots ' + url)
    actual = {a['hreflang']: a.get('href') for a in page.select('link', rel='alternate') if 'hreflang' in a}
    check(actual == expected, 'HTML alternates ' + url)
    xml = {e.get('hreflang'): e.get('href') for e in locations.get(url, []) if e.tag.endswith('}link')}
    check(xml == expected, 'Sitemap alternates ' + url)
    check(any(urljoin(url, a['href']) == (ru if lang == 'en' else en)
              for a in page.select('a') if a.get('hreflang')), 'No direct language link ' + url)
    types = {node.get('@type'): node for node in page.data}
    check(types.get('Person', {}).get('@id') == BASE + '#person', 'Author ' + url)
    if path.removeprefix('ru/').startswith('case-'):
        check('full' in page.ids and 'result' in page.ids and page.select('img'), 'Incomplete case ' + url)
        check(types.get('Article', {}).get('url') == url and 'BreadcrumbList' in types, 'Article markup ' + url)
    if path.endswith('case-monoblend.html'):
        for target in ['newtothestreet.com/', 'youtube.com/watch', 'investingnews.com/']:
            check(any(target in a.get('href', '') for a in page.select('a')), 'Missing media link ' + target)
    for tag, a in page.tags:
        if tag not in ('a', 'link', 'script', 'img', 'source'):
            continue
        dest = a.get('href') or a.get('src')
        if not dest:
            continue
        resolved = urljoin(url, dest)
        if not resolved.startswith(BASE):
            continue
        links += 1
        parts = urlsplit(resolved)
        target = BASE + parts.path.lstrip('/')
        if target in pages:
            if tag == 'a':
                graph[url].add(target)
            if parts.fragment:
                check(parts.fragment in pages[target].ids, 'Broken anchor ' + resolved)
        else:
            check((ROOT / parts.path.lstrip('/')).is_file(), 'Missing ' + resolved + ' from ' + url)

for label, values in [('title', titles), ('description', descriptions)]:
    check(all(n == 1 for n in Counter(values).values()), 'Duplicate ' + label)
seen = {BASE}
while True:
    found = seen.union(*(graph.get(u, set()) for u in seen))
    if found == seen:
        break
    seen = found
check(not pages.keys() - seen, f'Orphan pages: {pages.keys() - seen}')
print(f'{len(pages)} pages, {len(locations)} sitemap URLs, {links} internal references, '
      f'{len(seen)} reachable from home, {len(bots)} crawler policies, {len(errors)} errors')
if errors:
    raise SystemExit('\n'.join(errors))
