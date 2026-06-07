import { loader } from '@monaco-editor/react'

// ─── Theme asset maps ────────────────────────────────────────────────────────

const themeModules = {
    'cool-kid':         () => import('./styles/default-themes/coolkid/coolkid.scss?inline'),
    'elysian-fields':   () => import('./styles/default-themes/elysian-fields/elysian-fields.scss?inline'),
    'freeman':          () => import('./styles/default-themes/freeman/freeman.scss?inline'),
    'hazy-trips':       () => import('./styles/default-themes/hazy-trips/hazy-trip.scss?inline'),
    'hollywood-classic':() => import('./styles/default-themes/hollywood-classic/hollywood-classic.scss?inline'),
    'hollywood-dark':   () => import('./styles/default-themes/hollywood-dark/hollywood-dark.scss?inline'),
    'hollywood-fluent': () => import('./styles/default-themes/hollywood-fluent/hw-fluent.scss?inline'),
    'hollywood-glass':  () => import('./styles/default-themes/hollywood-glass/hollywood-glass.scss?inline'),
    'hollywood-light':  () => import('./styles/default-themes/hollywood-light/hollywood-light.scss?inline'),
    'hollywood-novo':   () => import('./styles/default-themes/hollywood-novo/hollywood-novo.scss?inline'),
    'kyoto':            () => import('./styles/default-themes/kyoto/kyoto.scss?inline'),
    'neon':             () => import('./styles/default-themes/neon/neon.scss?inline'),
    'seven':            () => import('./styles/default-themes/seven/seven.scss?inline'),
    'unikoi':           () => import('./styles/default-themes/unikoi/unikoi.scss?inline'),
}

const themeJsonLoaders = {
    'cool-kid':         () => import('./styles/default-themes/coolkid/theme.json'),
    'elysian-fields':   () => import('./styles/default-themes/elysian-fields/theme.json'),
    'freeman':          () => import('./styles/default-themes/freeman/theme.json'),
    'hazy-trips':       () => import('./styles/default-themes/hazy-trips/theme.json'),
    'hollywood-classic':() => import('./styles/default-themes/hollywood-classic/theme.json'),
    'hollywood-dark':   () => import('./styles/default-themes/hollywood-dark/theme.json'),
    'hollywood-fluent': () => import('./styles/default-themes/hollywood-fluent/theme.json'),
    'hollywood-glass':  () => import('./styles/default-themes/hollywood-glass/theme.json'),
    'hollywood-light':  () => import('./styles/default-themes/hollywood-light/theme.json'),
    'hollywood-novo':   () => import('./styles/default-themes/hollywood-novo/theme.json'),
    'kyoto':            () => import('./styles/default-themes/kyoto/theme.json'),
    'neon':             () => import('./styles/default-themes/neon/theme.json'),
    'seven':            () => import('./styles/default-themes/seven/theme.json'),
    'unikoi':           () => import('./styles/default-themes/unikoi/theme.json'),
}

const editorJsonLoaders = {
    'elysian-fields':   () => import('./styles/default-themes/elysian-fields/editor.json'),
    'freeman':          () => import('./styles/default-themes/freeman/editor.json'),
    'hollywood-classic':() => import('./styles/default-themes/hollywood-classic/editor.json'),
    'hollywood-fluent': () => import('./styles/default-themes/hollywood-fluent/editor.json'),
    'hollywood-novo':   () => import('./styles/default-themes/hollywood-novo/editor.json'),
    'kyoto':            () => import('./styles/default-themes/kyoto/editor.json'),
    'neon':             () => import('./styles/default-themes/neon/editor.json'),
    'unikoi':           () => import('./styles/default-themes/unikoi/editor.json'),
}

const iconJsonLoaders = {
    'freeman':          () => import('./styles/default-themes/freeman/icons.json'),
    'hollywood-fluent': () => import('./styles/default-themes/hollywood-fluent/icons.json'),
    'hollywood-novo':   () => import('./styles/default-themes/hollywood-novo/icons.json'),
}

// ─── Color utilities ─────────────────────────────────────────────────────────

