"""Fügt die Listen aus scripts/foods/*.txt in src/data/seedFoods.json ein (nur neue Namen).
Aufruf: python3 scripts/add-foods.py"""
import json, glob, sys, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = os.path.join(root, 'src/data/seedFoods.json')
seed = json.load(open(path, encoding='utf-8'))
have = {f"{f['unit']}|{f['name'].lower()}" for f in seed}
added, dup, warn = [], [], []
for fn in sorted(glob.glob(os.path.join(root, 'scripts/foods/*.txt'))):
    cat = None
    for ln, line in enumerate(open(fn, encoding='utf-8'), 1):
        line = line.strip()
        if not line or line.startswith('#'): continue
        if line.startswith('@'): cat = line[1:].strip(); continue
        stk = line.startswith('*')
        parts = line.lstrip('*').split('|')
        try:
            if stk:
                name, g, k, p, c, fa, fi = parts; grams = float(g)
            else:
                name, k, p, c, fa, fi = parts; grams = 100
            k, p, c, fa, fi = map(float, (k, p, c, fa, fi))
        except ValueError:
            sys.exit(f'{fn}:{ln}: Formatfehler: {line}')
        f = dict(category=cat, name=name.strip(), unit='stk' if stk else 'g', grams=round(grams) if grams else None,
                 kcal=round(k), protein=p, carbs=c, fat=fa, fiber=fi)
        key = f"{f['unit']}|{f['name'].lower()}"
        if key in have: dup.append(f['name']); continue
        have.add(key)
        est = 4 * p + 4 * c + 9 * fa + 2 * fi
        alc = cat == 'Getränke'
        if not alc and k > 20 and abs(est - k) / k > 0.25:
            warn.append(f"{f['name']}: kcal {k:.0f} vs Makros {est:.0f}")
        added.append(f)
seed.extend(added)
json.dump(seed, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
open(path, 'a').write('\n')
print(f'neu: {len(added)}, schon vorhanden: {len(dup)}, gesamt: {len(seed)}')
if dup: print('Duplikate:', dup)
for w in warn: print('PRÜFEN', w)
