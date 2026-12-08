#!/usr/bin/env bash
# 단일 HTML 버전 빌드 (Godot 없이 브라우저에서 바로 실행). 결과: web/fart_battle.html
set -euo pipefail
cd "$(dirname "$0")/.."
python3 - <<'PY'
import json
f = json.load(open('data/fighters.json', encoding='utf-8'))
data = {'player': f['player'], 'opponents': f['opponents'], 'stages': f.get('stages', []),
        'foods': json.load(open('data/foods.json', encoding='utf-8'))['foods'],
        'balance': json.load(open('data/balance.json', encoding='utf-8'))}
tpl = open('web/template.html', encoding='utf-8').read()
import base64, glob, os
sounds = {}
for f in sorted(glob.glob('web/sounds/*.mp3')):
    k, i = os.path.basename(f)[:-4].rsplit('_', 1)
    sounds.setdefault(k, []).append(base64.b64encode(open(f, 'rb').read()).decode())
banners = {}
mime = {'png': 'image/png', 'jpg': 'image/jpeg', 'jpeg': 'image/jpeg', 'gif': 'image/gif', 'webp': 'image/webp'}
for f in sorted(glob.glob('web/banners/*')):
    name, ext = os.path.basename(f).rsplit('.', 1)
    if ext.lower() in mime: banners[name] = 'data:' + mime[ext.lower()] + ';base64,' + base64.b64encode(open(f, 'rb').read()).decode()
out = tpl.replace('__BANNERS__', json.dumps(banners)).replace('__SOUNDS__', json.dumps(sounds)).replace('__DATA__', json.dumps(data, ensure_ascii=False)).replace('__QRCODE__', open('web/vendor/qrcode.js', encoding='utf-8').read())
open('web/fart_battle.html', 'w', encoding='utf-8').write(out)
print('web/fart_battle.html', len(out.encode()), 'bytes')
PY