function toHex(v) {
    if (!v) return null
    v = String(v).trim()
    if (v === 'transparent' || v === 'rgba(0, 0, 0, 0)') return null
    if (/^#[0-9a-fA-F]{6}$/.test(v)) return v.toLowerCase()
    if (/^#[0-9a-fA-F]{3}$/.test(v))
        return '#' + [v[1]+v[1], v[2]+v[2], v[3]+v[3]].join('').toLowerCase()
    const rgb = v.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/)
    if (rgb) {
        const alpha = rgb[4] !== undefined ? parseFloat(rgb[4]) : 1
        // Treat any semi-transparent color as null — the override sheet needs solid opaque
        // values, and semi-transparent colors are intentional theme design that we shouldn't
        // replace with a solid approximation.
        if (alpha < 1) return null
        return '#' + [rgb[1], rgb[2], rgb[3]].map(x => parseInt(x).toString(16).padStart(2, '0')).join('')
    }
    const named = { black: '#000000', white: '#ffffff', transparent: null, none: null, inherit: null }
    return (v in named) ? named[v] : null
}

// Extract the first solid hex/rgb color from any CSS value (handles gradients).
function extractColor(v) {
    if (!v) return null
    const direct = toHex(v)
    if (direct) return direct
    // Scan tokens for a color (handles "linear-gradient(..., #xxx, ...)")
    for (const tok of v.split(/[\s,()]+/)) {
        const h = toHex(tok)
        if (h) return h
    }
    return null
}

function isColorDark(hex) {
    if (!hex || hex === 'transparent') return true
    const r = parseInt(hex.slice(1, 3), 16)
    const g = parseInt(hex.slice(3, 5), 16)
    const b = parseInt(hex.slice(5, 7), 16)
    return (r * 299 + g * 587 + b * 114) / 1000 < 128
}

function monacoHex(val, fallback) {
    if (!val || val === 'transparent') return fallback
    if (/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(val)) return val
    const h = toHex(val)
    return (h && h !== 'transparent') ? h : fallback
}

// ─── CSS text parser ──────────────────────────────────────────────────────────
// Parse CSS text directly for the most critical colors.
// This is immune to DOM cascade issues, inline style overrides, and ordering bugs.

function parseCSSBlock(css, selectorPattern) {
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, '')
    const re = new RegExp(selectorPattern + '\\s*\\{([^}]*?)\\}', 'i')
    const m = clean.match(re)
    return m ? m[1] : null
}

function parseProp(block, ...props) {
    if (!block) return null
    for (const prop of props) {
        const m = block.match(new RegExp('(?:^|;|\\n)\\s*' + prop + '\\s*:\\s*([^;\\n}]+)', 'i'))
        if (m) return m[1].trim().replace(/\s*!important\s*$/, '').trim()
    }
    return null
}

function parseCSSColors(css) {
    // Try html+body combined selector first (most specific in fill.scss themes)
    const bodyBlock =
        parseCSSBlock(css, 'html\\s*,\\s*body') ||
        parseCSSBlock(css, 'body\\s*,\\s*html') ||
        parseCSSBlock(css, '(?<![\\w.#-])body')

    // :root block for CSS-variable-based themes (e.g., 'seven')
    const rootBlock = parseCSSBlock(css, ':root')

    // #application block for themes that set bg there directly
    const appBlock = parseCSSBlock(css, '#application')

    const rawBg =
        parseProp(bodyBlock, 'background(?:-color)?') ||
        parseProp(appBlock,  'background(?:-color)?')

    const rawFg =
        parseProp(bodyBlock, '(?<![\\w-])color') ||
        parseProp(appBlock,  '(?<![\\w-])color')

    // Parse textbox and border from theme CSS text (reliable, no !important interference)
    const textboxBlock = parseCSSBlock(css, '\\.hw-textbox(?![\\w-])')
    const innerBlock   = parseCSSBlock(css, '\\.hw-textbox\\s+\\.inner')
    const tabBlock     = parseCSSBlock(css, '\\.hw-editor-tab(?![\\w-])')
    const checkOnBlock = parseCSSBlock(css, '\\.hw-checkbox\\.on')
    const titlebarBlock= parseCSSBlock(css, '\\.hw-titlebar(?![\\w-])')

    // CSS variable helper for :root-based themes
    const rootVar = name => {
        const m = (rootBlock || '').match(new RegExp(name + '\\s*:\\s*([^;\\n}]+)'))
        return m ? extractColor(m[1].trim()) : null
    }

    const bg  = extractColor(rawBg) || rootVar('--surface') || rootVar('--tab-bg')
    const fg  = extractColor(rawFg)

    const textbox = extractColor(parseProp(textboxBlock, 'background(?:-color)?'))
    const border  =
        extractColor(parseProp(innerBlock,    'border(?:-color)?')) ||
        extractColor(parseProp(tabBlock,      'border(?:-color)?')) ||
        extractColor(parseProp(titlebarBlock, 'border(?:-color)?')) ||
        rootVar('--button-border-color')

    const accent =
        extractColor(parseProp(checkOnBlock, 'background(?:-color)?')) ||
        rootVar('--button-shade-light-active')

    // Use toHex (not extractColor) so gradient backgrounds return null — the R() helper
    // then skips the rule and the theme's gradient is preserved as-is.
    const titlebarBg = toHex(parseProp(titlebarBlock, 'background(?:-color)?'))

    return { bg, fg, textbox, border, accent, titlebarBg }
}

