#!/usr/bin/env python3
"""Schreibt in index.html zu jeder Spieldatei ihren Prüfwert (?v=…). So mischt ein Browser nie alte und neue Dateien. Vor jedem Veröffentlichen ausführen."""
import glob, hashlib, json, os, re
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
v = lambda f: f + '?v=' + hashlib.sha256(open(f, 'rb').read()).hexdigest()[:10]
L = sorted(glob.glob('js/**/*.js', recursive=True)) + ['vendor/three.core.js', 'vendor/three.module.js']
M = {'three': './' + v('vendor/three.module.js'), **{'./' + f: './' + v(f) for f in L}}
s = open('index.html', encoding='utf8').read()
s, a = re.subn(r'(<script type="importmap">).*?(</script>)', lambda m: m[1] + json.dumps({'imports': M}, separators=(',', ':')) + m[2], s, flags=re.S)
s, b = re.subn(r'css/style\.css(\?v=\w+)?', v('css/style.css'), s)
s, c = re.subn(r'src="js/main\.js(\?v=\w+)?"', 'src="' + v('js/main.js') + '"', s)
assert (a, b, c) == (1, 1, 1), (a, b, c)
open('index.html', 'w', encoding='utf8').write(s)
