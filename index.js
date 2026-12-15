const MODULE_NAME = 'like-theme-manager';
const ROOT_ID = 'ltm-root';
const SORT_STORAGE_KEY = 'ltm_sort_mode_v1';
const META_STORAGE_KEY = 'ltm_theme_meta_v1';
const GROUP_STORAGE_KEY = 'ltm_groups_v1';
const CHUNK_FIRST = 60;
const CHUNK_STEP = 80;

let powerUserMod = null;
let cachedThemes = [];
let searchKeyword = '';
let isBusy = false;
let isApplyingTheme = false;
let isListRendered = false;
let searchTimer = null;
let renderToken = 0;
let activePopover = null;
let popoverCleanup = null;

const SORT_OPTIONS = [
    { id: 'name_asc', label: 'A → Z', short: 'A→Z' },
    { id: 'name_desc', label: 'Z → A', short: 'Z→A' },
    { id: 'new_desc', label: '新 → 旧', short: '新→旧' },
    { id: 'old_asc', label: '旧 → 新', short: '旧→新' },
];

let sortMode = (() => {
    const saved = localStorage.getItem(SORT_STORAGE_KEY);
    return SORT_OPTIONS.some((o) => o.id === saved) ? saved : 'name_asc';
})();

let themeMeta = (() => {
    try {
        const parsed = JSON.parse(localStorage.getItem(META_STORAGE_KEY) || '{}');
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
})();

let groupState = (() => {
    try {
        const parsed = JSON.parse(localStorage.getItem(GROUP_STORAGE_KEY) || 'null');
        if (parsed && Array.isArray(parsed.groups) && parsed.map && typeof parsed.map === 'object') {
            return {
                groups: parsed.groups.filter((g) => g && g.id && g.name),
                map: parsed.map,
                ungroupedCollapsed: Boolean(parsed.ungroupedCollapsed),
            };
        }
    } catch {}
    return { groups: [], map: {}, ungroupedCollapsed: false };
})();

const STRAY_NATIVE_BUTTONS = [
    '#ui-preset-update-button',
    '#ui-preset-save-button',
    '#ui-preset-save-as-button',
    '#ui-preset-rename-button',
    '#ui-preset-new-button',
    '#ui-preset-delete-button',
    '#theme-rename-button',
    '#theme-update-button',
    '#theme-save-button',
    '#theme-delete-button',
];

const COLOR_FIELDS = [
    { key: 'main_text_color', varName: '--SmartThemeBodyColor', type: 'main', picker: '#main-text-color-picker', def: 'rgba(220, 220, 210, 1)' },
    { key: 'italics_text_color', varName: '--SmartThemeEmColor', type: 'italics', picker: '#italics-color-picker', def: 'rgba(145, 145, 145, 1)' },
    { key: 'underline_text_color', varName: '--SmartThemeUnderlineColor', type: 'underline', picker: '#underline-color-picker', def: 'rgba(188, 231, 203, 1)' },
    { key: 'quote_text_color', varName: '--SmartThemeQuoteColor', type: 'quote', picker: '#quote-color-picker', def: 'rgba(225, 138, 36, 1)' },
    { key: 'blur_tint_color', varName: '--SmartThemeBlurTintColor', type: 'blurTint', picker: '#blur-tint-color-picker', def: 'rgba(23, 23, 23, 1)' },
    { key: 'chat_tint_color', varName: '--SmartThemeChatTintColor', type: 'chatTint', picker: '#chat-tint-color-picker', def: 'rgba(23, 23, 23, 0.5)' },
    { key: 'user_mes_blur_tint_color', varName: '--SmartThemeUserMesBlurTintColor', type: 'userMesBlurTint', picker: '#user-mes-blur-tint-color-picker', def: 'rgba(0, 0, 0, 0.3)' },
    { key: 'bot_mes_blur_tint_color', varName: '--SmartThemeBotMesBlurTintColor', type: 'botMesBlurTint', picker: '#bot-mes-blur-tint-color-picker', def: 'rgba(60, 60, 60, 0.3)' },
    { key: 'shadow_color', varName: '--SmartThemeShadowColor', type: 'shadow', picker: '#shadow-color-picker', def: 'rgba(0, 0, 0, 0.5)' },
    { key: 'border_color', varName: '--SmartThemeBorderColor', type: 'border', picker: '#border-color-picker', def: 'rgba(0, 0, 0, 0.5)' },
];

const BOOL_FIELDS = [
    { key: 'noShadows', selector: '#noShadows-checkbox', def: false },
    { key: 'waifuMode', selector: '#waifuMode', def: false },
    { key: 'bogus_folders', selector: '#bogus_folders', def: false },
    { key: 'zoomed_avatar_magnification', selector: '#zoomed_avatar_magnification', def: false },
    { key: 'reduced_motion', selector: '#reduced_motion', def: false },
    { key: 'compact_input_area', selector: '#compact_input_area', def: false },
    { key: 'movingUI', selector: '#movingUI', def: false },
    { key: 'fast_ui_mode', selector: '#fast_ui_mode', def: false },
    { key: 'show_swipe_num', selector: '#show_swipe_num', def: false },
    { key: 'click_to_edit', selector: '#click_to_edit', def: false },
];

const SELECT_FIELDS = [
    { key: 'chat_display', selector: '#chat_display', def: 0 },
    { key: 'avatar_style', selector: '#avatar_style', def: 0 },
    { key: 'media_display', selector: '#media_display', def: 0 },
];

const REPAINT_SELECTORS = '#top-bar, #top-settings-holder, #form_sheld, #send_form, #qr--bar';

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function saveThemeMeta() {
    try {
        localStorage.setItem(META_STORAGE_KEY, JSON.stringify(themeMeta));
    } catch {}
}

function saveGroupState() {
    try {
        localStorage.setItem(GROUP_STORAGE_KEY, JSON.stringify(groupState));
    } catch {}
}

function extractThemeTimestamp(theme) {
    const raw = theme?.updated_at ?? theme?.mtime ?? theme?.created_at ?? theme?.date ?? theme?.timestamp;
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw === 'string' && raw.trim()) {
        const parsed = Date.parse(raw);
        if (Number.isFinite(parsed)) return parsed;
    }
    return 0;
}

function syncThemeMeta(themes, markNewAsNow = false) {
    let dirty = false;
    const now = Date.now();
    const valid = new Set();

    themes.forEach((t, idx) => {
        if (!t?.name) return;
        valid.add(t.name);
        if (themeMeta[t.name] === undefined) {
            const embedded = extractThemeTimestamp(t);
            themeMeta[t.name] = embedded || (markNewAsNow ? now + idx : now - (themes.length - idx) * 1000);
            dirty = true;
        }
    });

    for (const k of Object.keys(themeMeta)) {
        if (!valid.has(k)) {
            delete themeMeta[k];
            dirty = true;
        }
    }

    if (dirty) saveThemeMeta();
}