// ─── DOM sampler (secondary — used for component colors only) ─────────────────
// Reads component colors from the live cascade after theme CSS is injected.
// Primary (bg/fg) colors come from CSS text parsing above.

function sampleComponentColors() {
    const wrap = document.createElement('div')
    wrap.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;overflow:hidden;pointer-events:none;visibility:hidden'
    wrap.innerHTML = `
        <div class="hw-editor-tab select"></div>
        <div class="hw-editor-tab"></div>
        <div class="hw-navigationbar">
            <div class="entry select"></div>
            <div class="entry"><div class="selectbar"></div></div>
        </div>
        <div class="hw-dialog"><div class="inputs"></div></div>
        <div class="hw-progress-view"><div class="caption"></div></div>
        <div class="hw-dropdown">
            <div class="selector"></div>
            <div class="list"><div class="highlight"></div></div>
        </div>
        <div class="hw-multimenu">
            <div class="list"><div class="entry"></div></div>
            <div class="pages"></div>
        </div>
        <div class="console-contents"></div>
        <div class="console-header"></div>
        <div class="editor-sidebar-category">
            <div class="category-caption"></div>
        </div>
    `
    document.body.appendChild(wrap)

    const q = s => wrap.querySelector(s)
    const bg = s => {
        const el = q(s)
        if (!el) return null
        return toHex(getComputedStyle(el).backgroundColor)
    }
    const bd = s => {
        const el = q(s)
        if (!el) return null
        return toHex(getComputedStyle(el).borderTopColor)
    }
    const br = s => {
        const el = q(s)
        if (!el) return null
        return toHex(getComputedStyle(el).borderRightColor)
    }
    const bb = s => {
        const el = q(s)
        if (!el) return null
        return toHex(getComputedStyle(el).borderBottomColor)
    }

    // Detect whether the theme sets any visible border-width > 0 on tabs.
    // Themes like "seven" (full-box borders) and "hollywood-novo" (top-indicator)
    // manage tab borders entirely in their own CSS — if any side has width > 0,
    // the themeloader should not add its own separator or zero any sides.
    const tabEl = q('.hw-editor-tab')
    const tabBorderWidth = tabEl ? Math.max(
        parseFloat(getComputedStyle(tabEl).borderTopWidth)    || 0,
        parseFloat(getComputedStyle(tabEl).borderRightWidth)  || 0,
        parseFloat(getComputedStyle(tabEl).borderBottomWidth) || 0,
        parseFloat(getComputedStyle(tabEl).borderLeftWidth)   || 0
    ) : 0

    const r = {
        tabSelect:       bg('.hw-editor-tab.select'),
        tabBorder:       br('.hw-editor-tab'),   // right-side border color for separator style
        tabBorderWidth,                           // >0 means theme manages its own tab borders
        navSelect:       bg('.hw-navigationbar .entry.select'),
        navSelectbar:    bg('.hw-navigationbar .entry .selectbar'),
        dialog:          bg('.hw-dialog'),
        dialogInputs:    bg('.hw-dialog .inputs'),
        dropdownBg:      bg('.hw-dropdown .selector') || bg('.hw-dropdown .list'),
        dropdownHighlight: bg('.hw-dropdown .list .highlight'),
        multimenuBg:     bg('.hw-multimenu .list'),
        multimenuEntry:  bg('.hw-multimenu .list .entry'),
        multimenuPages:  bg('.hw-multimenu .pages'),
        consoleBg:       bg('.console-contents'),
        consoleHeaderBg: bg('.console-header'),
        captionBg:       bg('.editor-sidebar-category .category-caption'),
        captionBorder:   bb('.editor-sidebar-category .category-caption'),
        progressCapBg:   bg('.hw-progress-view .caption'),
    }

    document.body.removeChild(wrap)
    return r
}

