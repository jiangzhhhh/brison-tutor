"""Offline integrity checks for the 2022 grade 2 Chinese appendix corpus."""
import hashlib
import json
from collections import defaultdict
from pathlib import Path

root = Path(__file__).resolve().parent
scope = json.loads((root / 'scope.json').read_text(encoding='utf-8'))
lessons = scope['lessons']
rows = [json.loads(line) for line in (root / 'characters.jsonl').read_text(encoding='utf-8').splitlines()]
chars = {row['character']: row for row in rows}


def check(condition, context):
    if not condition:
        raise ValueError(context)


check(len(chars) == len(rows) == 594, '字头缺失或重复')
check(len({lesson['id'] for lesson in lessons}) == len(lessons) == 36, '课次缺失或重复')
check(set(scope['pages']) == {str(n) for n in range(111, 121)}, '页码')
for page, digest in scope['pages'].items():
    path = root / 'raw' / (page + '.png')
    check(hashlib.sha256(path.read_bytes()).hexdigest() == digest, path)

sounds = defaultdict(set)
by_sound = defaultdict(set)
roles = {'recognize': set(), 'write': set()}
extra = []
words = []
for lesson in lessons:
    name = lesson['lesson']
    check(1 <= lesson['unit'] <= 8, name)
    for role, seen in roles.items():
        letters, readings = lesson[role], lesson[role + 'Pinyin']
        check(len(letters) == len(readings), (name, role))
        for char, sound in zip(letters, readings):
            check(char not in seen, (role, char))
            seen.add(char)
            sounds[char].add(sound)
    for char, sound in lesson['additionalReadings'].items():
        sounds[char].add(sound)
        extra.append((char, sound))
    words.extend(lesson['words'])

check(len(roles['recognize']) == 450 and len(roles['write']) == 250, '附表数量')
check(len(roles['recognize'] & roles['write']) == 120, '两表交集')
check(len(extra) == 23 and ('闷', 'mèn') in extra, '蓝色多音字')
check(len(words) == 225 and sum(bool(x['words']) for x in lessons) == 26, '词语表')
check(set(sounds) == set(chars) and sum(map(len, sounds.values())) == 602, '字音覆盖')
for char, readings in sounds.items():
    for sound in readings:
        by_sound[sound].add(char)

for char, row in chars.items():
    check(len(char) == 1 and row['structure'].endswith('结构') and row['radical'], char)
    check(0 < row['radicalStrokes'] <= row['strokeCount'] == len(row['strokeOrder']), char)
    check(all(s and s.isalpha() for s in row['strokeOrder']), char)
    check(set(row['examples']) == sounds[char] == set(row['homophones']), char)
    for sound, examples in row['examples'].items():
        check(len(set(examples)) == 2 and all(char in w for w in examples), (char, examples))
        check(set(row['homophones'][sound]) == by_sound[sound] - {char}, (char, sound))
    check(char not in row['similar'], char)
    for other in row['similar']:
        check(other not in chars or char in chars[other]['similar'], (char, other))
print('校验通过。36 个课次，594 个字，602 个字音组合，225 条教材词语，10 张附表原页图。')