function touchThemeTime(name) {
    if (!name) return;
    themeMeta[name] = Date.now();
    saveThemeMeta();
}

function getThemeTime(theme) {
    return extractThemeTimestamp(theme) || themeMeta[theme.name] || 0;
}

function sortThemesList(list) {
    const arr = [...list];
    if (sortMode === 'name_desc') {
        arr.sort((a, b) => b.name.localeCompare(a.name, 'zh-CN'));
    } else if (sortMode === 'new_desc') {
        arr.sort((a, b) => (getThemeTime(b) - getThemeTime(a)) || a.name.localeCompare(b.name, 'zh-CN'));
    } else if (sortMode === 'old_asc') {
        arr.sort((a, b) => (getThemeTime(a) - getThemeTime(b)) || a.name.localeCompare(b.name, 'zh-CN'));
    } else {
        arr.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    }
    return arr;
}

function getStContext() {
    return window.SillyTavern?.getContext?.() || null;
}

function getHeaders() {
    const ctx = getStContext();
    if (typeof ctx?.getRequestHeaders === 'function') return ctx.getRequestHeaders();
    return { 'Content-Type': 'application/json' };
}

function notify(type, message) {
    if (window.toastr && typeof window.toastr[type] === 'function') {
        window.toastr[type](message, '', { timeOut: 1500, extendedTimeOut: 500 });
    } else {
        console.log(`[${MODULE_NAME}] ${message}`);
    }
}

function triggerSaveSettings() {
    const ctx = getStContext();
    if (typeof ctx?.saveSettingsDebounced === 'function') {
        ctx.saveSettingsDebounced();
        return;
    }
    if (typeof powerUserMod?.saveSettingsDebounced === 'function') {
        powerUserMod.saveSettingsDebounced();
    }
}

async function loadPowerUserModule() {
    if (powerUserMod) return powerUserMod;
    const candidates = ['/scripts/power-user.js', '../../../power-user.js', '../../../../scripts/power-user.js'];
    for (const path of candidates) {
        try {
            powerUserMod = await import(path);
            return powerUserMod;
        } catch {}
    }
    return null;
}

function getActiveThemeName() {
    return String(powerUserMod?.power_user?.theme || document.getElementById('themes')?.value || '');
}

function setThemesInMemory(freshThemes, markNewAsNow = false) {
    if (!Array.isArray(freshThemes)) return;
    cachedThemes = freshThemes.filter((t) => t && typeof t === 'object' && t.name);
    syncThemeMeta(cachedThemes, markNewAsNow);
    if (powerUserMod && Array.isArray(powerUserMod.themes)) {
        powerUserMod.themes.splice(0, powerUserMod.themes.length, ...cachedThemes);
    }
}

function syncNativeSelectOptionsSilently(preferredActiveName) {
    const selectEl = document.getElementById('themes');
    if (!selectEl) return;

    const targetActive = preferredActiveName ?? getActiveThemeName();
    const validNames = new Set(cachedThemes.map((t) => t.name));
    const existingNames = new Set();

    for (const opt of Array.from(selectEl.options)) {
        if (!validNames.has(opt.value)) opt.remove();
        else existingNames.add(opt.value);
    }

    const frag = document.createDocumentFragment();
    let added = false;
    for (const theme of cachedThemes) {
        if (!existingNames.has(theme.name)) {
            const opt = document.createElement('option');
            opt.value = theme.name;
            opt.textContent = theme.name;
            frag.appendChild(opt);
            existingNames.add(theme.name);
            added = true;
        }
    }
    if (added) selectEl.appendChild(frag);
    if (targetActive && validNames.has(targetActive)) selectEl.value = targetActive;
}

function sanitizeThemeName(raw) {
    return String(raw || '')
        .trim()
        .replace(/[\\/:*?"<>|]/g, '_')
        .replace(/\s+/g, ' ');
}

async function ltmConfirm(message) {
    const ctx = getStContext();
    if (ctx?.callGenericPopup && ctx?.POPUP_TYPE?.CONFIRM !== undefined) {
        return Boolean(await ctx.callGenericPopup(message, ctx.POPUP_TYPE.CONFIRM));
    }
    return window.confirm(message);
}

async function ltmPrompt(title, defaultValue = '') {
    const ctx = getStContext();
    if (ctx?.callGenericPopup && ctx?.POPUP_TYPE?.INPUT !== undefined) {
        const res = await ctx.callGenericPopup(title, ctx.POPUP_TYPE.INPUT, defaultValue);
        return res === null || res === false ? null : String(res);
    }
    return window.prompt(title, defaultValue);
}

async function apiSaveTheme(themeObj) {
    const response = await fetch('/api/themes/save', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(themeObj),
    });
    if (!response.ok) throw new Error(`保存失败 (${response.status})`);
}

async function apiDeleteTheme(themeName) {
    const response = await fetch('/api/themes/delete', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ name: themeName }),
    });
    if (!response.ok) throw new Error(`删除失败 (${response.status})`);
}

async function apiFetchLocalThemes() {
    const response = await fetch('/api/settings/get', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({}),
    });
    if (!response.ok) throw new Error(`读取失败 (${response.status})`);
    const data = await response.json();
    if (!Array.isArray(data?.themes)) throw new Error('无 themes 数据');
    return data.themes;
}

function closePopover() {
    if (activePopover) {
        activePopover.remove();
        activePopover = null;
    }
    if (popoverCleanup) {
        popoverCleanup();
        popoverCleanup = null;
    }
}

