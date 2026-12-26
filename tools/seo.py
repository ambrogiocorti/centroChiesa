#!/usr/bin/env python3
"""SEO del sito: meta Open Graph, canonical e dati strutturati in ogni pagina, sitemap.xml e robots.txt.

    python3 tools/seo.py

Legge <title> e <meta name="description"> di ogni pagina .html nella radice e
rigenera il blocco tra <!-- SEO --> e <!-- /SEO -->. Rieseguirlo dopo aver
aggiunto una pagina o cambiato un titolo/descrizione.
"""
import datetime
import glob
import html
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'https://centro-chiesa.it/'
IMAGE = BASE + 'assets/img/og-image.jpg'
NAME = 'Pane e Parola'

# Pagine con contenuto che dipende dall'indirizzo: canonical sulla pagina generica, fuori dalla sitemap
NOINDEX = {'offline.html', '404.html'}  # pagine mostrate solo senza connessione o a un indirizzo sbagliato
DYNAMIC = {'capitolo.html', 'dettaglio-chiesa.html', 'lezione-catechismo.html', 'introduzione.html'}
# Priorità nella sitemap
PRIORITY = {'index.html': '1.0', 'giorno.html': '0.9', 'ore.html': '0.9', 'messa.html': '0.8', 'bibbia.html': '0.9', 'preghiere.html': '0.8',
            'paramenti.html': '0.8', 'chiesa.html': '0.8', 'calendario.html': '0.8', 'glossario.html': '0.7', 'santi.html': '0.8', 'catechismo.html': '0.8', 'cerca.html': '0.5'}
CHANGEFREQ = {'index.html': 'daily', 'giorno.html': 'daily', 'ore.html': 'daily'}


def url_of(page):
    return BASE if page == 'index.html' else BASE + page


def block(page, title, desc):
    url = url_of(page)
    ld = {'@context': 'https://schema.org'}
    if page == 'index.html':
        ld['@graph'] = [
            {'@type': 'WebSite', '@id': BASE + '#website', 'url': BASE, 'name': NAME, 'inLanguage': 'it-IT',
             'description': desc,
             'potentialAction': {'@type': 'SearchAction', 'target': BASE + 'cerca.html?q={search_term_string}',
                                 'query-input': 'required name=search_term_string'}},
            {'@type': 'Organization', '@id': BASE + '#organization', 'name': NAME, 'url': BASE,
             'logo': BASE + 'assets/img/logo.svg'}]
    else:
        short = title.split(' – ')[0]
        ld.update({'@type': 'WebPage', 'name': title, 'url': url, 'description': desc, 'inLanguage': 'it-IT',
                   'isPartOf': {'@type': 'WebSite', 'name': NAME, 'url': BASE},
                   'breadcrumb': {'@type': 'BreadcrumbList', 'itemListElement': [
                       {'@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': BASE},
                       {'@type': 'ListItem', 'position': 2, 'name': short, 'item': url}]}})
    e = lambda s: html.escape(s, quote=True)
    dynamic = page in DYNAMIC
    lines = [
        '<!-- SEO -->',
        None if dynamic else '<link rel="canonical" href="%s">' % url,
        '<meta property="og:site_name" content="%s">' % NAME,
        '<meta property="og:locale" content="it_IT">',
        '<meta property="og:type" content="website">',
        '<meta property="og:title" content="%s">' % e(title),
        '<meta property="og:description" content="%s">' % e(desc),
        None if dynamic else '<meta property="og:url" content="%s">' % url,
        '<meta property="og:image" content="%s">' % IMAGE,
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        '<meta name="twitter:card" content="summary_large_image">',
        '<meta name="theme-color" content="#0f5fd6">',
        '<script type="application/ld+json">%s</script>' % json.dumps(ld, ensure_ascii=False),
        '<!-- /SEO -->',
    ]
    return '\n'.join('    ' + l for l in lines if l)


def main():
    pages = sorted(os.path.basename(p) for p in glob.glob(os.path.join(ROOT, '*.html')))
    for page in pages:
        if page in NOINDEX:
            continue
        path = os.path.join(ROOT, page)
        s = open(path, encoding='utf-8').read()
        title = html.unescape(re.search(r'<title[^>]*>(.*?)</title>', s, re.S).group(1).strip())
        m = re.search(r'<meta name="description" content="([^"]*)">', s)
        desc = html.unescape(m.group(1)) if m else title
        s = re.sub(r'\n?[ \t]*<!-- SEO -->.*?<!-- /SEO -->', '', s, flags=re.S)
        s = re.sub(r'\n?[ \t]*<meta property="og:[^"]*" content="[^"]*">', '', s)
        anchor = m.group(0) if m else re.search(r'<title[^>]*>.*?</title>', s, re.S).group(0)
        s = s.replace(anchor, anchor + '\n' + block(page, title, desc), 1)
        open(path, 'w', encoding='utf-8').write(s)

    today = datetime.date.today().isoformat()
    urls = [(url_of(p), PRIORITY.get(p, '0.6'), CHANGEFREQ.get(p, 'monthly')) for p in pages if p not in DYNAMIC and p not in NOINDEX]
    libri = json.load(open(os.path.join(ROOT, 'assets', 'data', 'libri.json'), encoding='utf-8'))
    intro = json.load(open(os.path.join(ROOT, 'assets', 'data', 'introduzioni.json'), encoding='utf-8'))
    for k in intro:
        urls.append((BASE + 'introduzione.html?id=' + k, '0.5', 'yearly'))
    for g in libri['gruppi']:
        for b in g['libri']:
            for c in range(1, b['capitoli'] + 1):
                urls.append((BASE + 'capitolo.html?libro=%s&cap=%d' % (b['id'], c), '0.4', 'yearly'))
    chiesa = json.load(open(os.path.join(ROOT, 'assets', 'data', 'chiesa.json'), encoding='utf-8'))
    for k in chiesa:
        urls.append((BASE + 'dettaglio-chiesa.html?id=' + k, '0.5', 'monthly'))
    cat = json.load(open(os.path.join(ROOT, 'assets', 'data', 'catechismo.json'), encoding='utf-8'))
    for a in cat['anni']:
        for l in a.get('lezioni', []):
            urls.append((BASE + 'lezione-catechismo.html?lezione=' + l['id'], '0.5', 'monthly'))
    with open(os.path.join(ROOT, 'sitemap.xml'), 'w', encoding='utf-8') as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
        for u, pr, cf in urls:
            f.write('  <url><loc>%s</loc><lastmod>%s</lastmod><changefreq>%s</changefreq><priority>%s</priority></url>\n'
                    % (html.escape(u), today, cf, pr))
        f.write('</urlset>\n')
    with open(os.path.join(ROOT, 'robots.txt'), 'w', encoding='utf-8') as f:
        f.write('User-agent: *\nAllow: /\nDisallow: /admin/\n\nSitemap: %ssitemap.xml\n' % BASE)
    print('pagine', len(pages), 'url nella sitemap', len(urls))


if __name__ == '__main__':
    main()
