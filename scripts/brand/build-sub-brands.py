"""طقم العلامة الفرعية كاملًا من رمزها واسمها: 18 ملف SVG مخطوطًا (3 تخطيطات × 6 أنساق) وأيقونة المتصفح.
القياسات قياسات العلامتين المعتمدتين نفسها (brand/sub-brands/usage-rules.html)، فتخرج العائلة بنسبة واحدة.
التشغيل: pip install fonttools uharfbuzz ثم python3 scripts/brand/build-sub-brands.py، وبعده node scripts/brand/render-sub-brands.mjs للصور."""
import json
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

BRAND = Path(__file__).resolve().parents[2] / 'brand'
C = {k: v['value'] for k, v in json.loads((BRAND / 'tokens/brand.json').read_text())['color'].items()}
KUFI, INTER = 'NotoKufiArabic-Light.ttf', 'Inter-Light.otf'

# النسق: الأرضية، والخط، والمعيَّن، وسطر التوقيع
VARIANTS = {
    'dark': (C['graphite'], C['mist'], C['gold'], C['muted']),
    'ink': (C['ink'], C['mist'], C['gold'], C['muted']),
    'light': (C['mist'], C['graphite'], C['gold'], C['slate']),
    'sand': (None, C['slate'], C['gold'], C['muted']),
    'mono-black': (None, C['ink'], C['ink'], C['ink']),
    'mono-white': (None, C['mist'], C['mist'], C['mist']),
}

# الرمز على شبكة 64: LINE للخط الواحد، وGOLD للمعيَّن الوحيد (نقطة القرار، نصف قطره 6.6 كما في PM Leaders)
SUBS = {
    'project-planner': {
        'symbol': '<path d="M35 12.5H57V20H35Z" LINE/><path d="M21 28.2H45V35.7H21Z" LINE/><path d="M14 40.6L20.6 47.2L14 53.8L7.4 47.2Z" GOLD/>',
        'name': ('المخطِّط', KUFI),
        'lines': ['PROJECT PLANNER'],
    },
    'sspdf': {
        'symbol': '<path d="M32 57V37" LINE/><path d="M32 37L21 26" LINE/><path d="M32 37L43 26" LINE/>'
                  '<path d="M16.8 14.8L22.8 20.8L16.8 26.8L10.8 20.8Z" LINE/><path d="M47.2 14.2L53.8 20.8L47.2 27.4L40.6 20.8Z" GOLD/>',
        'name': ('SSPDF', INTER),
        'lines': ['STRATEGIC SERVICE PORTFOLIO', 'DECISION FRAMEWORK'],
    },
}

_fonts = {}


def outline(text, font, size, track=0.0):
    """نص مخطوط: مسار SVG وحدوده بوحدات الشعار، والأصل خط القاعدة."""
    if font not in _fonts:
        path = BRAND / 'fonts' / font
        _fonts[font] = (TTFont(path), hb.Font(hb.Face(hb.Blob.from_file_path(str(path)))))
    tt, hf = _fonts[font]
    glyphs, order, k = tt.getGlyphSet(), tt.getGlyphOrder(), size / tt['head'].unitsPerEm
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(hf, buf)
    pen, box, x = SVGPathPen(glyphs, ntos=lambda v: f'{v:.2f}'.rstrip('0').rstrip('.')), BoundsPen(glyphs), 0.0
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        t = (k, 0, 0, -k, x + pos.x_offset * k, -pos.y_offset * k)
        for p in (pen, box):
            glyphs[order[info.codepoint]].draw(TransformPen(p, t))
        x += pos.x_advance * k + track
    return pen.getCommands(), box.bounds


def symbol(sub, fg, gold, width='1.2'):
    return (SUBS[sub]['symbol'].replace('LINE', f'fill="none" stroke="{fg}" stroke-width="{width}" stroke-linejoin="miter"')
            .replace('GOLD', f'fill="{gold}"'))


def rows(sub):
    """الاسم ثم السطر الإنجليزي ثم التوقيع: كلٌّ بمساره وحدوده والمسافة التي قبله، ودوره في اللون."""
    s = SUBS[sub]
    out = [(*outline(s['name'][0], s['name'][1], 24), 0, 'fg')]
    for i, line in enumerate(s['lines']):
        out.append((*outline(line, INTER, 8.6, 8.6 * .22), 7 if i == 0 else 4.4, 'fg'))
    out.append((*outline('by Milestone Impact', INTER, 6.4, 6.4 * .04), 6, 'sig'))
    return out


def document(w, h, bg, body):
    rect = f'<rect width="{w:.2f}" height="{h:.2f}" fill="{bg}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.2f} {h:.2f}" width="{w * 4:.0f}" height="{h * 4:.0f}">{rect}{body}</svg>'


def build(sub, layout, variant):
    bg, fg, gold, sig = VARIANTS[variant]
    mark = symbol(sub, fg, gold)
    if layout == 'symbol':
        return document(96, 96, bg, f'<g transform="translate(16 16)">{mark}</g>')
    R = rows(sub)
    tw = max(b[2] - b[0] for _, b, _, _ in R)
    th = sum(b[3] - b[1] + gap for _, b, gap, _ in R)
    hair = f'stroke="{fg}" stroke-width="1.2"/>'
    if layout == 'horizontal':
        w, h, y, edge = 16 + tw + 116, 96, 48 - th / 2, 16 + tw
        body = f'<g transform="translate({w - 80:.2f} 16)">{mark}</g><line x1="{w - 98:.2f}" y1="24" x2="{w - 98:.2f}" y2="72" {hair}'
    else:
        w, h, y, edge = tw + 32, 102 + th + 16, 102, None
        body = f'<g transform="translate({w / 2 - 32:.2f} 16)">{mark}</g><line x1="{w / 2 - 24:.2f}" y1="90.00" x2="{w / 2 + 24:.2f}" y2="90.00" {hair}'
    for d, b, gap, role in R:
        y += gap
        x = edge - b[2] if edge else w / 2 - (b[0] + b[2]) / 2
        body += f'<path transform="translate({x:.2f} {y - b[1]:.2f})" fill="{sig if role == "sig" else fg}" d="{d}"/>'
        y += b[3] - b[1]
    return document(w, h, bg, body)


if __name__ == '__main__':
    for sub in SUBS:
        folder = BRAND / 'sub-brands' / sub
        for d in ('svg', 'png', 'icon'):
            (folder / d).mkdir(parents=True, exist_ok=True)
        for layout in ('horizontal', 'vertical', 'symbol'):
            for variant in VARIANTS:
                (folder / 'svg' / f'{sub}-{layout}-{variant}.svg').write_text(build(sub, layout, variant))
        (folder / 'icon' / 'favicon.svg').write_text(
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="{C["graphite"]}"/>'
            f'<g transform="translate(32 32) scale(0.8) translate(-32 -32)">{symbol(sub, C["mist"], C["gold"], "2.4")}</g></svg>')
        print('✓', sub)