function openPopover(anchorEl, items) {
    closePopover();
    if (!anchorEl) return;

    const pop = document.createElement('div');
    pop.className = 'ltm-popover';

    for (const item of items) {
        if (item.divider) {
            const div = document.createElement('div');
            div.className = 'ltm-pop-divider';
            pop.appendChild(div);
            continue;
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = item.active ? 'ltm-pop-item ltm-pop-active' : 'ltm-pop-item';
        btn.innerHTML = `<span>${escapeHtml(item.label)}</span>${item.active ? '<i class="fa-solid fa-check"></i>' : ''}`;
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            closePopover();
            item.onClick?.();
        });
        pop.appendChild(btn);
    }

    document.body.appendChild(pop);
    activePopover = pop;

    const rect = anchorEl.getBoundingClientRect();
    const pw = pop.offsetWidth || 140;
    const ph = pop.offsetHeight || 120;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = rect.right - pw;
    if (left < 8) left = 8;
    if (left + pw > vw - 8) left = Math.max(8, vw - pw - 8);

    let top = rect.bottom + 4;
    if (top + ph > vh - 8) top = Math.max(8, rect.top - ph - 4);

    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;

    const onDown = (e) => {
        if (!pop.contains(e.target) && !anchorEl.contains(e.target)) closePopover();
    };
    const onKey = (e) => {
        if (e.key === 'Escape') closePopover();
    };
    const listEl = document.querySelector(`#${ROOT_ID} .ltm-list`);
    const onScroll = () => closePopover();

    setTimeout(() => {
        document.addEventListener('pointerdown', onDown, true);
        document.addEventListener('keydown', onKey, true);
        listEl?.addEventListener('scroll', onScroll, { passive: true });
    }, 0);

    popoverCleanup = () => {
        document.removeEventListener('pointerdown', onDown, true);
        document.removeEventListener('keydown', onKey, true);
        listEl?.removeEventListener('scroll', onScroll);
    };
}

function normalizeThemeForApply(raw) {
    const norm = { ...raw };
    for (const f of COLOR_FIELDS) {
        if (norm[f.key] === undefined) norm[f.key] = f.def;
    }
    if (norm.blur_strength === undefined) norm.blur_strength = 10;
    if (norm.shadow_width === undefined) norm.shadow_width = 2;
    if (norm.font_scale === undefined) norm.font_scale = 1;
    if (norm.chat_width === undefined) norm.chat_width = 50;
    for (const sf of SELECT_FIELDS) {
        if (norm[sf.key] === undefined) norm[sf.key] = sf.def;
    }
    for (const bf of BOOL_FIELDS) {
        if (norm[bf.key] === undefined) norm[bf.key] = bf.def;
    }
    norm.custom_css = typeof raw.custom_css === 'string' ? raw.custom_css : '';
    return norm;
}

function syncCheckboxIfDiff(selector, desiredBool) {
    const el = document.querySelector(selector);
    if (!el) return;
    const target = Boolean(desiredBool);
    if (el.checked !== target) $(el).prop('checked', target).trigger('change');
}

function syncSelectIfDiff(selector, desiredVal) {
    const el = document.querySelector(selector);
    if (!el) return;
    const target = String(desiredVal);
    if (String(el.value) !== target) $(el).val(target).trigger('change');
}

function syncRangeIfDiff(selector, desiredVal) {
    const el = document.querySelector(selector);
    if (!el || desiredVal === undefined || desiredVal === null) return;
    const target = String(desiredVal);
    if (String(el.value) !== target) $(el).val(target).trigger('input');
}

function ensureSingleCustomStyle(newCss) {
    document.querySelectorAll('style#custom-style').forEach((n) => n.remove());
    const style = document.createElement('style');
    style.id = 'custom-style';
    style.textContent = newCss;
    document.head.appendChild(style);

    const cssArea = document.getElementById('customCSS');
    if (cssArea && cssArea.value !== newCss) cssArea.value = newCss;
}

function forceChromeRepaint() {
    requestAnimationFrame(() => {
        const targets = Array.from(document.querySelectorAll(REPAINT_SELECTORS));
        const prevTransforms = targets.map((el) => el.style.transform);
        for (const el of targets) el.style.transform = 'translateZ(0)';
        void document.body.offsetHeight;
        requestAnimationFrame(() => {
            targets.forEach((el, i) => {
                el.style.transform = prevTransforms[i];
            });
            window.dispatchEvent(new Event('resize'));
        });
    });
}

function isThemeContentChanged(oldObj, newObj) {
    if (!oldObj || !newObj) return true;
    if ((oldObj.custom_css || '') !== (newObj.custom_css || '')) return true;
    if (oldObj.blur_strength !== newObj.blur_strength || oldObj.shadow_width !== newObj.shadow_width) return true;
    if (oldObj.chat_display !== newObj.chat_display || oldObj.avatar_style !== newObj.avatar_style) return true;
    for (const f of COLOR_FIELDS) {
        if (oldObj[f.key] !== newObj[f.key]) return true;
    }
    return false;
}

async function applyThemeObjectCleanly(themeObj) {
    if (!themeObj || !themeObj.name) return;
    isApplyingTheme = true;

    const normalized = normalizeThemeForApply(themeObj);
    const pu = powerUserMod?.power_user || null;
    const origInSt = powerUserMod?.themes;
    let patchedIdx = -1;
    let savedOrigRef = null;

    try {
        document.querySelectorAll('style#custom-style').forEach((n) => n.remove());
        if (pu) pu.custom_css = '';

        if (Array.isArray(origInSt)) {
            patchedIdx = origInSt.findIndex((t) => t && t.name === themeObj.name);
            if (patchedIdx >= 0) {
                savedOrigRef = origInSt[patchedIdx];
                origInSt[patchedIdx] = normalized;
            } else {
                origInSt.push(normalized);
                patchedIdx = origInSt.length - 1;
            }
        }

        syncNativeSelectOptionsSilently(themeObj.name);
        const selectEl = document.getElementById('themes');
        let usedNative = false;

        if (selectEl && selectEl.value === themeObj.name) {
            $(selectEl).trigger('change');
            usedNative = true;
            await new Promise((r) => requestAnimationFrame(r));
        } else if (typeof powerUserMod?.applyTheme === 'function') {
            await powerUserMod.applyTheme(themeObj.name);
            usedNative = true;
        }

        const rootStyle = document.documentElement.style;
        for (const f of COLOR_FIELDS) {
            const val = normalized[f.key];
            if (pu && pu[f.key] !== val) pu[f.key] = val;
            if (rootStyle.getPropertyValue(f.varName).trim() !== String(val).trim()) {
                rootStyle.setProperty(f.varName, val);
                if (!usedNative && typeof powerUserMod?.applyThemeColor === 'function') {
                    try { powerUserMod.applyThemeColor(f.type); } catch {}
                }
            }
            const pickerEl = document.querySelector(f.picker);
            if (pickerEl && pickerEl.color !== val) {
                try { pickerEl.color = val; } catch {}
            }
        }

        if (pu) {
            pu.blur_strength = normalized.blur_strength;
            pu.shadow_width = normalized.shadow_width;
            pu.font_scale = normalized.font_scale;
            pu.chat_width = normalized.chat_width;
            pu.theme = normalized.name;
            pu.custom_css = normalized.custom_css;
        }

        syncRangeIfDiff('#blur_strength', normalized.blur_strength);
        syncRangeIfDiff('#shadow_width', normalized.shadow_width);
        syncRangeIfDiff('#font_scale', normalized.font_scale);
        syncRangeIfDiff('#chat_width', normalized.chat_width);
        rootStyle.setProperty('--blurStrength', `${normalized.blur_strength}px`);
        rootStyle.setProperty('--SmartThemeBlurStrength', `${normalized.blur_strength}px`);
        rootStyle.setProperty('--shadowWidth', `${normalized.shadow_width}px`);

        for (const sf of SELECT_FIELDS) {
            if (pu) pu[sf.key] = normalized[sf.key];
            syncSelectIfDiff(sf.selector, normalized[sf.key]);
        }

        for (const bf of BOOL_FIELDS) {
            const val = Boolean(normalized[bf.key]);
            if (pu) pu[bf.key] = val;
            syncCheckboxIfDiff(bf.selector, val);
        }

        ensureSingleCustomStyle(normalized.custom_css);
        forceChromeRepaint();

        triggerSaveSettings();
        updateActiveItemUI(themeObj.name);
    } finally {
        if (Array.isArray(origInSt) && patchedIdx >= 0 && savedOrigRef) {
            origInSt[patchedIdx] = savedOrigRef;
        }
        isApplyingTheme = false;
    }
}

