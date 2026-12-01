from pathlib import Path

root = Path(__file__).resolve().parents[1]
brand = root / 'resources' / 'branding'
icons = root / 'resources' / 'icons'
shapes = [
    'M49 21A24 24 0 1 0 55 41V33H35V41H45A15 15 0 1 1 42 28Z',
    'M53 19 43 27Q27 16 20 32Q17 47 33 49Q42 51 47 42H35V34H57V43Q51 60 31 58Q11 55 10 36Q9 17 27 11Q44 7 53 19Z',
    'M53 19 45 27Q30 18 22 30Q16 43 29 49Q44 53 48 43H36V34H57V44Q53 57 38 59Q18 62 11 46Q4 28 18 16Q35 4 53 19Z',
    'M53 17 45 25A16 16 0 1 0 45 44H34V35H56V48Q48 59 33 59Q10 59 9 36Q7 17 25 10Q40 5 53 17Z',
    'M54 18 45 27Q37 20 28 23Q19 28 20 39Q22 50 33 50Q44 50 47 43H36V34H56V48Q49 60 33 60Q9 59 9 36Q9 17 26 11Q42 5 54 18Z',
    'M53 18 45 26A16 16 0 1 0 47 43H36V34H57V45Q51 60 34 60Q11 60 9 38Q8 17 28 10Q42 5 53 18Z'
]
details = [
    '<circle cx="32" cy="29" r="4"/><path d="M22 42Q26 32 36 33L31 40Z"/>',
    '<circle cx="30" cy="30" r="4"/><path d="M26 45Q31 34 43 31L42 36Z"/>',
    '<circle cx="33" cy="30" r="4"/><path d="M23 44Q27 33 37 35L34 41Z"/>',
    '<circle cx="29" cy="30" r="4"/><path d="M23 44Q29 34 40 31L41 36Z"/>',
    '<circle cx="32" cy="30" r="4"/><path d="M24 45Q29 35 39 32L43 35Z"/>',
    '<circle cx="31" cy="29" r="3.8"/><circle cx="42" cy="28" r="3.1"/><path d="M23 44Q29 34 40 33L42 38Q33 37 28 47Z"/>'
]
def mark(i, color):
    return f'<g fill="{color}"><path d="{shapes[i]}"/>{details[i]}</g>'
def svg(body, size='64 64'):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size}">{body}</svg>\n'

for i in range(6):
    (brand / 'concepts' / f'G-{i+1:02}.svg').write_text(svg(mark(i, '#fff') + '<title>Gruppey concept</title>'))
logo = mark(5, '#f5f5f5')
(brand / 'g-white.svg').write_text(svg(logo))
(brand / 'g-black.svg').write_text(svg(mark(5, '#080808')))
(brand / 'g-on-black.svg').write_text(svg('<rect width="64" height="64" fill="#080808"/>' + logo))
(brand / 'g-on-white.svg').write_text(svg('<rect width="64" height="64" fill="#fff"/>' + mark(5, '#080808')))
word = '<text x="0" y="49" fill="#f5f5f5" font-family="Arial,sans-serif" font-size="49" font-weight="700" letter-spacing="-2">gruppey.</text>'
(brand / 'wordmark.svg').write_text(svg(word, '210 64'))
(brand / 'lockup.svg').write_text(svg(logo + f'<g transform="translate(76 0)">{word}</g>', '282 64'))
(icons / 'icon.svg').write_text(svg('<rect width="64" height="64" rx="14" fill="#080808"/><g transform="translate(6 5) scale(.82)">' + logo + '</g>'))
(icons / 'toolbar.svg').write_text(svg(logo))
(icons / 'favicon.svg').write_text(svg(logo))
(icons / 'loading.svg').write_text(svg('<g><animate attributeName="opacity" values="1;.35;1" dur="1.5s" repeatCount="indefinite"/>' + logo + '</g>'))

concept_cards = []
for index in range(6):
    x = (index % 3) * 152 + 20
    y = (index // 3) * 134 + 52
    label = f'0{index + 1}' + (' · Selected' if index == 5 else '')
    concept_cards.append(
        f'<g transform="translate({x} {y})"><rect width="134" height="113" rx="12" fill="#181818" stroke="#393939"/>'
        f'<g transform="translate(35 11)">{mark(index, "#fff")}</g>'
        f'<text x="67" y="94" text-anchor="middle" fill="#B5B5B5" font-family="Arial,sans-serif" font-size="12">{label}</text></g>'
    )
heading = '<text x="20" y="33" fill="#F5F5F5" font-family="Arial,sans-serif" font-size="17" font-weight="700">Gruppey monogram studies</text>'
(brand / 'concept-sheet.svg').write_text(svg(
    '<rect width="480" height="328" rx="18" fill="#080808"/>' + heading + ''.join(concept_cards),
    '480 328'
))
