#!/usr/bin/env python3
"""
Build Script — Milestone Impact
1) يدمج ملفات CSS المشتركة + الخاصة في main.css لكل صفحة
2) يزامن ملفات JS المشتركة (shared/js) إلى مجلد كل صفحة
الاستخدام: python3 shared/build-css.py
"""
import json
import os, hashlib, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHARED = os.path.join(ROOT, 'shared', 'css')
SHARED_JS = os.path.join(ROOT, 'shared', 'js')
SHARED_BRAND = os.path.join(ROOT, 'shared', 'brand')
SHARED_VIDEO = os.path.join(ROOT, 'shared', 'video')

# mi-tokens.css أولاً: يعرّف القيم الرسمية التي يشتق منها tokens.css
# motion.css بعد components.css: يوحد الظهور والضغط والانتقال بين الصفحات فوق المكونات
SHARED_FILES = ['mi-tokens.css', 'motion-tokens.css', 'tokens.css', 'base.css', 'layout.css', 'components.css', 'motion.css']

# ملف JS مُولَّد يبدأ بهذا السطر — عدّل المصدر في shared/js لا النسخة المولّدة
JS_HEADER = "// ══ Auto-generated from shared/js — edit the source there, not this copy. ══\n"

PAGES = {
    'home': {
        'css_dir': os.path.join(ROOT, 'home', 'assets', 'css'),
        'page_file': '05-home-sections.css',
        'extra': ['typeform.css', 'chat.css'],     # من shared (chat.css: المساعد الآلي)
        'html': os.path.join(ROOT, 'home', 'index.html'),
        # الصفحات القانونية والتسعير تستعمل main.css نفسه — يتحدّث رقم نسختها معه
        'also_html': [os.path.join(ROOT, 'home', f) for f in
                      ('pricing.html', 'privacy.html', 'terms.html', 'refund.html', '404.html')],
        'js_dir': os.path.join(ROOT, 'home', 'assets', 'js'),
        'js': ['canvas.js', 'counters.js', 'mobile-menu.js', 'analytics.js'],            # الملفات المشتركة التي تستعملها الصفحة
        'video': ['intro-film.webm', 'intro-film.mp4',
                  'intro-film-poster.webp', 'intro-film-poster.jpg'],  # الفيديو التعريفي (home فقط)
    },
    # صفحات البرامج (/leaders و /projects) تحت home وتتشارك أصولاً واحدة
    'program': {
        'css_dir': os.path.join(ROOT, 'home', 'assets', 'program', 'css'),
        'page_file': '05-sections.css',
        'extra': ['typeform.css', 'chat.css'],
        'html': os.path.join(ROOT, 'home', 'leaders', 'index.html'),
        'also_html': [os.path.join(ROOT, 'home', 'projects', 'index.html'),
                      os.path.join(ROOT, 'home', 'governance', 'index.html'),
                      os.path.join(ROOT, 'home', 'assessment', 'index.html'),
                      os.path.join(ROOT, 'home', 'platforms', 'index.html'),
                      os.path.join(ROOT, 'home', 'pricing.html'),
                      os.path.join(ROOT, 'home', 'privacy.html'),
                      os.path.join(ROOT, 'home', 'terms.html'),
                      os.path.join(ROOT, 'home', 'refund.html')],
        'brand': False,   # الهوية والأيقونات تُخدم من جذر home
        'js_dir': os.path.join(ROOT, 'home', 'assets', 'program', 'js'),
        'js': ['canvas.js', 'counters.js', 'tabs.js', 'mobile-menu.js', 'analytics.js'],
    },
}