async function applyThemeByName(themeName) {
    if (isBusy || isApplyingTheme) return;

    let target = cachedThemes.find((t) => t.name === themeName);
    if (!target) {
        await handleRescanLocal(true, false);
        target = cachedThemes.find((t) => t.name === themeName);
    }
    if (!target) {
        notify('warning', '未找到该美化');
        return;
    }

    try {
        await applyThemeObjectCleanly(target);
    } catch (err) {
        console.error(`[${MODULE_NAME}] Apply failed:`, err);
        notify('error', '切换失败');
    }
}

async function handleRescanLocal(silent = false, autoReloadIfChanged = true) {
    if (isBusy) return;
    isBusy = true;
    setLoadingState(true);

    try {
        const hadLoaded = cachedThemes.length > 0;
        const oldNames = new Set(cachedThemes.map((t) => t.name));
        const activeName = getActiveThemeName();
        const oldActiveObj = hadLoaded ? cachedThemes.find((t) => t.name === activeName) : null;

        const freshThemes = await apiFetchLocalThemes();
        const newNames = new Set(freshThemes.map((t) => t?.name).filter(Boolean));

        let added = 0;
        let removed = 0;
        for (const n of newNames) if (!oldNames.has(n)) added++;
        for (const n of oldNames) if (!newNames.has(n)) removed++;

        setThemesInMemory(freshThemes, hadLoaded);
        syncNativeSelectOptionsSilently(activeName);

        if (hadLoaded && autoReloadIfChanged && activeName) {
            const newActiveObj = cachedThemes.find((t) => t.name === activeName);
            if (newActiveObj && isThemeContentChanged(oldActiveObj, newActiveObj)) {
                touchThemeTime(activeName);
                await applyThemeObjectCleanly(newActiveObj);
            }
        }

        refreshUI();
        if (!silent) {
            const diff = added || removed ? ` (+${added}/-${removed})` : '';
            notify('success', `共 ${cachedThemes.length} 个${diff}`);
        }
    } catch (err) {
        console.error(`[${MODULE_NAME}] Rescan failed:`, err);
        if (!silent) notify('error', '扫描失败');
    } finally {
        isBusy = false;
        setLoadingState(false);
    }
}

async function handleImportFiles(fileList) {
    if (!fileList || !fileList.length || isBusy) return;
    isBusy = true;
    setLoadingState(true);

    const activeName = getActiveThemeName();
    let successCount = 0;
    let failCount = 0;
    let updatedActiveObj = null;

    try {
        for (const file of Array.from(fileList)) {
            try {
                const parsed = JSON.parse(await file.text());
                if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                    throw new Error('JSON 无效');
                }
                const finalName = sanitizeThemeName(parsed.name || file.name.replace(/\.json$/i, ''));
                if (!finalName) throw new Error('无名称');

                parsed.name = finalName;
                await apiSaveTheme(parsed);

                const idx = cachedThemes.findIndex((t) => t.name === finalName);
                if (idx >= 0) cachedThemes[idx] = parsed;
                else cachedThemes.push(parsed);

                touchThemeTime(finalName);
                if (finalName === activeName) updatedActiveObj = parsed;
                successCount++;
            } catch (fileErr) {
                console.error(`[${MODULE_NAME}] Import error (${file.name}):`, fileErr);
                failCount++;
            }
        }

        setThemesInMemory(cachedThemes, true);
        syncNativeSelectOptionsSilently(activeName);

        if (updatedActiveObj) await applyThemeObjectCleanly(updatedActiveObj);
        refreshUI();

        if (successCount > 0 && failCount === 0) notify('success', `已导入 ${successCount} 个`);
        else if (successCount > 0 && failCount > 0) notify('warning', `导入 ${successCount}，失败 ${failCount}`);
        else if (failCount > 0) notify('error', `导入失败 ${failCount} 个`);
    } finally {
        isBusy = false;
        setLoadingState(false);
    }
}

async function handleRenameTheme(oldName) {
    if (isBusy) return;
    const targetIdx = cachedThemes.findIndex((t) => t.name === oldName);
    if (targetIdx < 0) return;

    const input = await ltmPrompt('重命名：', oldName);
    if (input === null) return;

    const newName = sanitizeThemeName(input);
    if (!newName || newName === oldName) return;

    if (cachedThemes.some((t) => t.name === newName)) {
        notify('warning', '名称已存在');
        return;
    }

    isBusy = true;
    setLoadingState(true);

    try {
        const activeName = getActiveThemeName();
        const renamedObj = { ...cachedThemes[targetIdx], name: newName };

        await apiSaveTheme(renamedObj);
        await apiDeleteTheme(oldName);

        cachedThemes[targetIdx] = renamedObj;
        if (themeMeta[oldName] !== undefined) {
            themeMeta[newName] = themeMeta[oldName];
            delete themeMeta[oldName];
            saveThemeMeta();
        }
        if (groupState.map[oldName]) {
            groupState.map[newName] = groupState.map[oldName];
            delete groupState.map[oldName];
            saveGroupState();
        }

        setThemesInMemory(cachedThemes);

        if (activeName === oldName) {
            if (powerUserMod?.power_user) powerUserMod.power_user.theme = newName;
            syncNativeSelectOptionsSilently(newName);
            triggerSaveSettings();
        } else {
            syncNativeSelectOptionsSilently(activeName);
        }

        refreshUI();
    } catch (err) {
        console.error(`[${MODULE_NAME}] Rename failed:`, err);
        notify('error', '重命名失败');
    } finally {
        isBusy = false;
        setLoadingState(false);
    }
}

