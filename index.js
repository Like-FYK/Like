(function () {
    'use strict';

    const MODULE_NAME = 'like-miaomiaowu';
    const EXT_SETTINGS_KEY = 'like_miaomiaowu';
    const ROOT_ID = 'ltm-root';
    const CSS_ROOT_ID = 'ltm-css-root';
    const EXT_PANEL_ID = 'lmmw-ext-settings';

    const STORAGE_KEYS = {
        settings: 'lmmw_settings_v1',
        sort: 'ltm_sort_mode_v1',
        meta: 'ltm_theme_meta_v1',
        groups: 'ltm_groups_v1',
        bindings: 'lmmw_script_bindings_v1',
        favorites: 'lmmw_favorites_v1',
        imgSchemes: 'lmmw_img_schemes_v1',
    };

    const PAGE_SIZE = 40;

    let powerUserMod = null;
    let cachedThemes = [];
    let searchKeyword = '';
    let favOnly = false;
    let isBusy = false;
    let isApplyingTheme = false;
    let isListRendered = false;
    let isMounting = false;
    let searchTimer = null;
    let renderToken = 0;
    let activePopover = null;
    let activePopoverAnchor = null;
    let popoverCleanup = null;

    const SORT_OPTIONS = [
        { id: 'name_asc', label: 'A → Z', short: 'A→Z' },
        { id: 'name_desc', label: 'Z → A', short: 'Z→A' },
        { id: 'new_desc', label: '新 → 旧', short: '新→旧' },
        { id: 'old_asc', label: '旧 → 新', short: '旧→新' },
    ];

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

    const DEFAULT_SETTINGS = {
        themeManagerEnabled: true,
        cssEditorEnabled: true,
        autoSwitchBoundScripts: true,
        hideScrollbars: false,
    };

    function applyHideScrollbars(enabled) {
        const on = Boolean(enabled);
        document.documentElement.classList.toggle('lmmw-hide-scrollbars', on);
        const btn = document.querySelector(`#${ROOT_ID} .ltm-scrollbar-btn`);
        if (btn) {
            btn.classList.toggle('ltm-btn-active', on);
            btn.title = on ? '已隐藏页面滚动条（点击恢复）' : '一键隐藏页面滚动条';
        }
    }

    function getStContext() {
        return window.SillyTavern?.getContext?.() || null;
    }

    function getHeaders() {
        const ctx = getStContext();
        if (typeof ctx?.getRequestHeaders === 'function') return ctx.getRequestHeaders();
        return { 'Content-Type': 'application/json' };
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

    function readJsonLS(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return fallback;
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : fallback;
        } catch {
            return fallback;
        }
    }

    function writeJsonLS(key, val) {
        try {
            localStorage.setItem(key, JSON.stringify(val));
        } catch {}
    }

    function getExtStore() {
        const ctx = getStContext();
        if (!ctx?.extensionSettings) return null;
        if (!ctx.extensionSettings[EXT_SETTINGS_KEY] || typeof ctx.extensionSettings[EXT_SETTINGS_KEY] !== 'object') {
            ctx.extensionSettings[EXT_SETTINGS_KEY] = {};
        }
        return ctx.extensionSettings[EXT_SETTINGS_KEY];
    }

    let pluginSettings = { ...DEFAULT_SETTINGS, ...readJsonLS(STORAGE_KEYS.settings, {}) };
    let sortMode = (() => {
        const saved = localStorage.getItem(STORAGE_KEYS.sort);
        return SORT_OPTIONS.some((o) => o.id === saved) ? saved : 'name_asc';
    })();
    let themeMeta = readJsonLS(STORAGE_KEYS.meta, {});
    let groupState = (() => {
        const saved = readJsonLS(STORAGE_KEYS.groups, null);
        if (saved && Array.isArray(saved.groups) && saved.map && typeof saved.map === 'object') {
            return {
                groups: saved.groups.filter((g) => g && g.id && g.name),
                map: saved.map,
                ungroupedCollapsed: Boolean(saved.ungroupedCollapsed),
            };
        }
        return { groups: [], map: {}, ungroupedCollapsed: false };
    })();
    let scriptBindings = readJsonLS(STORAGE_KEYS.bindings, {});
    let favoriteSet = new Set(Array.isArray(readJsonLS(STORAGE_KEYS.favorites, [])) ? readJsonLS(STORAGE_KEYS.favorites, []) : []);
    let imgSchemes = readJsonLS(STORAGE_KEYS.imgSchemes, {});

    function hydratePersistentState() {
        const store = getExtStore();
        if (!store) return;
        if (store.settings && typeof store.settings === 'object') {
            pluginSettings = { ...DEFAULT_SETTINGS, ...pluginSettings, ...store.settings };
        }
        if (store.scriptBindings && typeof store.scriptBindings === 'object') {
            scriptBindings = { ...scriptBindings, ...store.scriptBindings };
        }
        if (Array.isArray(store.favorites)) {
            for (const f of store.favorites) favoriteSet.add(f);
        }
        if (store.imgSchemes && typeof store.imgSchemes === 'object') {
            imgSchemes = { ...imgSchemes, ...store.imgSchemes };
        }
        if (store.groups && Array.isArray(store.groups.groups) && !groupState.groups.length) {
            groupState = {
                groups: store.groups.groups.filter((g) => g && g.id && g.name),
                map: store.groups.map || {},
                ungroupedCollapsed: Boolean(store.groups.ungroupedCollapsed),
            };
        }
    }

    function savePluginSettings() {
        writeJsonLS(STORAGE_KEYS.settings, pluginSettings);
        const store = getExtStore();
        if (store) {
            store.settings = { ...pluginSettings };
            triggerSaveSettings();
        }
    }

    function saveThemeMeta() {
        writeJsonLS(STORAGE_KEYS.meta, themeMeta);
    }

    function saveGroupState() {
        writeJsonLS(STORAGE_KEYS.groups, groupState);
        const store = getExtStore();
        if (store) {
            store.groups = groupState;
            triggerSaveSettings();
        }
    }

    function saveScriptBindings() {
        writeJsonLS(STORAGE_KEYS.bindings, scriptBindings);
        const store = getExtStore();
        if (store) {
            store.scriptBindings = scriptBindings;
            triggerSaveSettings();
        }
    }

    function saveFavorites() {
        const arr = Array.from(favoriteSet);
        writeJsonLS(STORAGE_KEYS.favorites, arr);
        const store = getExtStore();
        if (store) {
            store.favorites = arr;
            triggerSaveSettings();
        }
    }

    function saveImgSchemes() {
        writeJsonLS(STORAGE_KEYS.imgSchemes, imgSchemes);
        const store = getExtStore();
        if (store) {
            store.imgSchemes = imgSchemes;
            triggerSaveSettings();
        }
    }

    function toggleFavorite(themeName) {
        if (!themeName) return;
        if (favoriteSet.has(themeName)) favoriteSet.delete(themeName);
        else favoriteSet.add(themeName);
        saveFavorites();
        refreshUI();
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function notify(type, message) {
        if (window.toastr && typeof window.toastr[type] === 'function') {
            window.toastr[type](message, '', { timeOut: 1200, extendedTimeOut: 300, preventDuplicates: true });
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

    // ==================== 酒馆助手脚本桥接 ====================
    function getTavernHelperApi() {
        return window.TavernHelper || window.parent?.TavernHelper || null;
    }

    function collectScriptsFromTrees(nodes, out) {
        if (!Array.isArray(nodes)) return;
        for (const item of nodes) {
            if (!item || typeof item !== 'object') continue;
            if (item.type === 'script' || (item.id && typeof item.content === 'string')) {
                out.push({
                    id: String(item.id || item.name || ''),
                    name: String(item.name || item.id || '未命名脚本'),
                    enabled: Boolean(item.enabled),
                    ref: item,
                });
            }
            if (Array.isArray(item.scripts)) collectScriptsFromTrees(item.scripts, out);
            if (Array.isArray(item.children)) collectScriptsFromTrees(item.children, out);
            if (Array.isArray(item.value)) collectScriptsFromTrees(item.value, out);
        }
    }

    function getGlobalScriptTreesRef() {
        const ctx = getStContext();
        const es = ctx?.extensionSettings;
        if (!es) return null;
        const candidates = [
            es.tavern_helper?.script?.scripts,
            es.tavern_helper?.scripts,
            es['JS-Slash-Runner']?.script?.scripts,
            es['JS-Slash-Runner']?.scripts,
        ];
        for (const arr of candidates) {
            if (Array.isArray(arr)) return arr;
        }
        return null;
    }

    function getGlobalTavernScripts() {
        const list = [];
        const th = getTavernHelperApi();

        try {
            if (typeof th?.getScriptTrees === 'function') {
                collectScriptsFromTrees(th.getScriptTrees({ type: 'global' }), list);
            } else if (typeof th?.getGlobalScriptTrees === 'function') {
                collectScriptsFromTrees(th.getGlobalScriptTrees(), list);
            }
        } catch {}

        if (!list.length) {
            const refTrees = getGlobalScriptTreesRef();
            if (refTrees) collectScriptsFromTrees(refTrees, list);
        }

        if (!list.length) {
            const domRoot = document.getElementById('global-script-list');
            if (domRoot) {
                domRoot.querySelectorAll('[data-script-id], .script-item, .script_item, li').forEach((row) => {
                    const cb = row.querySelector('input[type="checkbox"]');
                    const nameEl = row.querySelector('.script-name, .script_name, [class*="name"]') || row;
                    const name = (nameEl.textContent || '').trim().split('\n')[0].trim();
                    const id = row.dataset?.scriptId || row.dataset?.id || name;
                    if (name) {
                        list.push({ id: String(id), name, enabled: Boolean(cb?.checked), ref: null });
                    }
                });
            }
        }

        const dedup = new Map();
        for (const s of list) {
            const key = s.id || s.name;
            if (key && !dedup.has(key)) dedup.set(key, s);
        }
        return Array.from(dedup.values()).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    }

    function updateTreesEnabled(nodes, desiredMap) {
        let changed = false;
        if (!Array.isArray(nodes)) return false;
        for (const item of nodes) {
            if (!item || typeof item !== 'object') continue;
            if (item.type === 'script' || (item.id && typeof item.content === 'string')) {
                const keyById = item.id ? String(item.id) : '';
                const keyByName = item.name ? String(item.name) : '';
                const desired = desiredMap.has(keyById)
                    ? desiredMap.get(keyById)
                    : (desiredMap.has(keyByName) ? desiredMap.get(keyByName) : undefined);
                if (desired !== undefined && Boolean(item.enabled) !== Boolean(desired)) {
                    item.enabled = Boolean(desired);
                    changed = true;
                }
            }
            if (Array.isArray(item.scripts) && updateTreesEnabled(item.scripts, desiredMap)) changed = true;
            if (Array.isArray(item.children) && updateTreesEnabled(item.children, desiredMap)) changed = true;
            if (Array.isArray(item.value) && updateTreesEnabled(item.value, desiredMap)) changed = true;
        }
        return changed;
    }

    function syncScriptsViaDom(desiredMap) {
        const domRoot = document.getElementById('global-script-list');
        if (!domRoot) return false;
        let touched = false;
        const rows = domRoot.querySelectorAll('[data-script-id], .script-item, .script_item, li');
        for (const row of rows) {
            const cb = row.querySelector('input[type="checkbox"]');
            if (!cb) continue;
            const id = row.dataset?.scriptId || row.dataset?.id || '';
            const nameEl = row.querySelector('.script-name, .script_name, [class*="name"]');
            const name = (nameEl?.textContent || '').trim();
            const desired = (id && desiredMap.has(id))
                ? desiredMap.get(id)
                : (name && desiredMap.has(name) ? desiredMap.get(name) : undefined);
            if (desired !== undefined && Boolean(cb.checked) !== Boolean(desired)) {
                cb.click();
                touched = true;
            }
        }
        return touched;
    }

    async function applyBoundScriptsForTheme(themeName) {
        if (!pluginSettings.autoSwitchBoundScripts || !themeName) return;

        const targetBound = Array.isArray(scriptBindings[themeName]) ? scriptBindings[themeName] : [];
        const targetKeys = new Set();
        for (const entry of targetBound) {
            if (entry?.id) targetKeys.add(String(entry.id));
            if (entry?.name) targetKeys.add(String(entry.name));
        }

        const desiredMap = new Map();
        for (const [otherTheme, entries] of Object.entries(scriptBindings)) {
            if (!Array.isArray(entries)) continue;
            for (const entry of entries) {
                const isForTarget = otherTheme === themeName ||
                    (entry?.id && targetKeys.has(String(entry.id))) ||
                    (entry?.name && targetKeys.has(String(entry.name)));
                if (entry?.id) desiredMap.set(String(entry.id), isForTarget);
                if (entry?.name) desiredMap.set(String(entry.name), isForTarget);
            }
        }

        if (!desiredMap.size) return;

        const th = getTavernHelperApi();
        let handledByApi = false;

        try {
            if (typeof th?.updateScriptTreesWith === 'function') {
                await th.updateScriptTreesWith((trees) => {
                    updateTreesEnabled(trees, desiredMap);
                    return trees;
                }, { type: 'global' });
                handledByApi = true;
            } else if (typeof th?.getScriptTrees === 'function' && typeof th?.replaceScriptTrees === 'function') {
                const trees = th.getScriptTrees({ type: 'global' });
                if (updateTreesEnabled(trees, desiredMap)) {
                    await th.replaceScriptTrees(trees, { type: 'global' });
                }
                handledByApi = true;
            }
        } catch (err) {
            console.warn(`[${MODULE_NAME}] TavernHelper API toggle failed, falling back:`, err);
        }

        if (!handledByApi) {
            const domChanged = syncScriptsViaDom(desiredMap);
            const refTrees = getGlobalScriptTreesRef();
            if (refTrees && updateTreesEnabled(refTrees, desiredMap)) {
                triggerSaveSettings();
                const ctx = getStContext();
                if (!domChanged && ctx?.eventSource && ctx?.event_types?.SETTINGS_UPDATED) {
                    try { ctx.eventSource.emit(ctx.event_types.SETTINGS_UPDATED); } catch {}
                }
            }
        }
    }

    function getBoundScriptCount(themeName) {
        const list = scriptBindings[themeName];
        return Array.isArray(list) ? list.length : 0;
    }

    function openScriptBindingModal(themeName) {
        document.querySelector('.ltm-modal-mask')?.remove();
        const scripts = getGlobalTavernScripts();
        const existing = Array.isArray(scriptBindings[themeName]) ? scriptBindings[themeName] : [];
        const selectedIds = new Set(existing.map((x) => String(x.id || x.name)));
        const selectedNames = new Set(existing.map((x) => String(x.name || '')));

        const mask = document.createElement('div');
        mask.className = 'ltm-modal-mask';
        mask.innerHTML =
            `<div class="ltm-modal">` +
                `<div class="ltm-modal-head">` +
                    `<span class="ltm-modal-title">绑定脚本 · ${escapeHtml(themeName)}</span>` +
                    `<button type="button" class="ltm-modal-close" title="关闭"><i class="fa-solid fa-xmark"></i></button>` +
                `</div>` +
                `<div class="ltm-modal-body">` +
                    `<input type="search" class="text_pole ltm-modal-search" placeholder="搜索酒馆助手脚本..." autocomplete="off" />` +
                    `<div class="ltm-script-list"></div>` +
                `</div>` +
                `<div class="ltm-modal-foot">` +
                    `<button type="button" class="menu_button ltm-modal-clear">清空</button>` +
                    `<button type="button" class="menu_button ltm-modal-save">确定</button>` +
                `</div>` +
            `</div>`;

        const listEl = mask.querySelector('.ltm-script-list');
        const searchEl = mask.querySelector('.ltm-modal-search');

        const renderScriptRows = (kw = '') => {
            const q = kw.trim().toLowerCase();
            const filtered = q ? scripts.filter((s) => s.name.toLowerCase().includes(q)) : scripts;
            if (!filtered.length) {
                listEl.innerHTML = `<div class="ltm-empty">${scripts.length ? '无匹配脚本' : '未检测到酒馆助手全局脚本'}</div>`;
                return;
            }
            const frag = document.createDocumentFragment();
            for (const s of filtered) {
                const checked = selectedIds.has(s.id) || selectedNames.has(s.name);
                const label = document.createElement('label');
                label.className = 'ltm-script-row';
                label.innerHTML =
                    `<input type="checkbox" ${checked ? 'checked' : ''} />` +
                    `<span class="ltm-script-name" title="${escapeHtml(s.name)}">${escapeHtml(s.name)}</span>` +
                    `<span class="ltm-script-state">${s.enabled ? '已开' : '未开'}</span>`;
                label.querySelector('input').addEventListener('change', (e) => {
                    if (e.target.checked) {
                        selectedIds.add(s.id);
                        selectedNames.add(s.name);
                    } else {
                        selectedIds.delete(s.id);
                        selectedNames.delete(s.name);
                    }
                });
                frag.appendChild(label);
            }
            listEl.replaceChildren(frag);
        };

        renderScriptRows();

        const close = () => {
            document.removeEventListener('keydown', onKey, true);
            mask.remove();
        };
        const onKey = (e) => {
            if (e.key === 'Escape') close();
        };
        document.addEventListener('keydown', onKey, true);

        mask.addEventListener('click', (e) => {
            if (e.target === mask) close();
        });
        mask.querySelector('.ltm-modal-close').addEventListener('click', close);
        searchEl.addEventListener('input', (e) => renderScriptRows(e.target.value));

        mask.querySelector('.ltm-modal-clear').addEventListener('click', () => {
            selectedIds.clear();
            selectedNames.clear();
            renderScriptRows(searchEl.value);
        });

        mask.querySelector('.ltm-modal-save').addEventListener('click', async () => {
            const bound = scripts
                .filter((s) => selectedIds.has(s.id) || selectedNames.has(s.name))
                .map((s) => ({ id: s.id, name: s.name }));

            if (bound.length) scriptBindings[themeName] = bound;
            else delete scriptBindings[themeName];
            saveScriptBindings();
            close();
            refreshUI();

            if (themeName === getActiveThemeName()) {
                await applyBoundScriptsForTheme(themeName);
            }
            notify('success', bound.length ? `已绑定 ${bound.length} 个脚本` : '已清除绑定');
        });

        (document.documentElement || document.body).appendChild(mask);
    }

    // ==================== 弹出菜单 ====================
    function closePopover() {
        if (activePopover) {
            activePopover.remove();
            activePopover = null;
        }
        activePopoverAnchor = null;
        if (popoverCleanup) {
            popoverCleanup();
            popoverCleanup = null;
        }
    }

    function openPopover(anchorEl, items) {
        if (activePopover && activePopoverAnchor === anchorEl) {
            closePopover();
            return;
        }
        closePopover();
        if (!anchorEl) return;
        activePopoverAnchor = anchorEl;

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
            btn.className = 'ltm-pop-item' +
                (item.active ? ' ltm-pop-active' : '') +
                (item.danger ? ' ltm-pop-danger' : '');
            const iconHtml = item.icon ? `<i class="fa-solid ${item.icon}"></i>` : '';
            const rightHtml = item.active
                ? '<i class="fa-solid fa-check"></i>'
                : (item.rightText ? `<span style="opacity:0.65;font-size:0.85em;">${escapeHtml(item.rightText)}</span>` : '');
            btn.innerHTML = `<span class="ltm-pop-item-left">${iconHtml}<span>${escapeHtml(item.label)}</span></span>${rightHtml}`;
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const keepAnchor = anchorEl;
                closePopover();
                item.onClick?.(keepAnchor);
            });
            pop.appendChild(btn);
        }

        document.body.appendChild(pop);
        activePopover = pop;

        const rect = anchorEl.getBoundingClientRect();
        const pw = pop.offsetWidth || 144;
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

    // ==================== 主题应用核心 ====================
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

    // 复用同一个 style#custom-style 节点并移至 head 末尾，既保持权重最高，又不破坏配套脚本的 MutationObserver
    function ensureSingleCustomStyle(newCss) {
        const existing = Array.from(document.querySelectorAll('style#custom-style'));
        let style = existing[0] || null;
        for (let i = 1; i < existing.length; i++) existing[i].remove();

        if (!style) {
            style = document.createElement('style');
            style.id = 'custom-style';
        }
        style.textContent = newCss;
        document.head.appendChild(style);

        const cssArea = document.getElementById('customCSS');
        if (cssArea && cssArea.value !== newCss) cssArea.value = newCss;
        syncCssEditorFromNative(newCss);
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
            const existingStyle = document.getElementById('custom-style');
            if (existingStyle) existingStyle.textContent = '';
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
            await applyBoundScriptsForTheme(themeObj.name);

            const ctx = getStContext();
            if (ctx?.eventSource && ctx?.event_types?.SETTINGS_UPDATED) {
                try { ctx.eventSource.emit(ctx.event_types.SETTINGS_UPDATED); } catch {}
            }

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
            if (!silent && (added || removed)) {
                notify('success', `已更新 (+${added}/-${removed})`);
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
            if (scriptBindings[oldName]) {
                scriptBindings[newName] = scriptBindings[oldName];
                delete scriptBindings[oldName];
                saveScriptBindings();
            }
            if (favoriteSet.has(oldName)) {
                favoriteSet.delete(oldName);
                favoriteSet.add(newName);
                saveFavorites();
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
            if (scriptBindings[themeName]) {
                delete scriptBindings[themeName];
                saveScriptBindings();
            }
            if (favoriteSet.has(themeName)) {
                favoriteSet.delete(themeName);
                saveFavorites();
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

    // ==================== 分组管理 ====================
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
            icon: 'fa-folder',
            active: g.id === curGid,
            onClick: () => assignThemeToGroup(themeName, g.id),
        }));

        if (curGid) {
            if (items.length) items.push({ divider: true });
            items.push({
                label: '移出分组',
                icon: 'fa-folder-minus',
                onClick: () => assignThemeToGroup(themeName, ''),
            });
        }

        if (items.length) items.push({ divider: true });
        items.push({
            label: '新建分组',
            icon: 'fa-folder-plus',
            onClick: () => createGroup(themeName),
        });

        openPopover(anchorEl, items);
    }

    function openItemActionMenu(themeName, anchorEl) {
        const boundCnt = getBoundScriptCount(themeName);
        const curGid = groupState.map[themeName] || '';
        const curGrp = groupState.groups.find((g) => g.id === curGid);

        const isFav = favoriteSet.has(themeName);
        openPopover(anchorEl, [
            {
                label: isFav ? '取消收藏' : '收藏',
                icon: 'fa-star',
                active: isFav,
                onClick: () => toggleFavorite(themeName),
            },
            {
                label: '绑定脚本',
                icon: 'fa-scroll',
                rightText: boundCnt ? `${boundCnt}` : '',
                onClick: () => openScriptBindingModal(themeName),
            },
            {
                label: '移动分组',
                icon: 'fa-folder',
                rightText: curGrp ? curGrp.name : '',
                onClick: (anchor) => openGroupAssignMenu(themeName, anchor),
            },
            { divider: true },
            {
                label: '重命名',
                icon: 'fa-pen',
                onClick: () => handleRenameTheme(themeName),
            },
            {
                label: '导出',
                icon: 'fa-download',
                onClick: () => handleExportTheme(themeName),
            },
            { divider: true },
            {
                label: '删除',
                icon: 'fa-trash-can',
                danger: true,
                onClick: () => handleDeleteTheme(themeName),
            },
        ]);
    }

    function openSortMenu(anchorEl) {
        openPopover(
            anchorEl,
            SORT_OPTIONS.map((opt) => ({
                label: opt.label,
                active: sortMode === opt.id,
                onClick: () => {
                    if (sortMode === opt.id) return;
                    sortMode = opt.id;
                    localStorage.setItem(STORAGE_KEYS.sort, sortMode);
                    updateSortButtonLabel();
                    refreshUI();
                },
            }))
        );
    }

    // ==================== 美化管理 UI ====================
    function setLoadingState(loading) {
        const rootEl = document.getElementById(ROOT_ID);
        if (!rootEl) return;
        rootEl.classList.toggle('ltm-busy', loading);
        rootEl.querySelector('.ltm-rescan-btn i')?.classList.toggle('fa-spin', loading);
    }

    function restoreNativeArea() {
        document.querySelectorAll('.ltm-native-hidden-target').forEach((el) => {
            el.classList.remove('ltm-native-hidden', 'ltm-native-hidden-target');
            el.removeAttribute('data-ltm-hidden');
        });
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
        const isFav = favoriteSet.has(theme.name);
        const boundCnt = getBoundScriptCount(theme.name);
        const esc = escapeHtml(theme.name);
        return (
            `<div class="ltm-item${isActive ? ' ltm-active' : ''}" data-name="${esc}">` +
                `<button type="button" class="ltm-item-main" title="${esc}">` +
                    `<span class="ltm-dot"></span>` +
                    `<span class="ltm-item-name">${esc}</span>` +
                    (isFav ? '<span class="ltm-fav-tag" title="已收藏"><i class="fa-solid fa-star"></i></span>' : '') +
                    (boundCnt ? `<span class="ltm-script-tag" title="已绑定 ${boundCnt} 个脚本"><i class="fa-solid fa-scroll"></i></span>` : '') +
                    (isActive ? '<span class="ltm-badge">使用中</span>' : '') +
                `</button>` +
                `<button type="button" class="ltm-more-btn" title="操作"><i class="fa-solid fa-ellipsis"></i></button>` +
            `</div>`
        );
    }

    function appendItemsChunked(container, themes, activeName) {
        container._ltmAll = themes;
        container._ltmOffset = 0;
        container.innerHTML = '';
        if (!themes.length) return;

        const first = themes.slice(0, PAGE_SIZE);
        container.innerHTML = first.map((t) => buildItemHtml(t, activeName)).join('');
        container._ltmOffset = first.length;

        if (first.length < themes.length) {
            const moreBtn = document.createElement('button');
            moreBtn.type = 'button';
            moreBtn.className = 'ltm-load-more';
            moreBtn.textContent = `加载更多 (${first.length}/${themes.length})`;
            container.appendChild(moreBtn);
        }
    }

    function loadMoreInContainer(container) {
        if (!container || !Array.isArray(container._ltmAll)) return false;
        const all = container._ltmAll;
        const offset = container._ltmOffset || 0;
        if (offset >= all.length) return false;

        const activeName = getActiveThemeName();
        const next = all.slice(offset, offset + PAGE_SIZE);
        const oldBtn = container.querySelector(':scope > .ltm-load-more');
        if (oldBtn) oldBtn.remove();

        container.insertAdjacentHTML('beforeend', next.map((t) => buildItemHtml(t, activeName)).join(''));
        container._ltmOffset = offset + next.length;

        if (container._ltmOffset < all.length) {
            const moreBtn = document.createElement('button');
            moreBtn.type = 'button';
            moreBtn.className = 'ltm-load-more';
            moreBtn.textContent = `加载更多 (${container._ltmOffset}/${all.length})`;
            container.appendChild(moreBtn);
        }
        return true;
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

        let base = favOnly ? cachedThemes.filter((t) => favoriteSet.has(t.name)) : cachedThemes;
        const sorted = sortThemesList(base);
        const filtered = kw ? sorted.filter((t) => t.name.toLowerCase().includes(kw)) : sorted;

        if (!filtered.length) {
            listEl.innerHTML = `<div class="ltm-empty">${kw ? '无匹配美化' : (favOnly ? '暂无收藏美化' : '暂无美化')}</div>`;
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
            const listEl = rootEl.querySelector('.ltm-list');
            const containers = groupState.groups.length > 0
                ? Array.from(rootEl.querySelectorAll('.ltm-group:not(.ltm-collapsed) > .ltm-group-body'))
                : (listEl ? [listEl] : []);
            for (const c of containers) {
                while (loadMoreInContainer(c)) {
                    if (locate()) return;
                }
            }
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
                            <input type="text" class="text_pole ltm-search-input" placeholder="搜索美化..." autocomplete="off" />
                            <button type="button" class="ltm-search-clear" title="清空" hidden><i class="fa-solid fa-xmark"></i></button>
                        </div>
                        <button type="button" class="menu_button ltm-fav-filter-btn${favOnly ? ' ltm-btn-active' : ''}" title="仅看收藏">
                            <i class="fa-solid fa-star"></i>
                        </button>
                        <button type="button" class="menu_button ltm-sort-btn" title="排序方式">
                            <i class="fa-solid fa-arrow-down-wide-short"></i><span class="ltm-sort-label">${opt.short}</span>
                        </button>
                        <button type="button" class="menu_button ltm-locate-btn" title="定位当前美化">
                            <i class="fa-solid fa-crosshairs"></i>
                        </button>
                    </div>

                    <div class="ltm-toolbar">
                        <button type="button" class="menu_button ltm-action-btn ltm-import-btn" title="导入 JSON" aria-label="导入">
                            <i class="fa-solid fa-file-import"></i>
                        </button>
                        <button type="button" class="menu_button ltm-action-btn ltm-rescan-btn" title="热扫描" aria-label="热扫描">
                            <i class="fa-solid fa-rotate"></i>
                        </button>
                        <button type="button" class="menu_button ltm-action-btn ltm-save-btn" title="覆盖保存当前美化" aria-label="保存">
                            <i class="fa-solid fa-floppy-disk"></i>
                        </button>
                        <button type="button" class="menu_button ltm-action-btn ltm-add-group-btn" title="新建分组" aria-label="新建分组">
                            <i class="fa-solid fa-folder-plus"></i>
                        </button>
                        <button type="button" class="menu_button ltm-action-btn ltm-scrollbar-btn${pluginSettings.hideScrollbars ? ' ltm-btn-active' : ''}" title="${pluginSettings.hideScrollbars ? '已隐藏页面滚动条（点击恢复）' : '一键隐藏页面滚动条'}" aria-label="隐藏滚动条">
                            <i class="fa-solid fa-arrows-up-down"></i>
                        </button>
                    </div>

                    <div class="ltm-list"></div>
                    <input type="file" class="ltm-file-input" accept=".json,application/json" multiple />
                </div>
            </div>
        `);
    }

    function bindManagerEvents($root) {
        $root.children('.inline-drawer-toggle').on('click.lmmw', function (e) {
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
                requestAnimationFrame(() => {
                    if (!isListRendered) renderList();
                });
            }
        });

        $root.on('click.lmmw', '.ltm-import-btn', () => {
            closePopover();
            $root.find('.ltm-file-input').val('').trigger('click');
        });

        $root.on('change.lmmw', '.ltm-file-input', (e) => {
            handleImportFiles(e.target.files);
        });

        $root.on('click.lmmw', '.ltm-rescan-btn', () => {
            closePopover();
            handleRescanLocal(false, true);
        });

        $root.on('click.lmmw', '.ltm-save-btn', () => {
            closePopover();
            handleSaveCurrentChanges();
        });

        $root.on('click.lmmw', '.ltm-add-group-btn', () => {
            closePopover();
            createGroup(null);
        });

        $root.on('click.lmmw', '.ltm-scrollbar-btn', () => {
            closePopover();
            pluginSettings.hideScrollbars = !pluginSettings.hideScrollbars;
            savePluginSettings();
            applyHideScrollbars(pluginSettings.hideScrollbars);
        });

        $root.on('click.lmmw', '.ltm-fav-filter-btn', function () {
            closePopover();
            favOnly = !favOnly;
            this.classList.toggle('ltm-btn-active', favOnly);
            renderList();
        });

        $root.on('click.lmmw', '.ltm-load-more', function () {
            const container = this.parentElement;
            loadMoreInContainer(container);
        });

        const listScrollEl = $root[0].querySelector('.ltm-list');
        if (listScrollEl) {
            listScrollEl.addEventListener('scroll', () => {
                if (listScrollEl.scrollTop + listScrollEl.clientHeight >= listScrollEl.scrollHeight - 80) {
                    if (groupState.groups.length === 0) {
                        loadMoreInContainer(listScrollEl);
                    } else {
                        const openBodies = listScrollEl.querySelectorAll('.ltm-group:not(.ltm-collapsed) > .ltm-group-body');
                        for (const b of openBodies) {
                            if (b.querySelector(':scope > .ltm-load-more')) {
                                loadMoreInContainer(b);
                                break;
                            }
                        }
                    }
                }
            }, { passive: true });
        }

        $root.on('click.lmmw', '.ltm-sort-btn', function (e) {
            e.stopPropagation();
            openSortMenu(this);
        });

        $root.on('click.lmmw', '.ltm-locate-btn', () => {
            closePopover();
            if (searchKeyword) {
                searchKeyword = '';
                $root.find('.ltm-search-input').val('');
                renderList();
            }
            scrollToActiveItem();
        });

        $root.on('click.lmmw', '.ltm-search-clear', () => {
            searchKeyword = '';
            $root.find('.ltm-search-input').val('').trigger('focus');
            renderList();
        });

        $root.on('input.lmmw', '.ltm-search-input', (e) => {
            searchKeyword = e.target.value || '';
            if (searchTimer) clearTimeout(searchTimer);
            searchTimer = setTimeout(renderList, 90);
        });

        $root.on('click.lmmw', '.ltm-group-header', function (e) {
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

        $root.on('click.lmmw', '.ltm-grp-rename-btn', function (e) {
            e.stopPropagation();
            closePopover();
            const gid = this.closest('.ltm-group')?.dataset.groupId;
            if (gid) renameGroup(gid);
        });

        $root.on('click.lmmw', '.ltm-grp-delete-btn', function (e) {
            e.stopPropagation();
            closePopover();
            const gid = this.closest('.ltm-group')?.dataset.groupId;
            if (gid) deleteGroup(gid);
        });

        $root.on('click.lmmw', '.ltm-item-main', function () {
            closePopover();
            const name = this.closest('.ltm-item')?.dataset.name;
            if (name) applyThemeByName(name);
        });

        $root.on('click.lmmw', '.ltm-more-btn', function (e) {
            e.stopPropagation();
            const name = this.closest('.ltm-item')?.dataset.name;
            if (name) openItemActionMenu(name, this);
        });

        $('#themes').off('change.lmmw').on('change.lmmw', () => {
            if (!isApplyingTheme) updateActiveItemUI();
        });
    }

    function unmountThemeManager() {
        closePopover();
        document.querySelector('.ltm-modal-mask')?.remove();
        $('#themes').off('change.lmmw');
        document.getElementById(ROOT_ID)?.remove();
        isListRendered = false;
        restoreNativeArea();
    }

    async function mountThemeManager() {
        if (!pluginSettings.themeManagerEnabled) {
            unmountThemeManager();
            return;
        }
        if (document.getElementById(ROOT_ID)) return;

        await loadPowerUserModule();
        const $anchor = locateAndHideNativeArea();
        if (!$anchor || !$anchor.length) return;

        const $root = buildManagerUI();
        $anchor.before($root);
        bindManagerEvents($root);

        if (Array.isArray(powerUserMod?.themes) && powerUserMod.themes.length > 0) {
            setThemesInMemory(powerUserMod.themes, false);
            updateHeaderSummary();
        } else {
            await handleRescanLocal(true, false);
        }
    }

    // ==================== 自定义 CSS 折叠编辑器 + 图片替换 ====================
    let cssSearchMatches = [];
    let cssSearchIdx = -1;
    let cssSyncTimer = null;
    let cssHighlightTimer = null;
    let cssImgParseTimer = null;

    const NON_IMAGE_URL_RE = /\.(?:woff2?|ttf|otf|eot|css|js|mjs|json|mp3|wav|ogg|flac|m4a|mp4|webm|mov|txt|xml|pdf|zip)(?:[?#]|$)/i;
    const CSS_TOKEN_RE = /(\/\*[\s\S]*?\*\/)|(@[a-zA-Z-]+)|(--[a-zA-Z0-9_-]+)|(!important\b)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(#[0-9a-fA-F]{3,8}\b)|(\b\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|dvh|dvw|ch|deg|s|ms|fr)\b)|([a-zA-Z-]+(?=\s*:))/g;

    function getCurrentCssText() {
        const nativeArea = document.getElementById('customCSS');
        if (nativeArea) return String(nativeArea.value ?? '');
        return String(powerUserMod?.power_user?.custom_css ?? '');
    }

    function updateCssHeaderMeta(cssText) {
        const rootEl = document.getElementById(CSS_ROOT_ID);
        if (!rootEl) return;
        const countEl = rootEl.querySelector('.ltm-header-count');
        if (!countEl) return;
        const lines = cssText ? cssText.split('\n').length : 0;
        countEl.textContent = lines ? `${lines} 行` : '空';
    }

    function highlightCssCode(code, searchKw, activeStart, activeEnd) {
        if (!code) return '\n';
        let out = '';
        let lastIdx = 0;
        CSS_TOKEN_RE.lastIndex = 0;

        let match;
        while ((match = CSS_TOKEN_RE.exec(code)) !== null) {
            if (match.index > lastIdx) {
                out += escapeHtml(code.slice(lastIdx, match.index));
            }
            const token = match[0];
            let cls = '';
            if (match[1]) cls = 'ltm-hl-comment';
            else if (match[2]) cls = 'ltm-hl-at';
            else if (match[3]) cls = 'ltm-hl-var';
            else if (match[4]) cls = 'ltm-hl-imp';
            else if (match[5]) cls = 'ltm-hl-str';
            else if (match[6]) cls = 'ltm-hl-color';
            else if (match[7]) cls = 'ltm-hl-num';
            else if (match[8]) cls = 'ltm-hl-prop';

            out += cls ? `<span class="${cls}">${escapeHtml(token)}</span>` : escapeHtml(token);
            lastIdx = CSS_TOKEN_RE.lastIndex;
        }
        if (lastIdx < code.length) {
            out += escapeHtml(code.slice(lastIdx));
        }

        // 若有搜索高亮当前命中，使用轻量位置标记（仅在无搜索时跳过）
        if (searchKw && activeStart >= 0 && activeEnd > activeStart) {
            const rawBefore = code.slice(0, activeStart);
            const rawHit = code.slice(activeStart, activeEnd);
            const rawAfter = code.slice(activeEnd);
            return (
                highlightCssCode(rawBefore, '', -1, -1) +
                `<mark class="ltm-css-mark-cur">${escapeHtml(rawHit)}</mark>` +
                highlightCssCode(rawAfter, '', -1, -1)
            );
        }

        return out + '\n';
    }

    function renderCssHighlight(rootEl) {
        if (!rootEl || !rootEl.classList.contains('ltm-open')) return;
        const ta = rootEl.querySelector('.ltm-css-textarea');
        const hi = rootEl.querySelector('.ltm-css-highlight');
        if (!ta || !hi) return;

        const kw = (rootEl.querySelector('.ltm-css-search-input')?.value || '').trim();
        const hit = kw && cssSearchIdx >= 0 ? cssSearchMatches[cssSearchIdx] : null;
        hi.innerHTML = highlightCssCode(ta.value, kw, hit ? hit.start : -1, hit ? hit.end : -1);
        hi.scrollTop = ta.scrollTop;
    }

    function scheduleCssHighlight(rootEl, immediate = false) {
        if (cssHighlightTimer) clearTimeout(cssHighlightTimer);
        if (immediate) {
            renderCssHighlight(rootEl);
            return;
        }
        cssHighlightTimer = setTimeout(() => renderCssHighlight(rootEl), 120);
    }

    function syncCssEditorFromNative(forceText) {
        const rootEl = document.getElementById(CSS_ROOT_ID);
        if (!rootEl) return;
        const text = forceText !== undefined ? String(forceText) : getCurrentCssText();
        updateCssHeaderMeta(text);
        if (rootEl.classList.contains('ltm-open')) {
            const ta = rootEl.querySelector('.ltm-css-textarea');
            if (ta && document.activeElement !== ta && ta.value !== text) {
                ta.value = text;
            }
            scheduleCssHighlight(rootEl, true);
            renderCssImagesPanel(rootEl, text);
        }
    }

    function setLiveStyleCss(cssText) {
        const existing = Array.from(document.querySelectorAll('style#custom-style'));
        let style = existing[0] || null;
        for (let i = 1; i < existing.length; i++) existing[i].remove();
        if (!style) {
            style = document.createElement('style');
            style.id = 'custom-style';
        }
        style.textContent = cssText;
        document.head.appendChild(style);
    }

    function applyEditedCss(newCss, syncTa = false) {
        const nativeArea = document.getElementById('customCSS');
        if (nativeArea && nativeArea.value !== newCss) nativeArea.value = newCss;
        if (powerUserMod?.power_user) powerUserMod.power_user.custom_css = newCss;

        setLiveStyleCss(newCss);
        updateCssHeaderMeta(newCss);

        if (syncTa) {
            const rootEl = document.getElementById(CSS_ROOT_ID);
            const ta = rootEl?.querySelector('.ltm-css-textarea');
            if (ta && ta.value !== newCss) {
                const prevTop = ta.scrollTop;
                ta.value = newCss;
                ta.scrollTop = prevTop;
            }
            if (rootEl) {
                scheduleCssHighlight(rootEl, true);
                renderCssImagesPanel(rootEl, newCss);
            }
        }
        triggerSaveSettings();
    }

    // ---- 搜索与定位（仅滚动 CSS 编辑框，不动外层页面） ----
    function jumpTextareaToOffset(ta, start, end) {
        if (!ta) return;
        try {
            ta.focus({ preventScroll: true });
        } catch {
            ta.focus();
        }
        try {
            ta.setSelectionRange(start, end);
        } catch {}

        const hi = ta.parentElement?.querySelector('.ltm-css-highlight');
        const mark = hi?.querySelector('.ltm-css-mark-cur');
        if (mark && hi) {
            const targetTop = Math.max(0, mark.offsetTop - ta.clientHeight * 0.35);
            ta.scrollTop = targetTop;
            hi.scrollTop = targetTop;
            return;
        }

        const ratio = ta.value.length ? start / ta.value.length : 0;
        const targetTop = Math.max(0, ta.scrollHeight * ratio - ta.clientHeight * 0.35);
        ta.scrollTop = targetTop;
        if (hi) hi.scrollTop = targetTop;
    }

    function computeCssSearchMatches(ta, keyword) {
        cssSearchMatches = [];
        cssSearchIdx = -1;
        const q = String(keyword || '').trim().toLowerCase();
        if (!ta || !q) return;

        const text = ta.value.toLowerCase();
        let pos = 0;
        while (true) {
            const idx = text.indexOf(q, pos);
            if (idx === -1) break;
            cssSearchMatches.push({ start: idx, end: idx + q.length });
            pos = idx + q.length;
            if (cssSearchMatches.length >= 500) break;
        }
    }

    function updateCssSearchBarUI(rootEl, hasKeyword) {
        const navWrap = rootEl?.querySelector('.ltm-css-search-nav');
        const infoEl = rootEl?.querySelector('.ltm-css-match-info');
        const clearBtn = rootEl?.querySelector('.ltm-css-search-clear');
        if (clearBtn) clearBtn.hidden = !hasKeyword;
        if (navWrap) navWrap.hidden = !hasKeyword;
        if (infoEl) {
            infoEl.textContent = cssSearchMatches.length ? `${cssSearchIdx + 1}/${cssSearchMatches.length}` : '0/0';
        }
    }

    function jumpCssMatch(rootEl, delta) {
        const ta = rootEl?.querySelector('.ltm-css-textarea');
        if (!ta || !cssSearchMatches.length) return;
        const len = cssSearchMatches.length;
        cssSearchIdx = cssSearchIdx < 0 ? 0 : (cssSearchIdx + delta + len) % len;
        renderCssHighlight(rootEl);
        const hit = cssSearchMatches[cssSearchIdx];
        jumpTextareaToOffset(ta, hit.start, hit.end);
        updateCssSearchBarUI(rootEl, true);
    }

    // ---- CSS 图片自动解析与方案管理 ----
    function parseCssImages(cssText) {
        if (!cssText) return [];
        const lines = cssText.split('\n');
        const byUrl = new Map();
        const urlRe = /url\(\s*(['"]?)([^)'"\s]+)\1\s*\)/gi;
        let lastSelector = '';
        let lastComment = '';

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const trimmed = line.trim();
            if (!trimmed) continue;

            const cmt = trimmed.match(/^\/\*[!*\-\s]*([^*\/\n]{1,28}?)[*\-\s]*\*\/$/);
            if (cmt) {
                lastComment = cmt[1].trim();
                continue;
            }
            if (trimmed.includes('{') && !trimmed.startsWith('@')) {
                const sel = trimmed.split('{')[0].trim();
                if (sel && sel !== ':root') lastSelector = sel.slice(0, 28);
            }
            if (/^@import\b/i.test(trimmed) || /^@font-face\b/i.test(trimmed)) continue;

            urlRe.lastIndex = 0;
            let m;
            while ((m = urlRe.exec(line)) !== null) {
                const url = (m[2] || '').trim();
                if (!url || url === 'none') continue;
                if (NON_IMAGE_URL_RE.test(url)) continue;
                if (url.startsWith('#') || url.startsWith('data:font') || url.startsWith('data:application')) continue;

                const varMatch = line.match(/(--[a-zA-Z0-9_-]+)\s*:/);
                let slotKey = varMatch ? varMatch[1] : (lastSelector || `图片 ${byUrl.size + 1}`);
                let label = varMatch
                    ? (lastComment && lastComment.length <= 16 ? `${lastComment}` : varMatch[1])
                    : (lastSelector || `图片 ${byUrl.size + 1}`);

                if (!byUrl.has(url)) {
                    byUrl.set(url, { url, slotKey, label, count: 1 });
                } else {
                    byUrl.get(url).count++;
                }
            }
            if (!trimmed.startsWith('/*')) lastComment = '';
        }

        return Array.from(byUrl.values());
    }

    function replaceUrlInCss(cssText, oldUrl, newUrl) {
        if (!oldUrl || !newUrl || oldUrl === newUrl) return cssText;
        return cssText.split(oldUrl).join(newUrl);
    }

    function getThemeSchemeBucket(themeName) {
        const key = themeName || '__default__';
        if (!imgSchemes[key] || typeof imgSchemes[key] !== 'object') {
            imgSchemes[key] = { original: {}, presets: [] };
        }
        if (!imgSchemes[key].original || typeof imgSchemes[key].original !== 'object') {
            imgSchemes[key].original = {};
        }
        if (!Array.isArray(imgSchemes[key].presets)) {
            imgSchemes[key].presets = [];
        }
        return imgSchemes[key];
    }

    function snapshotOriginalImagesIfNeeded(themeName, images) {
        const bucket = getThemeSchemeBucket(themeName);
        let dirty = false;
        for (const img of images) {
            if (!bucket.original[img.slotKey]) {
                bucket.original[img.slotKey] = img.url;
                dirty = true;
            }
        }
        if (dirty) saveImgSchemes();
    }

    async function uploadCroppedBlobToServer(blob) {
        try {
            const b64 = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
                reader.onerror = reject;
                reader.readAsDataURL(blob);
            });
            if (!b64) return '';

            const resp = await fetch('/api/images/upload', {
                method: 'POST',
                headers: getHeaders(),
                body: JSON.stringify({
                    image: b64,
                    format: 'webp',
                    ch_name: 'LikeMiaomiaowu',
                    filename: `css-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
                }),
            });
            if (resp.ok) {
                const data = await resp.json();
                if (data?.path) {
                    return '/' + String(data.path).replace(/\\/g, '/').replace(/^\/+/, '');
                }
            }
        } catch (err) {
            console.warn(`[${MODULE_NAME}] Image upload fallback to dataURL:`, err);
        }
        return '';
    }

    function blobToDataUrl(blob) {
        return new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result || ''));
            r.onerror = reject;
            r.readAsDataURL(blob);
        });
    }

    function openImageReplacerModal(imgItem) {
        document.querySelector('.ltm-crop-sheet')?.remove();

        const rootEl = document.getElementById(CSS_ROOT_ID);
        const origCss = getCurrentCssText();
        const themeName = getActiveThemeName();
        const allParsed = parseCssImages(origCss);
        snapshotOriginalImagesIfNeeded(themeName, allParsed);

        const RATIOS = [
            { id: 'free', label: '自由', w: 16, h: 10 },
            { id: '1:1', label: '1:1', w: 1, h: 1 },
            { id: '16:9', label: '16:9', w: 16, h: 9 },
            { id: '4:1', label: '4:1', w: 4, h: 1 },
            { id: '3:4', label: '3:4', w: 3, h: 4 },
        ];

        const sheet = document.createElement('div');
        sheet.className = 'ltm-crop-sheet';
        sheet.innerHTML =
            `<div class="ltm-crop-card">` +
                `<div class="ltm-crop-head">` +
                    `<span class="ltm-crop-title">换图 · ${escapeHtml(imgItem.label)}</span>` +
                    `<button type="button" class="ltm-modal-close ltm-crop-close" title="关闭"><i class="fa-solid fa-xmark"></i></button>` +
                `</div>` +
                `<div class="ltm-crop-src-row">` +
                    `<button type="button" class="menu_button ltm-crop-pick-btn"><i class="fa-solid fa-upload"></i><span>本地</span></button>` +
                    `<input type="text" class="text_pole ltm-crop-url-input" placeholder="或输入图片 URL..." value="${escapeHtml(imgItem.url)}" autocomplete="off" />` +
                    `<button type="button" class="menu_button ltm-crop-load-btn">载入</button>` +
                    `<input type="file" class="ltm-crop-file" accept="image/*" hidden />` +
                `</div>` +
                `<div class="ltm-crop-stage">` +
                    `<div class="ltm-crop-viewport">` +
                        `<img class="ltm-crop-img" draggable="false" alt="" />` +
                    `</div>` +
                    `<div class="ltm-crop-hint">拖动调整显示区域 · 实时同步背景预览</div>` +
                `</div>` +
                `<div class="ltm-crop-controls">` +
                    `<div class="ltm-crop-ratios">` +
                        RATIOS.map((r, idx) => `<button type="button" class="ltm-ratio-btn${idx === 0 ? ' ltm-btn-active' : ''}" data-ratio="${r.id}">${r.label}</button>`).join('') +
                    `</div>` +
                    `<div class="ltm-crop-zoom-row">` +
                        `<i class="fa-solid fa-magnifying-glass-minus"></i>` +
                        `<input type="range" class="ltm-crop-zoom" min="50" max="300" value="100" />` +
                        `<i class="fa-solid fa-magnifying-glass-plus"></i>` +
                    `</div>` +
                `</div>` +
                `<div class="ltm-crop-foot">` +
                    `<button type="button" class="menu_button ltm-crop-cancel">取消</button>` +
                    `<button type="button" class="menu_button ltm-crop-apply">应用</button>` +
                `</div>` +
            `</div>`;

        const viewport = sheet.querySelector('.ltm-crop-viewport');
        const previewImg = sheet.querySelector('.ltm-crop-img');
        const urlInput = sheet.querySelector('.ltm-crop-url-input');
        const fileInput = sheet.querySelector('.ltm-crop-file');
        const zoomInput = sheet.querySelector('.ltm-crop-zoom');
        const applyBtn = sheet.querySelector('.ltm-crop-apply');

        let loadedImage = null;
        let canExportCanvas = false;
        let currentSourceUrl = imgItem.url;
        let isLocalUpload = false;
        let zoom = 1;
        let offsetX = 0;
        let offsetY = 0;
        let ratioObj = RATIOS[0];
        let liveObjectUrl = null;
        let liveTimer = null;
        let dirtyCrop = false;

        const revokeLiveUrl = () => {
            if (liveObjectUrl) {
                URL.revokeObjectURL(liveObjectUrl);
                liveObjectUrl = null;
            }
        };

        const updateViewportAspect = () => {
            const maxW = Math.min(window.innerWidth - 56, 320);
            const maxH = 150;
            let w = maxW;
            let h = Math.round(w * (ratioObj.h / ratioObj.w));
            if (h > maxH) {
                h = maxH;
                w = Math.round(h * (ratioObj.w / ratioObj.h));
            }
            viewport.style.width = `${Math.max(80, w)}px`;
            viewport.style.height = `${Math.max(56, h)}px`;
        };

        const renderPreviewTransform = () => {
            previewImg.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${zoom})`;
        };

        const renderCroppedBlob = (maxDim, quality) => {
            return new Promise((resolve) => {
                if (!loadedImage || !canExportCanvas) return resolve(null);
                const vw = viewport.clientWidth || 240;
                const vh = viewport.clientHeight || 150;
                const scaleFactor = Math.min(maxDim / Math.max(vw, vh), 4);
                const outW = Math.max(32, Math.round(vw * scaleFactor));
                const outH = Math.max(32, Math.round(vh * scaleFactor));

                const canvas = document.createElement('canvas');
                canvas.width = outW;
                canvas.height = outH;
                const ctx2d = canvas.getContext('2d');
                if (!ctx2d) return resolve(null);

                const iw = loadedImage.naturalWidth || 1;
                const ih = loadedImage.naturalHeight || 1;
                const baseScale = Math.max(vw / iw, vh / ih);
                const drawW = iw * baseScale * zoom * scaleFactor;
                const drawH = ih * baseScale * zoom * scaleFactor;
                const dx = (outW - drawW) / 2 + offsetX * scaleFactor;
                const dy = (outH - drawH) / 2 + offsetY * scaleFactor;

                try {
                    ctx2d.drawImage(loadedImage, dx, dy, drawW, drawH);
                    canvas.toBlob((blob) => resolve(blob), 'image/webp', quality);
                } catch {
                    canExportCanvas = false;
                    resolve(null);
                }
            });
        };

        const pushLivePreview = () => {
            if (liveTimer) clearTimeout(liveTimer);
            liveTimer = setTimeout(async () => {
                if (!sheet.isConnected) return;
                if (canExportCanvas && (dirtyCrop || isLocalUpload)) {
                    const blob = await renderCroppedBlob(960, 0.72);
                    if (blob && sheet.isConnected) {
                        const nextUrl = URL.createObjectURL(blob);
                        revokeLiveUrl();
                        liveObjectUrl = nextUrl;
                        setLiveStyleCss(replaceUrlInCss(origCss, imgItem.url, nextUrl));
                        return;
                    }
                }
                if (currentSourceUrl && currentSourceUrl !== imgItem.url) {
                    setLiveStyleCss(replaceUrlInCss(origCss, imgItem.url, currentSourceUrl));
                }
            }, 110);
        };

        const loadSource = (src, fromFile = false) => {
            if (!src) return;
            isLocalUpload = fromFile;
            currentSourceUrl = src;
            zoom = 1;
            offsetX = 0;
            offsetY = 0;
            dirtyCrop = fromFile;
            zoomInput.value = '100';
            renderPreviewTransform();

            const tryLoad = (useCors) => {
                const img = new Image();
                if (useCors) img.crossOrigin = 'anonymous';
                img.onload = () => {
                    loadedImage = img;
                    canExportCanvas = useCors || fromFile || src.startsWith('/') || src.startsWith('data:') || src.startsWith('blob:');
                    previewImg.src = src;
                    pushLivePreview();
                };
                img.onerror = () => {
                    if (useCors) {
                        tryLoad(false);
                    } else {
                        notify('warning', '图片加载失败');
                    }
                };
                img.src = src;
            };

            const isRemote = /^https?:\/\//i.test(src);
            tryLoad(isRemote);
        };

        // 拖动移动显示区域
        let dragging = false;
        let startX = 0;
        let startY = 0;
        let startOffX = 0;
        let startOffY = 0;

        viewport.addEventListener('pointerdown', (e) => {
            dragging = true;
            startX = e.clientX;
            startY = e.clientY;
            startOffX = offsetX;
            startOffY = offsetY;
            viewport.setPointerCapture?.(e.pointerId);
        });
        viewport.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            offsetX = startOffX + (e.clientX - startX);
            offsetY = startOffY + (e.clientY - startY);
            dirtyCrop = true;
            renderPreviewTransform();
            pushLivePreview();
        });
        const stopDrag = () => { dragging = false; };
        viewport.addEventListener('pointerup', stopDrag);
        viewport.addEventListener('pointercancel', stopDrag);

        zoomInput.addEventListener('input', () => {
            zoom = Number(zoomInput.value) / 100;
            dirtyCrop = true;
            renderPreviewTransform();
            pushLivePreview();
        });

        sheet.querySelectorAll('.ltm-ratio-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                const found = RATIOS.find((r) => r.id === btn.dataset.ratio);
                if (!found) return;
                ratioObj = found;
                sheet.querySelectorAll('.ltm-ratio-btn').forEach((b) => b.classList.toggle('ltm-btn-active', b === btn));
                updateViewportAspect();
                dirtyCrop = true;
                pushLivePreview();
            });
        });

        sheet.querySelector('.ltm-crop-pick-btn').addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', () => {
            const file = fileInput.files?.[0];
            fileInput.value = '';
            if (!file) return;
            const localUrl = URL.createObjectURL(file);
            urlInput.value = file.name;
            loadSource(localUrl, true);
        });

        sheet.querySelector('.ltm-crop-load-btn').addEventListener('click', () => {
            const val = urlInput.value.trim();
            if (!val) return;
            loadSource(val, false);
        });
        urlInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                const val = urlInput.value.trim();
                if (val) loadSource(val, false);
            }
        });

        const cleanupAndClose = (restoreOrig) => {
            if (liveTimer) clearTimeout(liveTimer);
            document.removeEventListener('keydown', onKey, true);
            revokeLiveUrl();
            if (restoreOrig) setLiveStyleCss(origCss);
            sheet.remove();
        };

        const onKey = (e) => {
            if (e.key === 'Escape') cleanupAndClose(true);
        };
        document.addEventListener('keydown', onKey, true);

        sheet.querySelector('.ltm-crop-close').addEventListener('click', () => cleanupAndClose(true));
        sheet.querySelector('.ltm-crop-cancel').addEventListener('click', () => cleanupAndClose(true));

        applyBtn.addEventListener('click', async () => {
            applyBtn.disabled = true;
            try {
                let finalUrl = currentSourceUrl;

                if (canExportCanvas && (dirtyCrop || isLocalUpload)) {
                    const blob = await renderCroppedBlob(1440, 0.84);
                    if (blob) {
                        const uploadedPath = await uploadCroppedBlobToServer(blob);
                        if (uploadedPath) {
                            finalUrl = uploadedPath;
                        } else {
                            const compactBlob = await renderCroppedBlob(960, 0.72);
                            finalUrl = await blobToDataUrl(compactBlob || blob);
                        }
                    }
                } else if (!isLocalUpload) {
                    const typed = urlInput.value.trim();
                    if (typed) finalUrl = typed;
                }

                if (!finalUrl || finalUrl.startsWith('blob:')) {
                    notify('warning', '请先选择有效图片');
                    applyBtn.disabled = false;
                    return;
                }

                const nextCss = replaceUrlInCss(origCss, imgItem.url, finalUrl);
                cleanupAndClose(false);
                applyEditedCss(nextCss, true);
                if (rootEl) renderCssImagesPanel(rootEl, nextCss);
                notify('success', '已替换图片');
            } catch (err) {
                console.error(`[${MODULE_NAME}] Replace image failed:`, err);
                notify('error', '换图失败');
                applyBtn.disabled = false;
            }
        });

        (document.documentElement || document.body).appendChild(sheet);
        updateViewportAspect();
        loadSource(imgItem.url, false);
    }

    function applyImageScheme(rootEl, schemeMap) {
        if (!schemeMap || typeof schemeMap !== 'object') return;
        let cssText = getCurrentCssText();
        const curImages = parseCssImages(cssText);
        let changed = false;

        for (const img of curImages) {
            const targetUrl = schemeMap[img.slotKey];
            if (targetUrl && targetUrl !== img.url) {
                cssText = replaceUrlInCss(cssText, img.url, targetUrl);
                changed = true;
            }
        }
        if (changed) {
            applyEditedCss(cssText, true);
            if (rootEl) renderCssImagesPanel(rootEl, cssText);
        }
    }

    function openImageSchemesMenu(anchorEl, rootEl) {
        const themeName = getActiveThemeName();
        const bucket = getThemeSchemeBucket(themeName);
        const curImages = parseCssImages(getCurrentCssText());
        snapshotOriginalImagesIfNeeded(themeName, curImages);

        const items = [];
        if (Object.keys(bucket.original).length) {
            items.push({
                label: '还原原版图片',
                icon: 'fa-rotate-left',
                onClick: () => {
                    applyImageScheme(rootEl, bucket.original);
                    notify('success', '已还原原版');
                },
            });
        }

        if (bucket.presets.length) {
            if (items.length) items.push({ divider: true });
            for (const preset of bucket.presets) {
                items.push({
                    label: preset.name,
                    icon: 'fa-images',
                    onClick: () => {
                        applyImageScheme(rootEl, preset.map);
                        notify('success', `已切换「${preset.name}」`);
                    },
                });
            }
        }

        if (items.length) items.push({ divider: true });
        items.push({
            label: '存为新方案',
            icon: 'fa-plus',
            onClick: async () => {
                const raw = await ltmPrompt('方案名称：', `方案 ${bucket.presets.length + 1}`);
                if (raw === null) return;
                const name = raw.trim();
                if (!name) return;
                const map = {};
                for (const img of parseCssImages(getCurrentCssText())) {
                    map[img.slotKey] = img.url;
                }
                const existingIdx = bucket.presets.findIndex((p) => p.name === name);
                if (existingIdx >= 0) bucket.presets[existingIdx].map = map;
                else bucket.presets.push({ id: `s_${Date.now().toString(36)}`, name, map });
                saveImgSchemes();
                notify('success', `已存「${name}」`);
            },
        });

        if (bucket.presets.length) {
            items.push({
                label: '管理/删除方案',
                icon: 'fa-trash-can',
                danger: true,
                onClick: (anchor) => {
                    openPopover(
                        anchor,
                        bucket.presets.map((p) => ({
                            label: `删除「${p.name}」`,
                            icon: 'fa-trash-can',
                            danger: true,
                            onClick: () => {
                                bucket.presets = bucket.presets.filter((x) => x.id !== p.id);
                                saveImgSchemes();
                                notify('success', '已删除方案');
                            },
                        }))
                    );
                },
            });
        }

        openPopover(anchorEl, items);
    }

    function renderCssImagesPanel(rootEl, cssText) {
        if (!rootEl) return;
        const gridEl = rootEl.querySelector('.ltm-css-img-grid');
        const countEl = rootEl.querySelector('.ltm-css-img-count');
        if (!gridEl) return;

        const images = parseCssImages(cssText ?? getCurrentCssText());
        if (countEl) countEl.textContent = images.length ? `(${images.length})` : '';

        if (!images.length) {
            gridEl.innerHTML = '<div class="ltm-empty">当前 CSS 未检测到图片</div>';
            return;
        }

        const frag = document.createDocumentFragment();
        for (const item of images) {
            const card = document.createElement('div');
            card.className = 'ltm-css-img-card';
            card.innerHTML =
                `<div class="ltm-css-img-thumb"><img src="${escapeHtml(item.url)}" loading="lazy" alt="" /></div>` +
                `<div class="ltm-css-img-info">` +
                    `<span class="ltm-css-img-label" title="${escapeHtml(item.slotKey)}">${escapeHtml(item.label)}</span>` +
                    `<button type="button" class="menu_button ltm-css-img-swap">换图</button>` +
                `</div>`;
            card.querySelector('.ltm-css-img-swap').addEventListener('click', () => openImageReplacerModal(item));
            frag.appendChild(card);
        }
        gridEl.replaceChildren(frag);
    }

    function locateAndHideNativeCssArea() {
        const cssArea = document.getElementById('customCSS');
        if (!cssArea) return null;

        const $area = $(cssArea);
        const $block = $area.closest('#CustomCSS-block, .custom_css_block');
        if ($block.length) {
            $block.addClass('ltm-css-native-target ltm-native-hidden').attr('data-ltm-hidden', '1');
            return $block;
        }

        const $parent = $area.parent();
        if ($parent.length && !$parent.is('#user-settings-block, #user-settings-block-content')) {
            $parent.addClass('ltm-css-native-target ltm-native-hidden').attr('data-ltm-hidden', '1');
            return $parent;
        }

        $area.addClass('ltm-css-native-target ltm-native-hidden').attr('data-ltm-hidden', '1');
        return $area;
    }

    function restoreNativeCssArea() {
        document.querySelectorAll('.ltm-css-native-target').forEach((el) => {
            el.classList.remove('ltm-native-hidden', 'ltm-css-native-target');
            el.removeAttribute('data-ltm-hidden');
        });
    }

    function buildCssEditorUI() {
        return $(`
            <div id="${CSS_ROOT_ID}" class="inline-drawer ltm-drawer">
                <div class="inline-drawer-toggle inline-drawer-header ltm-drawer-header">
                    <div class="ltm-header-left">
                        <span class="ltm-header-title">自定义 CSS</span>
                        <span class="ltm-header-count"></span>
                    </div>
                    <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
                </div>
                <div class="inline-drawer-content ltm-css-content">
                    <div class="ltm-css-top-bar">
                        <div class="ltm-search-box">
                            <input type="text" class="text_pole ltm-css-search-input" placeholder="搜索 CSS..." autocomplete="off" />
                            <button type="button" class="ltm-css-search-clear" title="清空" hidden><i class="fa-solid fa-xmark"></i></button>
                        </div>
                        <div class="ltm-css-search-nav" hidden>
                            <span class="ltm-css-match-info">0/0</span>
                            <button type="button" class="menu_button ltm-css-icon-btn ltm-css-prev-btn" title="上一个"><i class="fa-solid fa-chevron-up"></i></button>
                            <button type="button" class="menu_button ltm-css-icon-btn ltm-css-next-btn" title="下一个"><i class="fa-solid fa-chevron-down"></i></button>
                        </div>
                        <button type="button" class="menu_button ltm-css-icon-btn ltm-css-top-btn" title="CSS 回顶"><i class="fa-solid fa-angles-up"></i></button>
                        <button type="button" class="menu_button ltm-css-icon-btn ltm-css-bottom-btn" title="CSS 回底"><i class="fa-solid fa-angles-down"></i></button>
                        <button type="button" class="menu_button ltm-css-icon-btn ltm-css-save-btn" title="保存到当前美化"><i class="fa-solid fa-floppy-disk"></i></button>
                    </div>

                    <div class="ltm-css-editor-wrap">
                        <pre class="ltm-css-highlight" aria-hidden="true"></pre>
                        <textarea class="ltm-css-textarea" spellcheck="false" autocomplete="off" placeholder="在此编辑自定义 CSS..."></textarea>
                    </div>

                    <div class="ltm-css-img-section">
                        <div class="ltm-css-img-head">
                            <span class="ltm-css-img-title"><i class="fa-solid fa-image"></i> 图片替换 <span class="ltm-css-img-count"></span></span>
                            <button type="button" class="menu_button ltm-css-scheme-btn" title="图片方案预设"><i class="fa-solid fa-layer-group"></i><span>方案</span></button>
                        </div>
                        <div class="ltm-css-img-grid"></div>
                    </div>
                </div>
            </div>
        `);
    }

    function bindCssEditorEvents($root) {
        const rootEl = $root[0];
        const ta = rootEl.querySelector('.ltm-css-textarea');
        const hi = rootEl.querySelector('.ltm-css-highlight');

        if (ta && hi) {
            ta.addEventListener('scroll', () => {
                hi.scrollTop = ta.scrollTop;
            }, { passive: true });
        }

        $root.children('.inline-drawer-toggle').on('click.lmmw', function (e) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            closePopover();

            const contentEl = rootEl.querySelector('.ltm-css-content');
            const willOpen = !rootEl.classList.contains('ltm-open');
            rootEl.classList.toggle('ltm-open', willOpen);
            if (contentEl) contentEl.style.display = willOpen ? 'block' : 'none';

            const $icon = $(this).find('.inline-drawer-icon');
            $icon.toggleClass('down', !willOpen).toggleClass('up', willOpen);
            $icon.toggleClass('fa-circle-chevron-down', !willOpen).toggleClass('fa-circle-chevron-up', willOpen);

            if (willOpen) {
                requestAnimationFrame(() => {
                    const cur = getCurrentCssText();
                    if (ta && ta.value !== cur) ta.value = cur;
                    updateCssHeaderMeta(cur);
                    renderCssHighlight(rootEl);
                    renderCssImagesPanel(rootEl, cur);
                });
            }
        });

        $root.on('input.lmmw', '.ltm-css-textarea', function () {
            const val = this.value;
            scheduleCssHighlight(rootEl, false);
            if (cssSyncTimer) clearTimeout(cssSyncTimer);
            cssSyncTimer = setTimeout(() => applyEditedCss(val, false), 180);
            if (cssImgParseTimer) clearTimeout(cssImgParseTimer);
            cssImgParseTimer = setTimeout(() => renderCssImagesPanel(rootEl, val), 500);
        });

        $root.on('input.lmmw', '.ltm-css-search-input', function () {
            const kw = this.value || '';
            computeCssSearchMatches(ta, kw);
            if (cssSearchMatches.length) {
                cssSearchIdx = 0;
                renderCssHighlight(rootEl);
                jumpTextareaToOffset(ta, cssSearchMatches[0].start, cssSearchMatches[0].end);
            } else {
                renderCssHighlight(rootEl);
            }
            updateCssSearchBarUI(rootEl, Boolean(kw.trim()));
        });

        $root.on('keydown.lmmw', '.ltm-css-search-input', function (e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                jumpCssMatch(rootEl, e.shiftKey ? -1 : 1);
            }
        });

        $root.on('click.lmmw', '.ltm-css-search-clear', () => {
            const inp = rootEl.querySelector('.ltm-css-search-input');
            if (inp) {
                inp.value = '';
                inp.focus();
            }
            cssSearchMatches = [];
            cssSearchIdx = -1;
            updateCssSearchBarUI(rootEl, false);
            renderCssHighlight(rootEl);
        });

        $root.on('click.lmmw', '.ltm-css-prev-btn', () => jumpCssMatch(rootEl, -1));
        $root.on('click.lmmw', '.ltm-css-next-btn', () => jumpCssMatch(rootEl, 1));

        $root.on('click.lmmw', '.ltm-css-top-btn', () => {
            if (!ta) return;
            ta.scrollTop = 0;
            if (hi) hi.scrollTop = 0;
            try {
                ta.focus({ preventScroll: true });
                ta.setSelectionRange(0, 0);
            } catch {}
        });

        $root.on('click.lmmw', '.ltm-css-bottom-btn', () => {
            if (!ta) return;
            ta.scrollTop = ta.scrollHeight;
            if (hi) hi.scrollTop = ta.scrollTop;
            try {
                ta.focus({ preventScroll: true });
                const end = ta.value.length;
                ta.setSelectionRange(end, end);
            } catch {}
        });

        $root.on('click.lmmw', '.ltm-css-save-btn', () => {
            if (ta) applyEditedCss(ta.value, false);
            handleSaveCurrentChanges();
        });

        $root.on('click.lmmw', '.ltm-css-scheme-btn', function (e) {
            e.stopPropagation();
            openImageSchemesMenu(this, rootEl);
        });
    }

    function unmountCssEditor() {
        closePopover();
        document.querySelector('.ltm-crop-sheet')?.remove();
        if (cssSyncTimer) clearTimeout(cssSyncTimer);
        if (cssHighlightTimer) clearTimeout(cssHighlightTimer);
        if (cssImgParseTimer) clearTimeout(cssImgParseTimer);
        cssSyncTimer = cssHighlightTimer = cssImgParseTimer = null;
        document.getElementById(CSS_ROOT_ID)?.remove();
        restoreNativeCssArea();
    }

    function mountCssEditor() {
        if (!pluginSettings.cssEditorEnabled) {
            unmountCssEditor();
            return;
        }
        if (document.getElementById(CSS_ROOT_ID)) return;

        const $anchor = locateAndHideNativeCssArea();
        if (!$anchor || !$anchor.length) return;

        const $root = buildCssEditorUI();
        $anchor.before($root);
        bindCssEditorEvents($root);
        updateCssHeaderMeta(getCurrentCssText());
    }

    // ==================== 扩展列表页：Likeの妙妙屋 设置面板 ====================
    function mountExtensionSettingsPanel() {
        if (document.getElementById(EXT_PANEL_ID)) return;
        const container = document.getElementById('extensions_settings') || document.getElementById('extensions_settings2');
        if (!container) return;

        const $panel = $(`
            <div id="${EXT_PANEL_ID}" class="inline-drawer">
                <div class="inline-drawer-toggle inline-drawer-header">
                    <b>Likeの妙妙屋</b>
                    <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
                </div>
                <div class="inline-drawer-content lmmw-ext-content">
                    <label class="lmmw-setting-row">
                        <span>美化管理</span>
                        <input type="checkbox" id="lmmw-toggle-theme-mgr" ${pluginSettings.themeManagerEnabled ? 'checked' : ''} />
                    </label>
                    <label class="lmmw-setting-row">
                        <span>CSS 编辑器</span>
                        <input type="checkbox" id="lmmw-toggle-css-ed" ${pluginSettings.cssEditorEnabled ? 'checked' : ''} />
                    </label>
                </div>
            </div>
        `);

        $panel.children('.inline-drawer-toggle').on('click.lmmw', function (e) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();

            const panelEl = $panel[0];
            const contentEl = panelEl.querySelector('.lmmw-ext-content');
            const willOpen = !panelEl.classList.contains('lmmw-ext-open');
            panelEl.classList.toggle('lmmw-ext-open', willOpen);
            if (contentEl) contentEl.style.display = willOpen ? 'block' : 'none';

            const $icon = $(this).find('.inline-drawer-icon');
            $icon.toggleClass('down', !willOpen).toggleClass('up', willOpen);
            $icon.toggleClass('fa-circle-chevron-down', !willOpen).toggleClass('fa-circle-chevron-up', willOpen);
        });

        $panel.on('change.lmmw', '#lmmw-toggle-theme-mgr', async (e) => {
            pluginSettings.themeManagerEnabled = Boolean(e.target.checked);
            savePluginSettings();
            if (pluginSettings.themeManagerEnabled) {
                await mountThemeManager();
            } else {
                unmountThemeManager();
            }
        });

        $panel.on('change.lmmw', '#lmmw-toggle-css-ed', (e) => {
            pluginSettings.cssEditorEnabled = Boolean(e.target.checked);
            savePluginSettings();
            if (pluginSettings.cssEditorEnabled) {
                mountCssEditor();
            } else {
                unmountCssEditor();
            }
        });

        $(container).append($panel);
    }

    async function mountAll() {
        if (isMounting) return;
        isMounting = true;
        try {
            hydratePersistentState();
            applyHideScrollbars(pluginSettings.hideScrollbars);
            mountExtensionSettingsPanel();
            await mountThemeManager();
            mountCssEditor();
        } finally {
            isMounting = false;
        }
    }

    jQuery(() => {
        const ctx = getStContext();
        const tryMount = () => {
            mountAll().catch((err) => console.error(`[${MODULE_NAME}] Init error:`, err));
        };

        if (ctx?.eventSource && ctx?.event_types?.APP_READY) {
            ctx.eventSource.on(ctx.event_types.APP_READY, tryMount);
        }

        setTimeout(tryMount, 300);
    });
})();