// ─── LSP ─────────────────────────────────────────────────────────────────────

let lspInitialized = false

export async function initLSP() {
    if (lspInitialized) return
    lspInitialized = true

    const monaco = await loader.init()
    const baseUrl = new URL('./', location.href)
    const mkUrl = p => new URL(p, baseUrl).href

    const luaFiles = [
        'lua-types/synapse.luau', 'lua-types/env.luau', 'lua-types/meta.luau',
        'lua-types/3rd/testez.luau', 'lua-types/3rd/roact.luau',
        'lua-types/3rd/roactrodux.luau', 'lua-types/3rd/rodux.luau',
    ]
    for (const p of luaFiles) {
        try {
            const res = await fetch(mkUrl(p))
            if (!res.ok) continue
            const text = await res.text()
            const uri = monaco.Uri.parse(`file:///${p}`)
            const existing = monaco.editor.getModel(uri)
            if (!existing) monaco.editor.createModel(text, 'lua', uri)
            else existing.setValue(text)
        } catch (e) { console.warn('[LSP]', p, e) }
    }
    try {
        const res = await fetch(mkUrl('lua-types/synapse.json'))
        if (!res.ok) throw new Error(res.url)
        const completions = await res.json()
        monaco.languages.registerCompletionItemProvider('lua', {
            provideCompletionItems: () => ({
                suggestions: Object.entries(completions).map(([label, detail]) => ({
                    label,
                    kind: monaco.languages.CompletionItemKind.Function,
                    detail: typeof detail === 'string' ? detail.slice(0, 100) : '',
                    documentation: { value: typeof detail === 'string' ? detail : '' },
                    insertText: label,
                }))
            })
        })
    } catch (e) { console.warn('[LSP] synapse.json', e) }
}

// ─── Theme application ────────────────────────────────────────────────────────