def build_react_tokens():
    """يولّد src/styles/tokens.css من رموز الهوية المشتركة.

    ملف CSS حقيقي يستورده src/index.jsx، فيُطبَّق عالمياً على كل
    الشاشات — بما فيها الصفحة الرئيسية التي لا تحقن أنماط التطبيق.
    المصدر واحد: نفس ملفَّي mi-tokens.css و tokens.css يغذّيان
    الصفحات الثابتة وتطبيق React معاً.
    """
    out_dir = os.path.join(ROOT, 'src', 'styles')
    if not os.path.isdir(out_dir):
        return
    parts = ['/* ══ Auto-generated from shared/css — edit the source there, not this file. ══ */',
             '/* يُولَّد بـ: python3 shared/build-css.py */', '']
    for filename in ('mi-tokens.css', 'tokens.css'):
        with open(os.path.join(SHARED, filename)) as f:
            parts.append('/* ─── shared/css/%s ─── */\n%s' % (filename, f.read()))
    css = '\n'.join(parts)
    with open(os.path.join(out_dir, 'tokens.css'), 'w') as f:
        f.write(css)
    print('   \u21b3 react: src/styles/tokens.css (%d \u0633\u0637\u0631)' % len(css.splitlines()))


AI_CRAWLERS = os.path.join(ROOT, 'shared', 'ai-crawlers.json')
# robots.txt لكل موقع مقيس: رأس ثابت وقواعد * ثم كتلة الزواحف من ai-crawlers.json (المصدر الواحد مع المصنف)
ROBOTS = {
    os.path.join('home', 'robots.txt'): {
        'head': ['# الموقع الرئيسي: مفتوح للفهرسة. زواحف التدريب محجوبة، وزواحف البحث والإجابة ووكلاء المستخدم مسموحة.'],
        'star': ['Allow: /'],
        'tail': ['Sitemap: https://mi.sunkvalue.com/sitemap.xml'],
    },
    os.path.join('leaders-app', 'public', 'robots.txt'): {
        'head': ['# منصة القادة: صفحاتها خلف الدخول أو خاصة بأصحابها (روابط الشهادات المنشورة)، فلا تُفهرس.',
                 '# الزحف مسموح عمدًا: كل استجابة تحمل X-Robots-Tag: noindex (_headers)، والمحرك لا يرى هذه الترويسة',
                 '# إن حُجب الزحف، فتبقى الروابط المنشورة خارج المنصة مفهرسة بلا محتوى. الصفحة العامة: mi.sunkvalue.com/leaders/'],
        'star': ['Disallow:'],
        'tail': [],
    },
    'public/robots.txt': {
        'head': ['# مصفوفة التأثير: الزحف مسموح، وزواحف التدريب محجوبة. الفهرسة نفسها (X-Robots-Tag) قرار للمالك لم يُتخذ بعد.'],
        'star': ['Allow: /'],
        'tail': ['Sitemap: https://matrix.sunkvalue.com/sitemap.xml'],
    },
}

def load_ai_crawlers():
    with open(AI_CRAWLERS, encoding='utf-8') as f:
        return json.load(f)

