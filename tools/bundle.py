"""Builds the Artifact copy of the app: the page body without its own document wrapper,
plus the stylesheet, scripts and the design guide as supporting files."""
import os, re, shutil, sys

ROOT, OUT = sys.argv[1], sys.argv[2]
if os.path.isdir(OUT):
    shutil.rmtree(OUT)
os.makedirs(OUT + '/css')
os.makedirs(OUT + '/js')

html = open(ROOT + '/index.html').read()
head = re.search(r'<head>(.*?)</head>', html, re.S).group(1)
body = re.search(r'<body>(.*?)</body>', html, re.S).group(1)
keep = [l for l in head.splitlines() if ('<title>' in l or 'stylesheet' in l or 'name="viewport"' in l)]
page = '\n'.join(l.strip() for l in keep) + '\n<style>#app { height: 100%; }</style>\n' + body
open(OUT + '/index.html', 'w').write(page)

shutil.copy(ROOT + '/css/app.css', OUT + '/css/app.css')
for f in os.listdir(ROOT + '/js'):
    shutil.copy(ROOT + '/js/' + f, OUT + '/js/' + f)
# supporting HTML pages are served as-is, so the guide gets its own doctype
open(OUT + '/guide.html', 'w').write('<!doctype html>\n' + open(ROOT + '/guide.html').read())
print(sorted(os.listdir(OUT + '/js')))