export async function applyTheme(themeId) {
    const loaderFn = themeModules[themeId]
    if (!loaderFn) return

    try {
        const mod = await loaderFn()
        const css = mod.default

        // Load transparency config
        let transparencyMode = null
        if (themeJsonLoaders[themeId]) {
            try {
                const cm = await themeJsonLoaders[themeId]()
                transparencyMode = cm.default?.transparencyMode || cm.transparencyMode
            } catch (_) {}
        }

        // Window transparency
        if (window.electron?.setWindowTransparency)
            window.electron.setWindowTransparency(!!transparencyMode, transparencyMode || 'dark')
        if (transparencyMode) document.documentElement.setAttribute('data-transparent', 'true')
        else document.documentElement.removeAttribute('data-transparent')

        // ── Step 1: Wipe old overrides so they can't pollute sampling ────────
        document.getElementById('synapse-theme-overrides')?.remove()

        // ── Step 2: Inject the raw theme CSS ─────────────────────────────────
        let themeEl = document.getElementById('synapse-theme')
        if (themeEl) themeEl.remove()
        themeEl = document.createElement('style')
        themeEl.id = 'synapse-theme'
        document.head.appendChild(themeEl)
        themeEl.textContent = css

        // ── Step 3: Extract colors ────────────────────────────────────────────
        // Primary: parse the CSS text directly — no DOM/cascade interference.
        const parsed = parseCSSColors(css)

        // Secondary: sample component colors from the live DOM.
        const sampled = sampleComponentColors()

        // If the theme sets any non-zero border-width on tabs, it manages its own
        // tab borders (e.g. "seven" full-box tabs, "hollywood-novo" top-indicator).
        // In those cases skip the themeloader's separator rule so we don't fight
        // the theme's own !important border declarations.
        const themeManagesTabBorders = (sampled.tabBorderWidth || 0) > 0

        // Build the final color map with fallbacks.
        const bg      = parsed.bg      || (transparencyMode ? 'transparent' : '#1c1917')
        const fg      = parsed.fg      || (isColorDark(bg) ? '#fafaf9' : '#1c1917')
        const textbox = parsed.textbox || bg
        const border  = parsed.border  || (isColorDark(bg) ? '#57534e' : '#d1d5db')
        const accent  = parsed.accent  || '#0369a1'

        const c = {
            bg, fg, textbox, border, accent,
            // titlebar: only override if solid (null = gradient, let theme CSS own it)
            titlebar:    parsed.titlebarBg,

            tabSelect:   sampled.tabSelect    || textbox,
            tabBorder:   sampled.tabBorder    || border,
            navSelect:   sampled.navSelect    || textbox,
            navSelectbar:sampled.navSelectbar || fg,
            dialog:      sampled.dialog       || textbox,
            dialogInputs:sampled.dialogInputs || textbox,
            dropdownBg:  sampled.dropdownBg   || textbox,
            dropdownHL:  sampled.dropdownHighlight || accent,
            multimenuBg: sampled.multimenuBg  || bg,
            multimenuEntry: sampled.multimenuEntry || null,  // null = let theme CSS own it (often transparent)
            multimenuPages: sampled.multimenuPages || sampled.dialog || textbox,
            consoleBg:   sampled.consoleBg    || bg,
            consoleHeaderBg: sampled.consoleHeaderBg || textbox,
            captionBg:   sampled.captionBg    || textbox,
            captionBorder: sampled.captionBorder || border,
            progressCapBg: sampled.progressCapBg || textbox,
        }

        if (transparencyMode) {
            c.bg        = 'transparent'
            c.consoleBg = 'transparent'
            c.multimenuBg = 'transparent'
        }

        const dark = isColorDark(c.bg)

        // ── Step 4: Write the override sheet ──────────────────────────────────
        // Only override what the theme CSS can't reliably handle:
        //   • #application background (body bg is transparent from JS inline style)
        //   • text color cascade from #application to all descendants
        //   • Tailwind border utilities (need explicit border-color + border-style)
        //   • Tailwind hardcoded bg/text color classes
        //   • Component colors where theme CSS is stale/incomplete
        const ov = document.createElement('style')
        ov.id = 'synapse-theme-overrides'
        document.head.appendChild(ov)

        // Emit a rule only when we have a real value — never write "null" into CSS.
        const R = (sel, prop, val) => val ? `${sel}{${prop}:${val}!important}\n` : ''

        ov.textContent = `
/* application root — background needed because body is transparent (set by app JS) */
#application{background-color:${c.bg}!important;color:${c.fg}!important}

/* Tailwind hardcoded color classes */
.bg-black,.bg-stone-950,.bg-stone-900,.bg-stone-800,.bg-stone-700,.bg-stone-600,.bg-zinc-950,.bg-zinc-900,.bg-zinc-800,.bg-zinc-700{background-color:${c.bg}!important}
.text-white,.text-stone-50,.text-stone-100,.text-stone-200,.text-zinc-50,.text-zinc-100,.text-zinc-200{color:${c.fg}!important}

/* hw-titlebar: bottom border only; background only when solid (skip gradients) */
.hw-titlebar{color:${c.fg}!important;border-top:0!important;border-left:0!important;border-right:0!important;border-bottom:1px solid ${c.border}!important}
.hw-titlebar .control{color:${c.fg}!important}
${R('.hw-titlebar','background',c.titlebar)}

/* structural layout separators — these use Tailwind border utilities that get wiped by
   themes with "* { border: none !important; }" (e.g. hollywood-classic) */
.tabs-container{border-bottom:1px solid ${c.border}!important;border-top:0!important;border-left:0!important;border-right:0!important}
.action-bar{border-top:1px solid ${c.border}!important;border-bottom:0!important;border-left:0!important;border-right:0!important}
.sidebar{border-left:1px solid ${c.border}!important;border-top:0!important;border-right:0!important;border-bottom:0!important}
.ai-view{border-right:1px solid ${c.border}!important;border-top:0!important;border-left:0!important;border-bottom:0!important}
.ai-input-area{border-top:1px solid ${c.border}!important;border-bottom:0!important;border-left:0!important;border-right:0!important}

/* hw-navigationbar: color only, no border override (theme CSS handles which sides) */
.hw-navigationbar{color:${c.fg}!important}
${R('.hw-navigationbar .entry.select','background',c.navSelect)}
.hw-navigationbar .entry.select{color:${c.fg}!important}
${R('.hw-navigationbar .entry .selectbar','background-color',c.navSelectbar)}

/* hw-button — text color only; never touch background (may be gradient) */
.hw-button{color:${c.fg}!important}

/* hw-textbox */
.hw-textbox{background:${c.textbox}!important;color:${c.fg}!important}
.hw-textbox .caption{color:${c.fg}!important}
.hw-textbox .inner{border:1px solid ${c.border}!important}
.hw-textbox input{color:${c.fg}!important;background:transparent!important;border:none!important;outline:none!important;box-shadow:none!important}
.hw-textbox input::placeholder{color:${c.fg}!important;opacity:0.4!important}

/* hw-checkbox */
.hw-checkbox{border:1px solid ${c.border}!important}
.hw-checkbox.on{background:${c.accent}!important;border-color:${c.accent}!important}

/* hw-dropdown */
.hw-dropdown{color:${c.fg}!important}
.hw-dropdown .selector{background:${c.dropdownBg}!important;color:${c.fg}!important;border:1px solid ${c.border}!important}
.hw-dropdown .list{background:${c.dropdownBg}!important;color:${c.fg}!important;border:1px solid ${c.border}!important}
${R('.hw-dropdown .list .highlight','background',c.dropdownHL)}

/* hw-dialog */
${R('.hw-dialog','background',c.dialog)}
.hw-dialog{color:${c.fg}!important;border:1px solid ${c.border}!important}
.hw-dialog .caption{color:${c.fg}!important}
${R('.hw-dialog .inputs','background',c.dialogInputs)}
.hw-dialog .inputs{border-top:1px solid ${c.border}!important}

/* hw-editor tabs */
.hw-editor-tab{color:${c.fg}!important${themeManagesTabBorders ? '' : `;border-right:1px solid ${c.tabBorder}!important;border-top:0!important;border-left:0!important;border-bottom:0!important`}}
${R('.hw-editor-tab.select','background',c.tabSelect)}
.hw-editor-tab.select{color:${c.fg}!important}

/* editor sidebar captions */
.module-caption,.category-caption,.editor-sidebar-category .category-caption,.editor-sidebar-category .module-caption,.tree .category-caption,.tree .module-caption{background:${c.captionBg}!important;color:${c.fg}!important;border-bottom:1px solid ${c.captionBorder}!important;border-top:0!important;border-left:0!important;border-right:0!important}
.tree .node,.editor-sidebar-category .node{color:${c.fg}!important}

/* hw-multimenu */
${R('.hw-multimenu .list','background',c.multimenuBg)}
.hw-multimenu .list{border-right:1px solid ${c.border}!important;border-left:0!important;border-top:0!important;border-bottom:0!important}
${R('.hw-multimenu .list .entry','background',c.multimenuEntry)}
.hw-multimenu .list .entry{color:${c.fg}!important;border-bottom:1px solid ${c.border}!important}
.hw-multimenu .list .entry::before{background:${c.accent}!important}
.hw-multimenu .list .entry.select{filter:brightness(1.15)!important}
${R('.hw-multimenu .pages','background',c.multimenuPages)}
.hw-multimenu .pages{color:${c.fg}!important}
${R('.hw-multimenu .pages .page .category-label','background',c.textbox)}
.hw-multimenu .pages .page .category-label{color:${c.fg}!important;border-bottom:1px solid ${c.border}!important}

/* hw-slider */
${R('.hw-slider input[type=range]::-webkit-slider-runnable-track','background',c.textbox)}
${R('.hw-slider input[type=range]::-webkit-slider-thumb','background',c.accent)}

/* hw-progress-view */
${R('.hw-progress-view','background',c.dialog)}
.hw-progress-view{color:${c.fg}!important;border:1px solid ${c.border}!important}
${R('.hw-progress-view .caption','background',c.progressCapBg)}
.hw-progress-view .caption{color:${c.fg}!important;border-bottom:1px solid ${c.border}!important;border-top:0!important;border-left:0!important;border-right:0!important}

/* console */
${R('.console-contents','background',c.consoleBg)}
.console-contents{color:${c.fg}!important}
${R('.console-header','background',c.consoleHeaderBg)}
.console-header{color:${c.fg}!important;border-bottom:1px solid ${c.border}!important;border-top:0!important;border-left:0!important;border-right:0!important}

`

        // ── Step 5: Monaco editor theme ───────────────────────────────────────
        loader.init().then(monaco => {
            const fbBg  = dark ? '#1e1e1e' : '#ffffff'
            const fbFg  = dark ? '#fafaf9' : '#1c1917'
            const fbMid = dark ? '#2d2d2d' : '#f0f0f0'
            const fbBdr = dark ? '#3d3d3d' : '#cccccc'
            const mBg   = monacoHex(c.bg,      fbBg)
            const mFg   = monacoHex(c.fg,      fbFg)
            const mTb   = monacoHex(c.textbox, fbMid)
            const mDlg  = monacoHex(c.dialog,  fbMid)
            const mBdr  = monacoHex(c.border,  fbBdr)
            const mAcc  = monacoHex(c.accent,  '#0369a1')

            monaco.editor.defineTheme('synapse', {
                base: dark ? 'vs-dark' : 'vs',
                inherit: true,
                rules: [],
                colors: {
                    'editor.background':                    mBg,
                    'editor.foreground':                    mFg,
                    'editor.lineHighlightBackground':       mTb,
                    'editor.selectionBackground':           mTb + 'aa',
                    'editor.inactiveSelectionBackground':   mTb + '55',
                    'editorLineNumber.foreground':          mFg + '66',
                    'editorLineNumber.activeForeground':    mFg,
                    'editorCursor.foreground':              mFg,
                    'editorGutter.background':              mBg,
                    'editorWidget.background':              mDlg,
                    'editorWidget.border':                  mBdr,
                    'editorSuggestWidget.background':       mDlg,
                    'editorSuggestWidget.border':           mBdr,
                    'editorSuggestWidget.foreground':       mFg,
                    'editorSuggestWidget.selectedBackground': mTb,
                    'editorHoverWidget.background':         mDlg,
                    'editorHoverWidget.border':             mBdr,
                    'minimap.background':                   mBg,
                    'minimapSlider.background':             mTb + '55',
                    'minimapSlider.hoverBackground':        mTb + 'aa',
                    'scrollbarSlider.background':           mTb + '55',
                    'scrollbarSlider.hoverBackground':      mTb + 'aa',
                    'scrollbarSlider.activeBackground':     mTb,
                    'editorBracketMatch.background':        mTb + '44',
                    'editorBracketMatch.border':            mFg + '88',
                    'input.background':                     mTb,
                    'input.foreground':                     mFg,
                    'input.border':                         mBdr,
                    'focusBorder':                          mAcc,
                    'list.hoverBackground':                 mTb,
                    'list.activeSelectionBackground':       mTb,
                    'list.activeSelectionForeground':       mFg,
                },
            })
            monaco.editor.setTheme('synapse')
        })

    } catch (e) {
        console.error('[Theme] applyTheme failed:', e)
    }
}