def build_ai_agents():
    """workers/collect/ai-agents.js: AI_AGENTS للمصنف وسياسة robots لكل اسم، من ai-crawlers.json"""
    data = load_ai_crawlers()
    rows = [r for r in data['rows'] if r.get('ua') and not r.get('known_bot')]
    lines = ['// ══ Auto-generated from shared/ai-crawlers.json by shared/build-css.py — edit the source there, not this copy. ══',
             '// وكلاء الذكاء الاصطناعي المعلنون في UA: [نمط، الاسم، النوع]. الرموز التي لا تظهر في UA (Google-Extended وApplebot-Extended) في robots وحده',
             'export const AI_AGENTS = Object.freeze([']
    for r in rows:
        lines.append("  [/%s/i, %s, %s]," % (r['ua'].replace('/', '\\/'), json.dumps(r['token']), json.dumps(r['kind'])))
    lines.append(']);')
    lines.append('// سياسة robots.txt لكل رمز (allow أو disallow)، فيظهر في تبويب البوتات «محجوب في robots» ومن زحف رغم الحجب')
    lines.append('export const ROBOTS_POLICY = Object.freeze({')
    for r in data['rows']:
        lines.append('  %s: %s,' % (json.dumps(r['token']), json.dumps(r['robots'])))
    lines.append('});')
    out = os.path.join(ROOT, 'workers', 'collect', 'ai-agents.js')
    with open(out, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')
    print('   \u21b3 ai-agents: workers/collect/ai-agents.js')

def build_robots():
    data = load_ai_crawlers()
    for rel, t in ROBOTS.items():
        out = t['head'] + ['User-agent: *'] + t['star'] + ['Content-Signal: ' + data['content_signal'], '',
               '# ── زواحف الذكاء الاصطناعي: مولّدة من shared/ai-crawlers.json بـ shared/build-css.py، فلا تُحرَّر هنا ──']
        # المسموح له يأخذ قواعد * نفسها لا «Allow: /»: الزاحف المسمّى يتجاهل مجموعة *، فأي حجب يُضاف إليها لاحقًا يسري عليه أيضًا
        for r in data['rows']:
            out += ['User-agent: ' + r['token']] + (t['star'] if r['robots'] == 'allow' else ['Disallow: /']) + ['']
        out += t['tail']
        while out and out[-1] == '':
            out.pop()
        with open(os.path.join(ROOT, rel), 'w', encoding='utf-8') as f:
            f.write('\n'.join(out) + '\n')
        print('   \u21b3 robots: ' + rel)

def sync_js(page_name, config):
    """ينسخ ملفات JS المشتركة إلى مجلد الصفحة مع ترويسة تشير للمصدر."""
    for filename in config.get('js', []):
        src = os.path.join(SHARED_JS, filename)
        with open(src) as f:
            content = f.read()
        out_path = os.path.join(config['js_dir'], filename)
        with open(out_path, 'w') as f:
            f.write(JS_HEADER + content)
        print(f'   ↳ js: {page_name}/assets/js/{filename}')

def sync_js_to_react():
    """ينسخ analytics.js إلى public/ (المصفوفة) وleaders-app/public/ (تطبيق القادة، قرار المالك 2026-11-29)
    فيخدمه Vite على /analytics.js بوسم script في index.html — خارج الحزمة، والمصدر واحد مع الصفحات.
    لوحة الإدارة لا تُقاس."""
    for rel in ('public', os.path.join('leaders-app', 'public')):
        out_dir = os.path.join(ROOT, rel)
        if not os.path.isdir(out_dir):
            continue
        for filename in ('analytics.js',):
            with open(os.path.join(SHARED_JS, filename)) as f:
                content = f.read()
            with open(os.path.join(out_dir, filename), 'w') as f:
                f.write(JS_HEADER + content)
            print('   \u21b3 react: %s/%s' % (rel, filename))

def sync_brand_to_react():
    """ينسخ شعارات الهوية إلى src/assets/brand ليستوردها تطبيق React.

    نزامن الشعار الكامل ونسخته المقلوبة إلى داخل src/ — بنفس منطق
    مزامنة الصفحات الثابتة، فيبقى shared/brand هو المصدر الوحيد.
    (كان هذا إلزاماً تقنياً مع CRA الذي يمنع الاستيراد من خارج src/؛
    Vite لا يمنعه، لكن المزامنة تبقى لأن المصدر الواحد هو المقصود.)
    """
    out_dir = os.path.join(ROOT, 'src', 'assets', 'brand')
    src_dir = os.path.join(SHARED_BRAND, 'svg')
    if not os.path.isdir(os.path.join(ROOT, 'src')) or not os.path.isdir(src_dir):
        return
    os.makedirs(out_dir, exist_ok=True)
    for fn_ in ('milestone-impact.svg', 'milestone-impact-inverted.svg', 'icon-transparent.svg'):
        src = os.path.join(src_dir, fn_)
        if os.path.exists(src):
            shutil.copy2(src, os.path.join(out_dir, fn_))
            print('   \u21b3 react brand: src/assets/brand/%s' % fn_)


def sync_brand(page_name, config):
    """ينسخ أصول الهوية (شعارات/أيقونات/سوشال) وملفات الجذر إلى مجلد الصفحة."""
    page_root = os.path.dirname(config['html'])

    # 1) أصول الهوية → assets/brand/
    dest_brand = os.path.join(page_root, 'assets', 'brand')
    for sub in ('svg', 'png', 'webp', 'social'):
        src_dir = os.path.join(SHARED_BRAND, sub)
        if not os.path.isdir(src_dir):
            continue
        out_dir = os.path.join(dest_brand, sub)
        os.makedirs(out_dir, exist_ok=True)
        for fn in os.listdir(src_dir):
            shutil.copy2(os.path.join(src_dir, fn), os.path.join(out_dir, fn))
    print(f'   ↳ brand: {page_name}/assets/brand/')

    # 2) ملفات الجذر (favicon / manifest) — يجب أن تكون في جذر الموقع
    fav_dir = os.path.join(SHARED_BRAND, 'favicon')
    if os.path.isdir(fav_dir):
        for fn in os.listdir(fav_dir):
            shutil.copy2(os.path.join(fav_dir, fn), os.path.join(page_root, fn))
        print(f'   ↳ favicon: {page_name}/ (root)')

    # 3) الفيديو التعريفي — للصفحات التي تطلبه فقط
    if config.get('video'):
        out_dir = os.path.join(page_root, 'assets', 'video')
        os.makedirs(out_dir, exist_ok=True)
        for fn in config['video']:
            src = os.path.join(SHARED_VIDEO, fn)
            if os.path.exists(src):
                shutil.copy2(src, os.path.join(out_dir, fn))
                print(f'   ↳ video: {page_name}/assets/video/{fn}')


def sync_layout_mirror(page_name, config):
    """يزامن 03-layout.css كنسخة مرآة من shared/layout.css (للمرجعية فقط)."""
    src = os.path.join(SHARED, 'layout.css')
    dst = os.path.join(config['css_dir'], '03-layout.css')
    header = '/* ══ نسخة مرآة من shared/css/layout.css — لا تعدّل هنا ══ */\n'
    with open(src) as f:
        content = f.read()
    with open(dst, 'w') as f:
        f.write(header + content)


def build(page_name, config):
    parts = [f'/* ══ Milestone Impact — {page_name.upper()} — Auto-generated. Edit source files, not this file. ══ */\n']

    # 1. Shared files
    for filename in SHARED_FILES:
        path = os.path.join(SHARED, filename)
        with open(path) as f:
            content = f.read()
        parts.append(f'\n/* ─── shared/{filename} ─── */\n{content}')

    # 2. إضافات التخطيط الخاصة بالصفحة — ملف صريح مستقل (اختياري)
    #    ملاحظة: لا نطرح shared نصياً (آلية هشّة تنكسر عند أي تعديل)،
    #    بل نقرأ ملف الإضافات الصريح فقط إن وُجد.
    additions = os.path.join(config['css_dir'], '03-layout-additions.css')
    if os.path.exists(additions):
        with open(additions) as f:
            extra = f.read().strip()
        if extra:
            parts.append(f'\n/* ─── {page_name}/03-layout-additions.css ─── */\n{extra}\n')

    # 3. Extra shared (typeform etc.)
    for filename in config.get('extra', []):
        path = os.path.join(SHARED, filename)
        with open(path) as f:
            content = f.read()
        parts.append(f'\n/* ─── shared/{filename} ─── */\n{content}')

    # 4. Page-specific sections
    page_path = os.path.join(config['css_dir'], config['page_file'])
    with open(page_path) as f:
        content = f.read()
    parts.append(f'\n/* ─── {page_name}/{config["page_file"]} ─── */\n{content}')

    combined = '\n'.join(parts)

    # حساب hash للـ version
    version = hashlib.md5(combined.encode()).hexdigest()[:8]

    # كتابة main.css
    out_path = os.path.join(config['css_dir'], 'main.css')
    with open(out_path, 'w') as f:
        f.write(combined)

    # تحديث version في HTML
    import re
    for html_path in [config['html']] + config.get('also_html', []):
        with open(html_path) as f:
            html = f.read()
        html_new = re.sub(
            r'href="([^"]*assets/(?:program/)?css/main\.css)\?v=[^"]*"',
            lambda m: f'href="{m.group(1)}?v={version}"',
            html
        )
        with open(html_path, 'w') as f:
            f.write(html_new)

    lines = len(combined.splitlines())
    print(f'✅ {page_name}: main.css — {lines} lines, v={version}')

if __name__ == '__main__':
    build_react_tokens()
    build_ai_agents()
    build_robots()
    sync_js_to_react()
    sync_brand_to_react()
    for name, config in PAGES.items():
        sync_layout_mirror(name, config)
        build(name, config)
        sync_js(name, config)
        if config.get('brand', True):
            sync_brand(name, config)
    print('\n🚀 Done! Commit and push to deploy.')