async function handleDeleteTheme(themeName) {
    if (isBusy) return;
    if (!(await ltmConfirm(`删除「${themeName}」？`))) return;

    isBusy = true;
    setLoadingState(true);

    try {
        const activeName = getActiveThemeName();
        await apiDeleteTheme(themeName);

        cachedThemes = cachedThemes.filter((t) => t.name !== themeName);
        if (groupState.map[themeName]) {
            delete groupState.map[themeName];
            saveGroupState();
        }
        setThemesInMemory(cachedThemes);
        syncNativeSelectOptionsSilently(activeName === themeName ? '' : activeName);

        refreshUI();
        notify('success', '已删除');
    } catch (err) {
        console.error(`[${MODULE_NAME}] Delete failed:`, err);
        notify('error', '删除失败');
    } finally {
        isBusy = false;
        setLoadingState(false);
    }
}

function handleExportTheme(themeName) {
    const target = cachedThemes.find((t) => t.name === themeName);
    if (!target) return;
    const blob = new Blob([JSON.stringify(target, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeThemeName(themeName) || 'theme'}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

async function handleSaveCurrentChanges() {
    if (isBusy) return;
    const activeName = getActiveThemeName();
    if (!activeName) {
        notify('warning', '未选美化');
        return;
    }

    const pu = powerUserMod?.power_user;
    if (!pu) {
        const nativeBtn = document.getElementById('ui-preset-update-button');
        if (nativeBtn) {
            nativeBtn.click();
            setTimeout(() => handleRescanLocal(true, false), 450);
        } else {
            notify('warning', '无法获取数据');
        }
        return;
    }

    isBusy = true;
    setLoadingState(true);

    try {
        const existingIdx = cachedThemes.findIndex((t) => t.name === activeName);
        const baseObj = existingIdx >= 0 ? { ...cachedThemes[existingIdx] } : { name: activeName };
        const cssArea = document.getElementById('customCSS');

        const snapshot = {
            ...baseObj,
            name: activeName,
            blur_strength: pu.blur_strength,
            shadow_width: pu.shadow_width,
            font_scale: pu.font_scale,
            chat_width: pu.chat_width,
            waifuMode: pu.waifuMode,
            movingUI: pu.movingUI,
            bogus_folders: pu.bogus_folders,
            zoomed_avatar_magnification: pu.zoomed_avatar_magnification,
            reduced_motion: pu.reduced_motion,
            compact_input_area: pu.compact_input_area,
            show_swipe_num: pu.show_swipe_num,
            click_to_edit: pu.click_to_edit,
            noShadows: pu.noShadows,
            chat_display: pu.chat_display,
            avatar_style: pu.avatar_style,
            media_display: pu.media_display,
            custom_css: cssArea ? String(cssArea.value ?? '') : String(pu.custom_css ?? ''),
        };

        for (const f of COLOR_FIELDS) {
            if (pu[f.key] !== undefined) snapshot[f.key] = pu[f.key];
        }

        await apiSaveTheme(snapshot);

        if (existingIdx >= 0) cachedThemes[existingIdx] = snapshot;
        else cachedThemes.push(snapshot);
        touchThemeTime(activeName);
        setThemesInMemory(cachedThemes);
        refreshUI();
        notify('success', '已保存');
    } catch (err) {
        console.error(`[${MODULE_NAME}] Save failed:`, err);
        notify('error', '保存失败');
    } finally {
        isBusy = false;
        setLoadingState(false);
    }
}

async function createGroup(assignThemeName = null) {
    const raw = await ltmPrompt('新建分组名称：', '');
    if (raw === null) return;
    const name = raw.trim();
    if (!name) return;
    if (groupState.groups.some((g) => g.name === name)) {
        notify('warning', '分组已存在');
        return;
    }

    const id = `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    groupState.groups.push({ id, name, collapsed: false });
    if (assignThemeName) groupState.map[assignThemeName] = id;
    saveGroupState();
    refreshUI();
}

async function renameGroup(groupId) {
    const grp = groupState.groups.find((g) => g.id === groupId);
    if (!grp) return;
    const raw = await ltmPrompt('重命名分组：', grp.name);
    if (raw === null) return;
    const name = raw.trim();
    if (!name || name === grp.name) return;
    if (groupState.groups.some((g) => g.id !== groupId && g.name === name)) {
        notify('warning', '分组已存在');
        return;
    }
    grp.name = name;
    saveGroupState();
    refreshUI();
}

async function deleteGroup(groupId) {
    const grp = groupState.groups.find((g) => g.id === groupId);
    if (!grp) return;
    if (!(await ltmConfirm(`删除分组「${grp.name}」？（主题不会删除）`))) return;

    groupState.groups = groupState.groups.filter((g) => g.id !== groupId);
    for (const [themeName, gid] of Object.entries(groupState.map)) {
        if (gid === groupId) delete groupState.map[themeName];
    }
    saveGroupState();
    refreshUI();
}

function assignThemeToGroup(themeName, groupId) {
    if (!themeName) return;
    if (groupId) groupState.map[themeName] = groupId;
    else delete groupState.map[themeName];
    saveGroupState();
    refreshUI();
}

function openGroupAssignMenu(themeName, anchorEl) {
    const curGid = groupState.map[themeName] || '';
    const items = groupState.groups.map((g) => ({
        label: g.name,
        active: g.id === curGid,
        onClick: () => assignThemeToGroup(themeName, g.id),
    }));

    if (curGid) {
        if (items.length) items.push({ divider: true });
        items.push({
            label: '移出分组',
            active: false,
            onClick: () => assignThemeToGroup(themeName, ''),
        });
    }

    if (items.length) items.push({ divider: true });
    items.push({
        label: '+ 新建分组',
        active: false,
        onClick: () => createGroup(themeName),
    });

    openPopover(anchorEl, items);
}

function openSortMenu(anchorEl) {
    const items = SORT_OPTIONS.map((opt) => ({
        label: opt.label,
        active: sortMode === opt.id,
        onClick: () => {
            if (sortMode === opt.id) return;
            sortMode = opt.id;
            localStorage.setItem(SORT_STORAGE_KEY, sortMode);
            updateSortButtonLabel();
            refreshUI();
        },
    }));
    openPopover(anchorEl, items);
}

function setLoadingState(loading) {
    const rootEl = document.getElementById(ROOT_ID);
    if (!rootEl) return;
    rootEl.classList.toggle('ltm-busy', loading);
    rootEl.querySelector('.ltm-rescan-btn i')?.classList.toggle('fa-spin', loading);
}

function locateAndHideNativeArea() {
    const $select = $('#themes');
    if (!$select.length) return null;

    const $parent = $select.parent();
    const hasUnrelatedControls =
        $parent.find('#avatar_style, #chat_display, #media_display, #customCSS, .inline-drawer').length > 0 ||
        $parent.is('#user-settings-block-content, #user-settings-block');

    const toHide = [];

    if (!hasUnrelatedControls && $parent.length) {
        toHide.push($parent);
        const $next = $parent.next();
        if (
            $next.length &&
            !$next.is(`#${ROOT_ID}`) &&
            !$next.find('select, textarea, input[type="range"], .inline-drawer, #avatar_style, #chat_display, #media_display').length
        ) {
            const btnSelector = STRAY_NATIVE_BUTTONS.join(', ');
            const looksLikeThemeBtnRow =
                $next.is(btnSelector) ||
                $next.find(btnSelector).length > 0 ||
                ($next.is('div, span') &&
                    $next.children().length > 0 &&
                    $next.children().length <= 5 &&
                    $next.find('.fa-pencil, .fa-pen, .fa-floppy-disk, .fa-trash, .fa-trash-can').length > 0 &&
                    $next.text().trim() === '');

            if (looksLikeThemeBtnRow) toHide.push($next);
        }
    } else {
        toHide.push($select);
        $select.siblings('button, .menu_button, .fa-pencil, .fa-pen').each((_, el) => {
            const $el = $(el);
            if (!$el.closest(`#${ROOT_ID}`).length) toHide.push($el);
        });
    }

    for (const sel of STRAY_NATIVE_BUTTONS) {
        const $btn = $(sel);
        if ($btn.length) toHide.push($btn);
    }

    for (const $el of toHide) {
        $el.addClass('ltm-native-hidden-target ltm-native-hidden').attr('data-ltm-hidden', '1');
    }

    return !hasUnrelatedControls && $parent.length ? $parent : $select;
}

function updateHeaderSummary() {
    const rootEl = document.getElementById(ROOT_ID);
    if (!rootEl) return;
    const total = cachedThemes.length;
    const activeName = getActiveThemeName();
    const titleEl = rootEl.querySelector('.ltm-header-title');
    const countEl = rootEl.querySelector('.ltm-header-count');
    const searchInput = rootEl.querySelector('.ltm-search-input');

    if (titleEl) {
        titleEl.textContent = activeName || '未选择美化';
        titleEl.title = activeName || '美化管理';
    }
    if (countEl) countEl.textContent = total ? `(${total})` : '';
    if (searchInput) searchInput.placeholder = total ? `搜索 ${total} 个美化...` : '搜索美化...';
}

function updateSortButtonLabel() {
    const labelEl = document.querySelector(`#${ROOT_ID} .ltm-sort-label`);
    if (!labelEl) return;
    const opt = SORT_OPTIONS.find((o) => o.id === sortMode) || SORT_OPTIONS[0];
    labelEl.textContent = opt.short;
}

function updateActiveItemUI(activeName) {
    const rootEl = document.getElementById(ROOT_ID);
    if (!rootEl) return;
    const name = activeName ?? getActiveThemeName();
    const titleEl = rootEl.querySelector('.ltm-header-title');
    if (titleEl) {
        titleEl.textContent = name || '未选择美化';
        titleEl.title = name || '美化管理';
    }

    if (!isListRendered) return;
    const listEl = rootEl.querySelector('.ltm-list');
    if (!listEl) return;

    listEl.querySelectorAll('.ltm-item.ltm-active').forEach((el) => {
        if (el.dataset.name !== name) {
            el.classList.remove('ltm-active');
            el.querySelector('.ltm-badge')?.remove();
        }
    });

    listEl.querySelectorAll('.ltm-item').forEach((el) => {
        if (el.dataset.name === name && !el.classList.contains('ltm-active')) {
            el.classList.add('ltm-active');
            const mainBtn = el.querySelector('.ltm-item-main');
            if (mainBtn && !mainBtn.querySelector('.ltm-badge')) {
                const badge = document.createElement('span');
                badge.className = 'ltm-badge';
                badge.textContent = '使用中';
                mainBtn.appendChild(badge);
            }
        }
    });
}

function buildItemHtml(theme, activeName) {
    const isActive = theme.name === activeName;
    const esc = escapeHtml(theme.name);
    return (
        `<div class="ltm-item${isActive ? ' ltm-active' : ''}" data-name="${esc}">` +
            `<button type="button" class="ltm-item-main" title="${esc}">` +
                `<span class="ltm-dot"></span>` +
                `<span class="ltm-item-name">${esc}</span>` +
                (isActive ? '<span class="ltm-badge">使用中</span>' : '') +
            `</button>` +
            `<div class="ltm-item-actions">` +
                `<button type="button" class="menu_button ltm-icon-btn ltm-group-assign-btn" title="分组"><i class="fa-solid fa-folder"></i></button>` +
                `<button type="button" class="menu_button ltm-icon-btn ltm-rename-btn" title="重命名"><i class="fa-solid fa-pen"></i></button>` +
                `<button type="button" class="menu_button ltm-icon-btn ltm-export-btn" title="导出"><i class="fa-solid fa-download"></i></button>` +
                `<button type="button" class="menu_button ltm-icon-btn ltm-delete-btn" title="删除"><i class="fa-solid fa-trash-can"></i></button>` +
            `</div>` +
        `</div>`
    );
}

function appendItemsChunked(container, themes, activeName, token) {
    if (!themes.length) return;
    if (themes.length <= CHUNK_FIRST) {
        container.innerHTML = themes.map((t) => buildItemHtml(t, activeName)).join('');
        return;
    }

    container.innerHTML = themes.slice(0, CHUNK_FIRST).map((t) => buildItemHtml(t, activeName)).join('');
    let offset = CHUNK_FIRST;

    const pump = () => {
        if (token !== renderToken || !container.isConnected) return;
        const slice = themes.slice(offset, offset + CHUNK_STEP);
        if (!slice.length) return;
        container.insertAdjacentHTML('beforeend', slice.map((t) => buildItemHtml(t, activeName)).join(''));
        offset += CHUNK_STEP;
        if (offset < themes.length) requestAnimationFrame(pump);
    };
    requestAnimationFrame(pump);
}

function renderList() {
    const rootEl = document.getElementById(ROOT_ID);
    if (!rootEl) return;

    renderToken++;
    const token = renderToken;
    updateHeaderSummary();

    const listEl = rootEl.querySelector('.ltm-list');
    if (!listEl) return;

    const activeName = getActiveThemeName();
    const kw = searchKeyword.trim().toLowerCase();
    const clearBtn = rootEl.querySelector('.ltm-search-clear');
    if (clearBtn) clearBtn.hidden = !kw;

    const sorted = sortThemesList(cachedThemes);
    const filtered = kw ? sorted.filter((t) => t.name.toLowerCase().includes(kw)) : sorted;

    if (!filtered.length) {
        listEl.innerHTML = `<div class="ltm-empty">${kw ? '无匹配美化' : '暂无美化'}</div>`;
        isListRendered = true;
        return;
    }

    const hasGroups = groupState.groups.length > 0;
    if (!hasGroups) {
        appendItemsChunked(listEl, filtered, activeName, token);
        isListRendered = true;
        return;
    }

    const validGroupIds = new Set(groupState.groups.map((g) => g.id));
    const buckets = new Map();
    for (const g of groupState.groups) buckets.set(g.id, []);
    const ungrouped = [];

    for (const theme of filtered) {
        const gid = groupState.map[theme.name];
        if (gid && validGroupIds.has(gid)) buckets.get(gid).push(theme);
        else ungrouped.push(theme);
    }

    const sections = [];
    for (const g of groupState.groups) {
        const items = buckets.get(g.id) || [];
        if (kw && !items.length) continue;
        sections.push({
            id: g.id,
            name: g.name,
            collapsed: kw ? false : Boolean(g.collapsed),
            items,
            editable: true,
        });
    }
    if (ungrouped.length) {
        sections.push({
            id: '__ungrouped__',
            name: '未分组',
            collapsed: kw ? false : Boolean(groupState.ungroupedCollapsed),
            items: ungrouped,
            editable: false,
        });
    }

    const frag = document.createDocumentFragment();
    const toPopulate = [];

    for (const sec of sections) {
        const grpEl = document.createElement('div');
        grpEl.className = sec.collapsed ? 'ltm-group ltm-collapsed' : 'ltm-group';
        grpEl.dataset.groupId = sec.id;
        grpEl._ltmItems = sec.items;

        const caretClass = sec.collapsed ? 'fa-chevron-right' : 'fa-chevron-down';
        const actionsHtml = sec.editable
            ? '<div class="ltm-group-actions">' +
                  '<button type="button" class="ltm-group-btn ltm-grp-rename-btn" title="重命名分组"><i class="fa-solid fa-pen"></i></button>' +
                  '<button type="button" class="ltm-group-btn ltm-grp-delete-btn" title="删除分组"><i class="fa-solid fa-trash-can"></i></button>' +
              '</div>'
            : '';

        grpEl.innerHTML =
            `<div class="ltm-group-header">` +
                `<div class="ltm-group-left">` +
                    `<i class="fa-solid ${caretClass} ltm-group-caret"></i>` +
                    `<span class="ltm-group-name">${escapeHtml(sec.name)}</span>` +
                    `<span class="ltm-group-count">(${sec.items.length})</span>` +
                `</div>` +
                actionsHtml +
            `</div>` +
            `<div class="ltm-group-body"></div>`;

        if (!sec.collapsed && sec.items.length) {
            toPopulate.push({ body: grpEl.querySelector('.ltm-group-body'), items: sec.items });
        }
        frag.appendChild(grpEl);
    }

    listEl.replaceChildren(frag);
    for (const job of toPopulate) {
        appendItemsChunked(job.body, job.items, activeName, token);
    }
    isListRendered = true;
}

function refreshUI() {
    const rootEl = document.getElementById(ROOT_ID);
    if (!rootEl) return;
    if (rootEl.classList.contains('ltm-open')) {
        renderList();
    } else {
        isListRendered = false;
        updateHeaderSummary();
    }
}

function scrollToActiveItem() {
    const rootEl = document.getElementById(ROOT_ID);
    if (!rootEl) return;
    const activeName = getActiveThemeName();
    if (!activeName) return;

    if (groupState.groups.length > 0) {
        const gid = groupState.map[activeName];
        const targetGrpId = gid && groupState.groups.some((g) => g.id === gid) ? gid : '__ungrouped__';
        if (targetGrpId === '__ungrouped__') {
            if (groupState.ungroupedCollapsed) {
                groupState.ungroupedCollapsed = false;
                saveGroupState();
                renderList();
            }
        } else {
            const grp = groupState.groups.find((g) => g.id === targetGrpId);
            if (grp && grp.collapsed) {
                grp.collapsed = false;
                saveGroupState();
                renderList();
            }
        }
    }

    const locate = () => {
        const activeEl = rootEl.querySelector('.ltm-list .ltm-item.ltm-active');
        if (activeEl) {
            activeEl.scrollIntoView({ block: 'nearest' });
            return true;
        }
        return false;
    };

    if (!locate()) {
        // 若目标在后续分块中，等待分块渲染完成后再定位
        let tries = 0;
        const retry = () => {
            if (locate() || ++tries > 20) return;
            requestAnimationFrame(retry);
        };
        requestAnimationFrame(retry);
    }
}

function buildManagerUI() {
    const opt = SORT_OPTIONS.find((o) => o.id === sortMode) || SORT_OPTIONS[0];
    return $(`
        <div id="${ROOT_ID}" class="inline-drawer ltm-drawer">
            <div class="inline-drawer-toggle inline-drawer-header ltm-drawer-header">
                <div class="ltm-header-left">
                    <span class="ltm-header-title">加载中...</span>
                    <span class="ltm-header-count"></span>
                </div>
                <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
            </div>
            <div class="inline-drawer-content ltm-drawer-content">
                <div class="ltm-search-row">
                    <div class="ltm-search-box">
                        <input type="search" class="text_pole ltm-search-input" placeholder="搜索美化..." autocomplete="off" />
                        <button type="button" class="ltm-search-clear" title="清空" hidden><i class="fa-solid fa-xmark"></i></button>
                    </div>
                    <button type="button" class="menu_button ltm-sort-btn" title="排序方式">
                        <i class="fa-solid fa-arrow-down-wide-short"></i><span class="ltm-sort-label">${opt.short}</span>
                    </button>
                    <button type="button" class="menu_button ltm-locate-btn" title="定位当前美化">
                        <i class="fa-solid fa-crosshairs"></i>
                    </button>
                </div>

                <div class="ltm-toolbar">
                    <button type="button" class="menu_button ltm-action-btn ltm-import-btn" title="导入 JSON">
                        <i class="fa-solid fa-file-import"></i><span>导入</span>
                    </button>
                    <button type="button" class="menu_button ltm-action-btn ltm-rescan-btn" title="热扫描本地美化">
                        <i class="fa-solid fa-rotate"></i><span>热扫描</span>
                    </button>
                    <button type="button" class="menu_button ltm-action-btn ltm-save-btn" title="覆盖保存当前美化">
                        <i class="fa-solid fa-floppy-disk"></i><span>保存</span>
                    </button>
                    <button type="button" class="menu_button ltm-action-btn ltm-add-group-btn" title="新建分组">
                        <i class="fa-solid fa-folder-plus"></i><span>分组</span>
                    </button>
                </div>

                <div class="ltm-list"></div>
                <input type="file" class="ltm-file-input" accept=".json,application/json" multiple />
            </div>
        </div>
    `);
}

function bindEvents($root) {
    $root.children('.inline-drawer-toggle').on('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        closePopover();

        const rootEl = $root[0];
        const contentEl = rootEl.querySelector('.ltm-drawer-content');
        const willOpen = !rootEl.classList.contains('ltm-open');
        rootEl.classList.toggle('ltm-open', willOpen);
        if (contentEl) contentEl.style.display = willOpen ? 'block' : 'none';

        const $icon = $(this).find('.inline-drawer-icon');
        $icon.toggleClass('down', !willOpen).toggleClass('up', willOpen);
        $icon.toggleClass('fa-circle-chevron-down', !willOpen).toggleClass('fa-circle-chevron-up', willOpen);

        if (willOpen) {
            if (!isListRendered) renderList();
            requestAnimationFrame(scrollToActiveItem);
        }
    });

    $root.on('click', '.ltm-import-btn', () => {
        closePopover();
        $root.find('.ltm-file-input').val('').trigger('click');
    });

    $root.on('change', '.ltm-file-input', (e) => {
        handleImportFiles(e.target.files);
    });

    $root.on('click', '.ltm-rescan-btn', () => {
        closePopover();
        handleRescanLocal(false, true);
    });

    $root.on('click', '.ltm-save-btn', () => {
        closePopover();
        handleSaveCurrentChanges();
    });

    $root.on('click', '.ltm-add-group-btn', () => {
        closePopover();
        createGroup(null);
    });

    $root.on('click', '.ltm-sort-btn', function (e) {
        e.stopPropagation();
        openSortMenu(this);
    });

    $root.on('click', '.ltm-locate-btn', () => {
        closePopover();
        if (searchKeyword) {
            searchKeyword = '';
            $root.find('.ltm-search-input').val('');
            renderList();
        }
        scrollToActiveItem();
    });

    $root.on('click', '.ltm-search-clear', () => {
        searchKeyword = '';
        $root.find('.ltm-search-input').val('').trigger('focus');
        renderList();
    });

    $root.on('input', '.ltm-search-input', (e) => {
        searchKeyword = e.target.value || '';
        if (searchTimer) clearTimeout(searchTimer);
        searchTimer = setTimeout(renderList, 90);
    });

    $root.on('click', '.ltm-group-header', function (e) {
        if ($(e.target).closest('.ltm-group-btn').length) return;
        closePopover();

        const grpEl = this.closest('.ltm-group');
        if (!grpEl) return;
        const gid = grpEl.dataset.groupId;
        const willCollapse = !grpEl.classList.contains('ltm-collapsed');

        grpEl.classList.toggle('ltm-collapsed', willCollapse);
        const caret = grpEl.querySelector('.ltm-group-caret');
        if (caret) {
            caret.classList.toggle('fa-chevron-right', willCollapse);
            caret.classList.toggle('fa-chevron-down', !willCollapse);
        }

        if (!searchKeyword.trim()) {
            if (gid === '__ungrouped__') {
                groupState.ungroupedCollapsed = willCollapse;
            } else {
                const grp = groupState.groups.find((g) => g.id === gid);
                if (grp) grp.collapsed = willCollapse;
            }
            saveGroupState();
        }

        const bodyEl = grpEl.querySelector('.ltm-group-body');
        if (!willCollapse && bodyEl && bodyEl.childElementCount === 0 && Array.isArray(grpEl._ltmItems)) {
            appendItemsChunked(bodyEl, grpEl._ltmItems, getActiveThemeName(), renderToken);
        }
    });

    $root.on('click', '.ltm-grp-rename-btn', function (e) {
        e.stopPropagation();
        closePopover();
        const gid = this.closest('.ltm-group')?.dataset.groupId;
        if (gid) renameGroup(gid);
    });

    $root.on('click', '.ltm-grp-delete-btn', function (e) {
        e.stopPropagation();
        closePopover();
        const gid = this.closest('.ltm-group')?.dataset.groupId;
        if (gid) deleteGroup(gid);
    });

    $root.on('click', '.ltm-item-main', function () {
        closePopover();
        const name = this.closest('.ltm-item')?.dataset.name;
        if (name) applyThemeByName(name);
    });

    $root.on('click', '.ltm-group-assign-btn', function (e) {
        e.stopPropagation();
        const name = this.closest('.ltm-item')?.dataset.name;
        if (name) openGroupAssignMenu(name, this);
    });

    $root.on('click', '.ltm-rename-btn', function (e) {
        e.stopPropagation();
        closePopover();
        const name = this.closest('.ltm-item')?.dataset.name;
        if (name) handleRenameTheme(name);
    });

    $root.on('click', '.ltm-export-btn', function (e) {
        e.stopPropagation();
        closePopover();
        const name = this.closest('.ltm-item')?.dataset.name;
        if (name) handleExportTheme(name);
    });

    $root.on('click', '.ltm-delete-btn', function (e) {
        e.stopPropagation();
        closePopover();
        const name = this.closest('.ltm-item')?.dataset.name;
        if (name) handleDeleteTheme(name);
    });

    $('#themes').off('change.ltm').on('change.ltm', () => {
        if (!isApplyingTheme) updateActiveItemUI();
    });
}

async function mountPlugin() {
    if (document.getElementById(ROOT_ID)) return;

    await loadPowerUserModule();
    const $anchor = locateAndHideNativeArea();
    if (!$anchor || !$anchor.length) return;

    const $root = buildManagerUI();
    $anchor.before($root);
    bindEvents($root);

    if (Array.isArray(powerUserMod?.themes) && powerUserMod.themes.length > 0) {
        setThemesInMemory(powerUserMod.themes, false);
        updateHeaderSummary();
    } else {
        await handleRescanLocal(true, false);
    }
}

jQuery(async () => {
    const ctx = getStContext();
    const tryMount = () => {
        mountPlugin().catch((err) => console.error(`[${MODULE_NAME}] Init error:`, err));
    };

    if (ctx?.eventSource && ctx?.event_types?.APP_READY) {
        ctx.eventSource.on(ctx.event_types.APP_READY, tryMount);
    }

    setTimeout(tryMount, 300);
});
