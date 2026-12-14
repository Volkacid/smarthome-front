// Акцентный цвет интерфейса — цвет ленты, который сервер присылает в join_msg и accent_color_msg.
// Палитра считается сразу для обеих тем и кладётся отдельным <style>, поэтому при смене темы
// пересчитывать нечего. Последний цвет хранится в localStorage, чтобы не мигать дефолтным при загрузке.
// Плавный переход к новому цвету делает CSS: основные переменные зарегистрированы через @property в style.css

const ACCENT_STORAGE_KEY = 'accentColor';
const WHITE_RGB = [255, 255, 255];
const INK_RGB = [26, 26, 26];

// card — фон карточек, на котором должны читаться заливки и акцентный текст.
// Белая кнопка на белой карточке не видна, а жёлтая видна за счёт насыщенности,
// поэтому требуемый контраст заливки зависит от насыщенности цвета
const ACCENT_THEMES = [
    {
        selector: ':root:not([data-theme="dark"])',
        card: [255, 255, 255],
        lightnessStep: -0.01,
        fillContrast: { neutral: 7, saturated: 1.4 },
        textContrast: 3.5,
        withBackground: true
    },
    {
        selector: ':root[data-theme="dark"]',
        card: [40, 40, 55],
        lightnessStep: 0.01,
        fillContrast: { neutral: 3, saturated: 1.4 },
        textContrast: 4.5,
        withBackground: false
    }
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const srgbToLinear = (value) => {
    const v = value / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

const linearToSrgb = (value) => {
    const v = clamp(value, 0, 1);
    return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
};

function rgbToOklch(rgb) {
    const [r, g, b] = rgb.map(srgbToLinear);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
    const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
    return {
        l: 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
        c: Math.hypot(A, B),
        h: Math.atan2(B, A) * 180 / Math.PI
    };
}

// Цвет за пределами sRGB приводится снижением насыщенности: тон и светлота сохраняются
function oklchToRgb({ l, c, h }) {
    const rad = h * Math.PI / 180;
    for (let chroma = c; ; chroma *= 0.95) {
        const A = chroma * Math.cos(rad);
        const B = chroma * Math.sin(rad);
        const lc = (l + 0.3963377774 * A + 0.2158037573 * B) ** 3;
        const mc = (l - 0.1055613458 * A - 0.0638541728 * B) ** 3;
        const sc = (l - 0.0894841775 * A - 1.2914855480 * B) ** 3;
        const linear = [
            4.0767416621 * lc - 3.3077115913 * mc + 0.2309699292 * sc,
            -1.2684380046 * lc + 2.6097574011 * mc - 0.3413193965 * sc,
            -0.0041960863 * lc - 0.7034186147 * mc + 1.7076147010 * sc
        ];
        if (chroma < 0.001 || linear.every(v => v > -1e-4 && v < 1 + 1e-4)) {
            return linear.map(linearToSrgb);
        }
    }
}

// Контраст по WCAG 2
function contrastRatio(a, b) {
    const luminance = (rgb) => {
        const [r, g, bl] = rgb.map(srgbToLinear);
        return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    };
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

// Сдвигает светлоту от фона, пока цвет не наберёт нужный контраст
function reachContrast(color, background, target, step) {
    let { l } = color;
    while (contrastRatio(oklchToRgb({ ...color, l }), background) < target && l + step >= 0 && l + step <= 1) {
        l += step;
    }
    return { ...color, l };
}

// Белый текст, если он читается на всех фонах, иначе почти чёрный
const readableOn = (...backgrounds) =>
    backgrounds.every(bg => contrastRatio(WHITE_RGB, bg) >= 3) ? WHITE_RGB : INK_RGB;

// Светлые цвета темнеют, тёмные светлеют — у чёрного темнее уже некуда
const shade = (l, amount) => (l > 0.4 ? l - amount : l + amount);

// Второй цвет градиента — соседний тон: тёплые уходят к красному (жёлтый → оранжевый), остальные к пурпурному
const neighbourHue = (h) => ((h + 360) % 360 < 115 ? h - 35 : h + 35);

// Слишком яркие цвета (жёлтый, белый, салатовый) режут глаз на больших заливках и фоне:
// светлота выше порога сжимается вдвое, так что ярче остаётся ярче, но не слепит
const BRIGHT_LIGHTNESS = 0.75;
const tameBrightness = (l) => (l > BRIGHT_LIGHTNESS ? BRIGHT_LIGHTNESS + (l - BRIGHT_LIGHTNESS) / 2 : l);

const toCss = (rgb) => `rgb(${rgb.join(', ')})`;

function buildPalette(rgb, theme) {
    const source = rgbToOklch(rgb);
    const base = { ...source, l: tameBrightness(source.l) };
    const saturation = Math.min(base.c / 0.1, 1);
    const { neutral, saturated } = theme.fillContrast;

    const fill = reachContrast({ ...base, l: Math.max(base.l, 0.3) }, theme.card,
        neutral + (saturated - neutral) * saturation, theme.lightnessStep);
    const text = reachContrast(fill, theme.card, theme.textContrast, theme.lightnessStep);
    const fillRgb = oklchToRgb(fill);
    const endRgb = oklchToRgb({ l: shade(fill.l, 0.1), c: fill.c * 0.9, h: neighbourHue(fill.h) });

    const vars = {
        '--accent-color': toCss(fillRgb),
        '--accent-hover': toCss(oklchToRgb({ ...fill, l: shade(fill.l, 0.06) })),
        '--accent-end': toCss(endRgb),
        '--accent-contrast': toCss(readableOn(fillRgb, endRgb)),
        '--accent-text': toCss(oklchToRgb(text))
    };

    if (theme.withBackground) {
        const from = { ...base, l: Math.max(base.l, 0.25) };
        const fromRgb = oklchToRgb(from);
        const toRgb = oklchToRgb({ l: from.l - 0.1, c: from.c * 0.9, h: neighbourHue(from.h) });
        vars['--bg-from'] = toCss(fromRgb);
        vars['--bg-to'] = toCss(toRgb);
        vars['--on-bg'] = toCss(readableOn(fromRgb, toRgb));
    }

    return vars;
}

class AccentTheme {
    constructor() {
        this.style = document.createElement('style');
        document.head.appendChild(this.style);
        this.current = null;

        const saved = localStorage.getItem(ACCENT_STORAGE_KEY);
        if (saved) {
            const [r, g, b] = saved.split(',');
            this.apply({ r, g, b });
        }
    }

    // color — {r, g, b} из сообщения сервера
    apply(color) {
        if (!color) return;

        const rgb = [color.r, color.g, color.b].map(v => clamp(Math.round(Number(v) || 0), 0, 255));
        const key = rgb.join(',');
        if (key === this.current) return;

        this.current = key;
        localStorage.setItem(ACCENT_STORAGE_KEY, key);
        this.style.textContent = ACCENT_THEMES.map(theme => {
            const declarations = Object.entries(buildPalette(rgb, theme))
                .map(([name, value]) => `    ${name}: ${value};`)
                .join('\n');
            return `${theme.selector} {\n${declarations}\n}`;
        }).join('\n\n');
    }
}

window.accentTheme = new AccentTheme();