// ─── Public helpers ───────────────────────────────────────────────────────────

export function getAvailableThemes() {
    return Object.keys(themeModules)
}

export function themeIdToDisplayName(id) {
    const names = {
        'cool-kid': 'Cool Kid', 'elysian-fields': 'Elysian Fields',
        'freeman': 'Freeman', 'hazy-trips': 'Hazy Trip',
        'hollywood-classic': 'Hollywood Classic', 'hollywood-dark': 'Hollywood Dark',
        'hollywood-glass': 'Hollywood Glass', 'hollywood-light': 'Hollywood Light',
        'hollywood-novo': 'Hollywood Novo', 'hollywood-fluent': 'Hollywood Fluent',
        'kyoto': 'Kyoto', 'neon': 'Neon', 'seven': 'Seven', 'unikoi': 'Unikoi',
    }
    return names[id] || id.charAt(0).toUpperCase() + id.slice(1)
}

export async function getThemeSettings(themeId) {
    if (!themeJsonLoaders[themeId]) return { id: themeId }
    try {
        const mod = await themeJsonLoaders[themeId]()
        const json = mod.default || mod
        return json.settingOverrides
            ? { id: json.id || themeId, name: json.name || themeId, ...json.settingOverrides }
            : json
    } catch (_) {
        return { id: themeId }
    }
}

export async function applyCustomCssTheme() { return false }
