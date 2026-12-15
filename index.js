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
        imgSwapEnabled: true,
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

    // ==================== 自定义 CSS 折叠编辑器（极速无卡顿版） ====================
    let cssSearchMatches = [];
    let cssSearchIdx = -1;
    let cssSyncTimer = null;
    let cssSearchTimer = null;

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
            const kw = rootEl.querySelector('.ltm-css-search-input')?.value || '';
            if (kw.trim()) refreshCssSearchList(rootEl, kw, false);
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

    function applyEditedCss(newCss) {
        const nativeArea = document.getElementById('customCSS');
        if (nativeArea && nativeArea.value !== newCss) nativeArea.value = newCss;
        if (powerUserMod?.power_user) powerUserMod.power_user.custom_css = newCss;

        setLiveStyleCss(newCss);
        updateCssHeaderMeta(newCss);
        triggerSaveSettings();
        lmmwImgSwapScheduleSync?.();
    }

    function jumpTextareaToMatch(ta, match) {
        if (!ta || !match) return;
        try {
            ta.focus({ preventScroll: true });
        } catch {
            ta.focus();
        }
        try {
            ta.setSelectionRange(match.start, match.end);
        } catch {}

        // 按字符比例与行号估算滚动位置，仅滚动 CSS 文本框内部
        const totalLen = Math.max(1, ta.value.length);
        const ratio = match.start / totalLen;
        const targetTop = Math.max(0, ta.scrollHeight * ratio - ta.clientHeight * 0.32);
        ta.scrollTop = targetTop;
    }

    function buildCssLineMatches(text, keyword) {
        const q = String(keyword || '').trim().toLowerCase();
        if (!text || !q) return [];

        const results = [];
        const lines = text.split('\n');
        let offset = 0;
        let lastSection = '';

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const trimmed = line.trim();
            if (trimmed.startsWith('/*') && trimmed.endsWith('*/') && trimmed.length <= 44) {
                const c = trimmed.replace(/^\/\*+|\*+\/$/g, '').trim();
                if (c) lastSection = c;
            }

            const lower = line.toLowerCase();
            let pos = 0;
            while (true) {
                const idx = lower.indexOf(q, pos);
                if (idx === -1) break;
                results.push({
                    line: i + 1,
                    start: offset + idx,
                    end: offset + idx + q.length,
                    text: trimmed || line,
                    section: lastSection,
                    col: idx,
                    len: q.length,
                });
                pos = idx + q.length;
                if (results.length >= 150) return results;
            }
            offset += line.length + 1;
        }
        return results;
    }

    function highlightSnippet(rawLine, kw) {
        const text = String(rawLine || '');
        const q = String(kw || '').trim();
        if (!q) return escapeHtml(text);
        const idx = text.toLowerCase().indexOf(q.toLowerCase());
        if (idx < 0) return escapeHtml(text);
        return (
            escapeHtml(text.slice(0, idx)) +
            `<mark class="ltm-css-hit-mark">${escapeHtml(text.slice(idx, idx + q.length))}</mark>` +
            escapeHtml(text.slice(idx + q.length))
        );
    }

    function refreshCssSearchList(rootEl, keyword, autoJumpFirst = false) {
        if (!rootEl) return;
        const ta = rootEl.querySelector('.ltm-css-textarea');
        const panel = rootEl.querySelector('.ltm-css-search-panel');
        const listEl = rootEl.querySelector('.ltm-css-search-list');
        const countEl = rootEl.querySelector('.ltm-css-search-count');
        const clearBtn = rootEl.querySelector('.ltm-css-search-clear');

        const q = String(keyword || '').trim();
        if (clearBtn) clearBtn.hidden = !q;

        if (!q || !ta) {
            cssSearchMatches = [];
            cssSearchIdx = -1;
            if (panel) panel.hidden = true;
            if (listEl) listEl.innerHTML = '';
            return;
        }

        cssSearchMatches = buildCssLineMatches(ta.value, q);
        cssSearchIdx = cssSearchMatches.length ? 0 : -1;
        if (panel) panel.hidden = false;

        if (!cssSearchMatches.length) {
            if (countEl) countEl.textContent = '0 处匹配';
            listEl.innerHTML = '<div class="ltm-css-search-empty">未找到匹配内容</div>';
            return;
        }

        if (countEl) {
            countEl.textContent = cssSearchMatches.length >= 150 ? '前 150 处匹配' : `共 ${cssSearchMatches.length} 处匹配`;
        }

        const frag = document.createDocumentFragment();
        cssSearchMatches.forEach((m, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = idx === cssSearchIdx ? 'ltm-css-search-item ltm-active' : 'ltm-css-search-item';
            btn.dataset.idx = String(idx);
            const secHtml = m.section ? `<span class="ltm-css-hit-sec">${escapeHtml(m.section)}</span>` : '';
            btn.innerHTML =
                `<span class="ltm-css-hit-line">L${m.line}</span>` +
                secHtml +
                `<span class="ltm-css-hit-code">${highlightSnippet(m.text, q)}</span>`;
            frag.appendChild(btn);
        });
        listEl.replaceChildren(frag);

        if (autoJumpFirst && cssSearchMatches[0]) {
            jumpTextareaToMatch(ta, cssSearchMatches[0]);
        }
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
                            <input type="text" class="text_pole ltm-css-search-input" placeholder="搜索 CSS 关键词..." autocomplete="off" />
                            <button type="button" class="ltm-css-search-clear" title="清空" hidden><i class="fa-solid fa-xmark"></i></button>
                        </div>
                        <button type="button" class="menu_button ltm-css-icon-btn ltm-css-top-btn" title="CSS 回顶"><i class="fa-solid fa-angles-up"></i></button>
                        <button type="button" class="menu_button ltm-css-icon-btn ltm-css-bottom-btn" title="CSS 回底"><i class="fa-solid fa-angles-down"></i></button>
                        <button type="button" class="menu_button ltm-css-icon-btn ltm-css-save-btn" title="保存到当前美化"><i class="fa-solid fa-floppy-disk"></i></button>
                    </div>

                    <div class="ltm-css-search-panel" hidden>
                        <div class="ltm-css-search-head">
                            <span class="ltm-css-search-count">0 处匹配</span>
                            <div class="ltm-css-search-step">
                                <button type="button" class="ltm-css-step-btn ltm-css-prev-btn" title="上一处"><i class="fa-solid fa-chevron-up"></i></button>
                                <button type="button" class="ltm-css-step-btn ltm-css-next-btn" title="下一处"><i class="fa-solid fa-chevron-down"></i></button>
                            </div>
                        </div>
                        <div class="ltm-css-search-list"></div>
                    </div>

                    <textarea class="text_pole ltm-css-textarea" spellcheck="false" autocomplete="off" placeholder="在此编辑自定义 CSS..."></textarea>
                </div>
            </div>
        `);
    }

    function bindCssEditorEvents($root) {
        const rootEl = $root[0];
        const ta = rootEl.querySelector('.ltm-css-textarea');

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

            if (willOpen && ta) {
                const cur = getCurrentCssText();
                if (ta.value !== cur) {
                    ta.value = cur;
                    updateCssHeaderMeta(cur);
                }
            }
        });

        $root.on('input.lmmw', '.ltm-css-textarea', function () {
            const val = this.value;
            if (cssSyncTimer) clearTimeout(cssSyncTimer);
            cssSyncTimer = setTimeout(() => applyEditedCss(val), 200);
        });

        $root.on('input.lmmw', '.ltm-css-search-input', function () {
            const kw = this.value || '';
            if (cssSearchTimer) clearTimeout(cssSearchTimer);
            cssSearchTimer = setTimeout(() => refreshCssSearchList(rootEl, kw, false), 110);
        });

        $root.on('keydown.lmmw', '.ltm-css-search-input', function (e) {
            if (e.key === 'Enter' && cssSearchMatches.length) {
                e.preventDefault();
                const step = e.shiftKey ? -1 : 1;
                cssSearchIdx = cssSearchIdx < 0 ? 0 : (cssSearchIdx + step + cssSearchMatches.length) % cssSearchMatches.length;
                rootEl.querySelectorAll('.ltm-css-search-item').forEach((el, i) => el.classList.toggle('ltm-active', i === cssSearchIdx));
                jumpTextareaToMatch(ta, cssSearchMatches[cssSearchIdx]);
            }
        });

        $root.on('click.lmmw', '.ltm-css-search-item', function () {
            const idx = Number(this.dataset.idx);
            if (!Number.isFinite(idx) || !cssSearchMatches[idx]) return;
            cssSearchIdx = idx;
            rootEl.querySelectorAll('.ltm-css-search-item').forEach((el, i) => el.classList.toggle('ltm-active', i === idx));
            jumpTextareaToMatch(ta, cssSearchMatches[idx]);
        });

        $root.on('click.lmmw', '.ltm-css-prev-btn', () => {
            if (!cssSearchMatches.length) return;
            cssSearchIdx = cssSearchIdx <= 0 ? cssSearchMatches.length - 1 : cssSearchIdx - 1;
            const items = rootEl.querySelectorAll('.ltm-css-search-item');
            items.forEach((el, i) => el.classList.toggle('ltm-active', i === cssSearchIdx));
            items[cssSearchIdx]?.scrollIntoView({ block: 'nearest' });
            jumpTextareaToMatch(ta, cssSearchMatches[cssSearchIdx]);
        });

        $root.on('click.lmmw', '.ltm-css-next-btn', () => {
            if (!cssSearchMatches.length) return;
            cssSearchIdx = (cssSearchIdx + 1) % cssSearchMatches.length;
            const items = rootEl.querySelectorAll('.ltm-css-search-item');
            items.forEach((el, i) => el.classList.toggle('ltm-active', i === cssSearchIdx));
            items[cssSearchIdx]?.scrollIntoView({ block: 'nearest' });
            jumpTextareaToMatch(ta, cssSearchMatches[cssSearchIdx]);
        });

        $root.on('click.lmmw', '.ltm-css-search-clear', () => {
            const inp = rootEl.querySelector('.ltm-css-search-input');
            if (inp) {
                inp.value = '';
                inp.focus();
            }
            refreshCssSearchList(rootEl, '', false);
        });

        $root.on('click.lmmw', '.ltm-css-top-btn', () => {
            if (!ta) return;
            ta.scrollTop = 0;
            try {
                ta.focus({ preventScroll: true });
                ta.setSelectionRange(0, 0);
            } catch {}
        });

        $root.on('click.lmmw', '.ltm-css-bottom-btn', () => {
            if (!ta) return;
            ta.scrollTop = ta.scrollHeight;
            try {
                ta.focus({ preventScroll: true });
                const end = ta.value.length;
                ta.setSelectionRange(end, end);
            } catch {}
        });

        $root.on('click.lmmw', '.ltm-css-save-btn', () => {
            if (ta) applyEditedCss(ta.value);
            handleSaveCurrentChanges();
        });
    }

    function unmountCssEditor() {
        closePopover();
        if (cssSyncTimer) clearTimeout(cssSyncTimer);
        if (cssSearchTimer) clearTimeout(cssSearchTimer);
        cssSyncTimer = cssSearchTimer = null;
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

    // ==================== 独立全局模块：一键换图（主题 + 正则 + 脚本） ====================
    let lmmwImgSwapScheduleSync = null;
    let unmountImgSwap = () => {};
    let mountImgSwap = () => {};

    (() => {
        const SWAP_TAG = 'data-lmmw-swap-ui';
        const MENU_ITEM_ID = 'lmmw-wand-img-swap-btn';
        const THEME_STYLE_ID = 'lmmw-swap-theme-style';
        const GLOBAL_STYLE_ID = 'lmmw-swap-global-style';
        const DB_NAME = 'LMMW_UniversalImgSwap_DB';
        const DB_VER = 1;
        const STORES = ['maps', 'presets', 'blobs', 'bmeta', 'thumbs'];
        const PACK_MAGIC = 'LMMWPACK';

        const PALETTES = [
            { id: 'rose', name: '玫瑰', l: ['#f1eaed', '#fbf9fa', '#2b282a', '#4a4a4f'], d: ['#242123', '#2d2a2c', '#f1eaed', '#efe3e7'] },
            { id: 'mist', name: '雾蓝', l: ['#e9eef3', '#f7f9fb', '#232b33', '#3f5a75'], d: ['#1b2128', '#242c35', '#e6edf3', '#9cc0e4'] },
            { id: 'matcha', name: '抹茶', l: ['#ebf0e8', '#f8faf6', '#252b24', '#4f6b4a'], d: ['#1c211b', '#252b24', '#e8efe5', '#a9cf9f'] },
            { id: 'latte', name: '奶茶', l: ['#f1e9e0', '#fbf7f2', '#2e2620', '#8a5a3c'], d: ['#241e19', '#2e2721', '#f1e8de', '#e0b48f'] },
            { id: 'lavender', name: '薰衣草', l: ['#ece8f3', '#faf8fd', '#292433', '#6a55a3'], d: ['#1f1c28', '#292535', '#ebe6f5', '#b9a6ee'] },
            { id: 'teal', name: '青瓷', l: ['#e6f0ef', '#f6fafa', '#1f2b2b', '#2f7a78'], d: ['#182120', '#212c2b', '#e2efee', '#7fd3cf'] },
            { id: 'sunset', name: '落日', l: ['#f6ebe4', '#fffaf6', '#33241d', '#d4623a'], d: ['#221916', '#2d221e', '#f5e8e1', '#ff9a73'] },
            { id: 'graphite', name: '石墨', l: ['#ebebeb', '#fafafa', '#1f1f1f', '#1f1f1f'], d: ['#141414', '#1e1e1e', '#ececec', '#ffffff'] },
        ];
        const PICK_LABELS = ['背景', '卡片', '文字', '强调'];
        const OPT_MODES = [
            { id: 'smart', name: '智能高保真（推荐）' },
            { id: 'compact', name: '极致省空间' },
            { id: 'original', name: '无损原图' },
        ];
        const OPT_PARAMS = { smart: [1600, 0.88], compact: [1200, 0.78], original: [4096, 0.97] };
        const NO_RESIZE_RE = /^image\/(gif|svg\+xml)$/;
        const NON_IMG_EXT_RE = /\.(?:woff2?|ttf|otf|eot|css|js|mjs|json|mp3|wav|ogg|flac|m4a|mp4|webm|mov|avi|txt|xml|pdf|zip)(?:[?#]|$)/i;
        const LAZY_PH = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';

        const isBlobLike = (x) => /^\[object (Blob|File)\]$/.test(Object.prototype.toString.call(x));
        const fmtBytes = (b) => (b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : (b || 0) + ' B');
        const hexLum = (h) => {
            const n = parseInt(h.slice(1), 16);
            return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
        };
        const svgIcon = (d, s = 18) =>
            `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

        const ICONS = {
            moon: svgIcon('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>', 20),
            sun: svgIcon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', 20),
            x: svgIcon('<path d="M6 6l12 12M18 6L6 18"/>', 20),
            search: svgIcon('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', 16),
            crop: svgIcon('<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>', 15),
            img: svgIcon('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/>', 15),
            reset: svgIcon('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>', 15),
            link: svgIcon('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>', 15),
            up: svgIcon('<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>', 16),
            down: svgIcon('<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>', 16),
            user: svgIcon('<circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/>', 15),
            refresh: svgIcon('<path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/>', 18),
            trash: svgIcon('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>', 15),
            edit: svgIcon('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>', 15),
        };

        // ---- 图像压缩与缩略图管线 ----
        const createCanvas = (w, h) => {
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            return c;
        };
        const releaseCanvas = (c) => {
            try { c.width = c.height = 0; } catch {}
        };
        const canvasToBlob = (cvs, type, q) => new Promise((r) => {
            try { cvs.toBlob((b) => r(b), type, q); } catch { r(null); }
        });

        let webpSupported = null;
        async function checkWebpSupport() {
            if (webpSupported !== null) return webpSupported;
            const c = createCanvas(2, 2);
            const b = await canvasToBlob(c, 'image/webp', 0.8);
            releaseCanvas(c);
            webpSupported = Boolean(b && b.type === 'image/webp');
            return webpSupported;
        }

        async function encodeCanvasBlob(cvs, mode, lossless = false) {
            const q = (OPT_PARAMS[mode] || OPT_PARAMS.smart)[1];
            if (await checkWebpSupport()) {
                const b = await canvasToBlob(cvs, 'image/webp', q);
                if (b && b.type === 'image/webp') return { blob: b, fmt: 'WEBP' };
            }
            if (lossless) {
                const p = await canvasToBlob(cvs, 'image/png');
                if (p) return { blob: p, fmt: 'PNG' };
            }
            const j = await canvasToBlob(cvs, 'image/jpeg', q);
            if (j) return { blob: j, fmt: 'JPEG' };
            const p = await canvasToBlob(cvs, 'image/png');
            return { blob: p, fmt: 'PNG' };
        }

        function measureBlobImage(blob) {
            return new Promise((res, rej) => {
                const u = URL.createObjectURL(blob);
                const im = new Image();
                const done = () => { im.onload = im.onerror = null; im.src = ''; URL.revokeObjectURL(u); };
                im.onload = () => { const r = { w: im.naturalWidth, h: im.naturalHeight }; done(); r.w && r.h ? res(r) : rej(new Error('size')); };
                im.onerror = () => { done(); rej(new Error('decode')); };
                im.src = u;
            });
        }

        async function decodeImageSource(blob, w, h) {
            const wrap = (src, rw, rh, close) => ({ src, w: rw, h: rh, close: close || (() => {}) });
            if (typeof createImageBitmap === 'function') {
                try {
                    const b = await createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', imageOrientation: 'from-image' });
                    if (b.width === w && b.height === h) return wrap(b, w, h, () => { try { b.close(); } catch {} });
                    try { b.close(); } catch {}
                } catch {}
                try {
                    const b = await createImageBitmap(blob);
                    const c = createCanvas(w, h);
                    const ctx2d = c.getContext('2d');
                    ctx2d.imageSmoothingQuality = 'high';
                    ctx2d.drawImage(b, 0, 0, w, h);
                    try { b.close(); } catch {}
                    return wrap(c, w, h, () => releaseCanvas(c));
                } catch {}
            }
            const u = URL.createObjectURL(blob);
            try {
                const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; });
                const c = createCanvas(w, h);
                const ctx2d = c.getContext('2d');
                ctx2d.imageSmoothingQuality = 'high';
                ctx2d.drawImage(im, 0, 0, w, h);
                im.src = '';
                return wrap(c, w, h, () => releaseCanvas(c));
            } finally {
                URL.revokeObjectURL(u);
            }
        }

        async function buildThumbnailBlob(src, sw, sh) {
            const k = Math.min(1, 200 / Math.max(sw, sh));
            const w = Math.max(1, Math.round(sw * k));
            const h = Math.max(1, Math.round(sh * k));
            const c = createCanvas(w, h);
            const ctx2d = c.getContext('2d');
            ctx2d.imageSmoothingQuality = 'high';
            ctx2d.drawImage(src, 0, 0, w, h);
            const b = await canvasToBlob(c, (await checkWebpSupport()) ? 'image/webp' : 'image/jpeg', 0.72);
            releaseCanvas(c);
            return b;
        }

        async function thumbnailFromBlob(blob) {
            try {
                const s = await measureBlobImage(blob);
                const k = Math.min(1, 200 / Math.max(s.w, s.h));
                const bmp = await decodeImageSource(blob, Math.max(1, Math.round(s.w * k)), Math.max(1, Math.round(s.h * k)));
                try { return await buildThumbnailBlob(bmp.src, bmp.w, bmp.h); } finally { bmp.close(); }
            } catch {
                return null;
            }
        }

        async function processUploadBlob(file, mode) {
            const orig = file.size || 0;
            const ext = (file.type.split('/')[1] || 'raw').replace('svg+xml', 'svg').toUpperCase();
            const keepAsIs = async (w, h, thumb) => ({
                blob: file,
                meta: { fmt: ext, w: w || 0, h: h || 0, origSize: orig, finalSize: orig },
                thumb: thumb === undefined ? await thumbnailFromBlob(file) : thumb,
            });
            if (mode === 'original' || NO_RESIZE_RE.test(file.type)) return keepAsIs();
            try {
                const s = await measureBlobImage(file);
                const k = Math.min(1, (OPT_PARAMS[mode] || OPT_PARAMS.smart)[0] / Math.max(s.w, s.h));
                const bmp = await decodeImageSource(file, Math.max(1, Math.round(s.w * k)), Math.max(1, Math.round(s.h * k)));
                const w = bmp.w;
                const h = bmp.h;
                const c = createCanvas(w, h);
                c.getContext('2d').drawImage(bmp.src, 0, 0, w, h);
                bmp.close();
                const thumb = await buildThumbnailBlob(c, w, h);
                const { blob, fmt } = await encodeCanvasBlob(c, mode, /png|gif|webp/.test(file.type));
                releaseCanvas(c);
                if (!blob || (k === 1 && blob.size >= orig)) return keepAsIs(w, h, thumb);
                return { blob, meta: { fmt, w, h, origSize: orig, finalSize: blob.size }, thumb };
            } catch {
                return keepAsIs();
            }
        }

        const hashBytes53 = (u8, seed = 0) => {
            let h1 = 0xdeadbeef ^ seed;
            let h2 = 0x41c6ce57 ^ seed;
            for (let i = 0; i < u8.length; i++) {
                const ch = u8[i];
                h1 = Math.imul(h1 ^ ch, 2654435761);
                h2 = Math.imul(h2 ^ ch, 1597334677);
            }
            h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
            h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
            return 4294967296 * (2097151 & h2) + (h1 >>> 0);
        };

        async function computeBlobKey(blob) {
            if (blob.size > 16 * 1048576) return 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
            const u8 = new Uint8Array(await blob.arrayBuffer());
            return blob.size.toString(36) + '-' + hashBytes53(u8).toString(36) + hashBytes53(u8, 7).toString(36);
        }

        // ---- 内容寻址 IndexedDB 存储 ----
        let clearingDb = false;
        const swapDb = {
            _db: null,
            _promise: null,
            _queue: Promise.resolve(),
            _open() {
                return new Promise((res, rej) => {
                    const timer = setTimeout(() => rej(new Error('数据库打开超时')), 8000);
                    const req = indexedDB.open(DB_NAME, DB_VER);
                    req.onupgradeneeded = () => {
                        const db = req.result;
                        for (const s of STORES) {
                            if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
                        }
                    };
                    req.onsuccess = () => {
                        clearTimeout(timer);
                        const db = req.result;
                        db.onversionchange = () => { db.close(); this._db = null; this._promise = null; };
                        res(db);
                    };
                    req.onerror = () => { clearTimeout(timer); rej(req.error || new Error('数据库打开失败')); };
                });
            },
            ready() {
                if (clearingDb) return Promise.reject(new Error('Clearing'));
                if (!this._promise) {
                    this._promise = this._open().then((db) => { this._db = db; return db; }).catch((e) => { this._promise = null; throw e; });
                }
                return this._promise;
            },
            _tx(db, names, mode, fn) {
                return new Promise((res, rej) => {
                    let out;
                    let tx;
                    try { tx = db.transaction(names, mode); } catch (e) { return rej(e); }
                    tx.oncomplete = () => res(out && typeof out === 'object' && 'result' in out ? out.result : out);
                    tx.onerror = () => rej(tx.error || new Error('事务失败'));
                    tx.onabort = () => rej(tx.error || new Error('事务中止'));
                    try { out = fn(tx); } catch (e) { try { tx.abort(); } catch {} rej(e); }
                });
            },
            async run(names, mode, fn) {
                return this._tx(await this.ready(), names, mode, fn);
            },
            mutate(fn) {
                const p = this._queue.then(fn);
                this._queue = p.catch(() => {});
                return p;
            },
            async _storeBlob(db, blob, meta, thumb) {
                const id = await computeBlobKey(blob);
                const exists = await this._tx(db, 'bmeta', 'readonly', (t) => t.objectStore('bmeta').count(id));
                if (!exists) {
                    await this._tx(db, ['blobs', 'bmeta', 'thumbs'], 'readwrite', (t) => {
                        t.objectStore('blobs').put(blob, id);
                        t.objectStore('bmeta').put({
                            size: blob.size,
                            type: blob.type || '',
                            fmt: meta?.fmt || '',
                            w: meta?.w || 0,
                            h: meta?.h || 0,
                            orig: meta?.origSize || blob.size,
                            t: Date.now(),
                        }, id);
                        if (thumb) t.objectStore('thumbs').put(thumb, id);
                    });
                } else if (thumb) {
                    await this._tx(db, 'thumbs', 'readwrite', (t) => {
                        t.objectStore('thumbs').count(id).onsuccess = (e) => {
                            if (!e.target.result) t.objectStore('thumbs').put(thumb, id);
                        };
                    });
                }
                return id;
            },
            putBlob(blob, meta, thumb) {
                return this.mutate(async () => this._storeBlob(await this.ready(), blob, meta, thumb));
            },
            getBlob(id) {
                return this.run('blobs', 'readonly', (t) => t.objectStore('blobs').get(id));
            },
            getThumb(id) {
                return this.run('thumbs', 'readonly', (t) => t.objectStore('thumbs').get(id));
            },
            setThumb(id, b) {
                return this.mutate(async () => {
                    const db = await this.ready();
                    if (await this._tx(db, 'bmeta', 'readonly', (t) => t.objectStore('bmeta').count(id))) {
                        await this._tx(db, 'thumbs', 'readwrite', (t) => t.objectStore('thumbs').put(b, id));
                    }
                });
            },
            async getMetas(ids) {
                const uniq = [...new Set(ids)];
                if (!uniq.length) return new Map();
                const rs = await this.run('bmeta', 'readonly', (t) => uniq.map((id) => t.objectStore('bmeta').get(id)));
                return new Map(uniq.map((id, i) => [id, rs[i].result]).filter(([, m]) => m));
            },
            async getMap(key) {
                const r = await this.run('maps', 'readonly', (t) => t.objectStore('maps').get(key));
                return r?.items || {};
            },
            setMap(key, items) {
                return this.mutate(async () => {
                    const db = await this.ready();
                    await this._tx(db, 'maps', 'readwrite', (t) => t.objectStore('maps').put({ items }, key));
                    await this._gc(db);
                    return items;
                });
            },
            editMap(key, fn) {
                return this.mutate(async () => {
                    const db = await this.ready();
                    const r = await this._tx(db, 'maps', 'readonly', (t) => t.objectStore('maps').get(key));
                    const items = r?.items || {};
                    await fn(items);
                    await this._tx(db, 'maps', 'readwrite', (t) => t.objectStore('maps').put({ items }, key));
                    await this._gc(db);
                    return items;
                });
            },
            commitImage(key, url, blob, meta, thumb) {
                return this.mutate(async () => {
                    const db = await this.ready();
                    const id = await this._storeBlob(db, blob, meta, thumb);
                    const r = await this._tx(db, 'maps', 'readonly', (t) => t.objectStore('maps').get(key));
                    const items = r?.items || {};
                    items[url] = { k: 'blob', id };
                    await this._tx(db, 'maps', 'readwrite', (t) => t.objectStore('maps').put({ items }, key));
                    await this._gc(db);
                    return id;
                });
            },
            async getPresets(key) {
                return (await this.run('presets', 'readonly', (t) => t.objectStore('presets').get(key))) || [];
            },
            setPresets(key, list) {
                return this.mutate(async () => {
                    const db = await this.ready();
                    await this._tx(db, 'presets', 'readwrite', (t) => t.objectStore('presets').put(list, key));
                    await this._gc(db);
                });
            },
            async _gc(db) {
                const rs = await this._tx(db, ['maps', 'presets', 'bmeta'], 'readonly', (t) => [
                    t.objectStore('maps').getAll(),
                    t.objectStore('bmeta').getAllKeys(),
                    t.objectStore('presets').getAll(),
                ]);
                const used = new Set();
                const scan = (items) => {
                    for (const e of Object.values(items || {})) {
                        if (e?.k === 'blob') used.add(e.id);
                    }
                };
                (rs[0].result || []).forEach((m) => scan(m?.items));
                (rs[2].result || []).forEach((list) => (list || []).forEach((p) => scan(p.items)));
                const dead = (rs[1].result || []).filter((k) => !used.has(k));
                if (!dead.length) return 0;
                await this._tx(db, ['blobs', 'bmeta', 'thumbs'], 'readwrite', (t) => {
                    dead.forEach((id) => {
                        t.objectStore('blobs').delete(id);
                        t.objectStore('bmeta').delete(id);
                        t.objectStore('thumbs').delete(id);
                    });
                });
                return dead.length;
            },
            async stats() {
                const db = await this.ready();
                const rs = await this._tx(db, ['maps', 'presets', 'bmeta'], 'readonly', (t) => [
                    t.objectStore('maps').getAllKeys(),
                    t.objectStore('maps').getAll(),
                    t.objectStore('bmeta').getAllKeys(),
                    t.objectStore('bmeta').getAll(),
                    t.objectStore('presets').getAllKeys(),
                    t.objectStore('presets').getAll(),
                ]);
                const R = (i) => rs[i]?.result || [];
                return {
                    maps: new Map(R(0).map((k, i) => [k, R(1)[i]?.items || {}])),
                    metas: new Map(R(2).map((k, i) => [k, R(3)[i]])),
                    presets: new Map(R(4).map((k, i) => [k, R(5)[i] || []])),
                };
            },
            remapIds(remap) {
                return this.mutate(async () => {
                    const db = await this.ready();
                    const fix = (items) => {
                        let ch = false;
                        for (const e of Object.values(items || {})) {
                            if (e?.k === 'blob' && remap[e.id]) {
                                e.id = remap[e.id];
                                ch = true;
                            }
                        }
                        return ch;
                    };
                    const rs = await this._tx(db, ['maps', 'presets'], 'readonly', (t) => [
                        t.objectStore('maps').getAllKeys(),
                        t.objectStore('maps').getAll(),
                        t.objectStore('presets').getAllKeys(),
                        t.objectStore('presets').getAll(),
                    ]);
                    const [mk, mv, pk, pv] = rs.map((r) => r?.result || []);
                    await this._tx(db, ['maps', 'presets'], 'readwrite', (t) => {
                        mk.forEach((k, i) => { if (fix(mv[i]?.items)) t.objectStore('maps').put(mv[i], k); });
                        pk.forEach((k, i) => {
                            let ch = false;
                            (pv[i] || []).forEach((p) => { if (fix(p.items)) ch = true; });
                            if (ch) t.objectStore('presets').put(pv[i], k);
                        });
                    });
                    await this._gc(db);
                });
            },
            async clearAll() {
                clearingDb = true;
                try { if (this._db) { this._db.close(); this._db = null; } this._promise = null; } catch {}
                return new Promise((res) => {
                    const req = indexedDB.deleteDatabase(DB_NAME);
                    req.onsuccess = req.onerror = req.onblocked = () => { clearingDb = false; res(); };
                });
            },
        };

        const activeBlobUrls = new Map();
        async function resolveBlobUrl(id) {
            if (activeBlobUrls.has(id)) return activeBlobUrls.get(id);
            let b = await swapDb.getBlob(id);
            if (!isBlobLike(b)) {
                await new Promise((r) => setTimeout(r, 60));
                b = await swapDb.getBlob(id);
            }
            if (!isBlobLike(b) || !b.size) return '';
            const u = URL.createObjectURL(b);
            activeBlobUrls.set(id, u);
            return u;
        }
        function pruneBlobUrls(keepSet) {
            for (const [id, u] of activeBlobUrls) {
                if (!keepSet.has(id)) {
                    try { URL.revokeObjectURL(u); } catch {}
                    activeBlobUrls.delete(id);
                }
            }
        }

        const thumbBlobUrls = new Map();
        async function resolveThumbUrl(id) {
            if (thumbBlobUrls.has(id)) return thumbBlobUrls.get(id);
            let tb = await swapDb.getThumb(id);
            if (!isBlobLike(tb)) {
                const full = await swapDb.getBlob(id);
                tb = full ? await thumbnailFromBlob(full) : null;
                if (tb) swapDb.setThumb(id, tb).catch(() => {});
                else if (full) return resolveBlobUrl(id);
            }
            if (!tb) return '';
            const u = URL.createObjectURL(tb);
            thumbBlobUrls.set(id, u);
            return u;
        }
        function clearThumbUrls() {
            thumbBlobUrls.forEach((u) => { try { URL.revokeObjectURL(u); } catch {} });
            thumbBlobUrls.clear();
        }

        // ---- 实时头像解析 (user / char) ----
        const isPlaceholderSrc = (s) => !s || s === LAZY_PH || s === 'none';
        let avatarScopeSig = '';
        const avatarCache = new Map();

        function normalizeUserAvatar(src, isFile = false) {
            if (isPlaceholderSrc(src)) return '';
            try {
                if (isFile && !/^(?:[a-z][a-z0-9+.-]*:|\/|\.\/|\.\.\/|User Avatars\/)/i.test(src)) {
                    return new URL('User Avatars/' + encodeURIComponent(src), document.baseURI).href;
                }
                const u = new URL(src, document.baseURI);
                if (/\/thumbnail\/?$/.test(u.pathname) && u.searchParams.get('type') === 'persona') {
                    const f = u.searchParams.get('file');
                    if (f) return new URL('User Avatars/' + encodeURIComponent(f), new URL('./', u)).href;
                }
                return u.href;
            } catch {
                return '';
            }
        }

        function detectLiveAvatar(role) {
            const ctx = getStContext();
            const pickFromSel = (sel) => {
                for (const im of Array.from(document.querySelectorAll(sel)).reverse()) {
                    const s = [im.getAttribute('src'), im.currentSrc].find((x) => !isPlaceholderSrc(x));
                    if (s && !s.includes('data:image/svg+xml')) {
                        return role === 'user' ? normalizeUserAvatar(s) : new URL(s, document.baseURI).href;
                    }
                }
                return '';
            };

            if (role === 'user') {
                const sel = pickFromSel('#user_avatar_block .avatar.selected img, #user_avatar_block .avatar-container.selected img, #user_avatar_block .selected .avatar img');
                if (sel) return sel;
                const av = ctx?.user_avatar || ctx?.userAvatar || window.user_avatar;
                if (typeof av === 'string' && !isPlaceholderSrc(av)) {
                    const norm = normalizeUserAvatar(av, true);
                    if (norm) return norm;
                }
                const msg = pickFromSel('#chat .mes[is_user="true"] .avatar img');
                if (msg) return msg;
            } else {
                const ch = ctx?.characters?.[ctx.characterId];
                if (ch?.avatar && ch.avatar !== 'none') {
                    return new URL('characters/' + encodeURIComponent(ch.avatar), document.baseURI).href;
                }
                const msg = pickFromSel('#chat .mes[is_user="false"]:not([is_system="true"]) .avatar img');
                if (msg) return msg;
                const pv = pickFromSel('#avatar_load_preview img, img#avatar_load_preview');
                if (pv) return pv;
            }
            throw new Error(role === 'user' ? '未找到 user 头像，请先选择头像或发消息' : '未找到 char 头像，请先打开角色聊天');
        }

        function resolveBoundAvatar(role) {
            const ctx = getStContext();
            const sc = ctx ? JSON.stringify([ctx.characterId, ctx.groupId, ctx.chatId]) : '';
            if (sc !== avatarScopeSig) {
                avatarScopeSig = sc;
                avatarCache.clear();
            }
            try {
                const u = detectLiveAvatar(role).replace(/'/g, '%27');
                if (u && !u.startsWith('blob:')) {
                    avatarCache.set(role, u);
                    return u;
                }
            } catch {}
            return avatarCache.get(role) || '';
        }

        // ---- 三端图库解析（主题 CSS + 正则 + 酒馆助手脚本） ----
        const UI_REGION_HINTS = [
            [/#user_avatar_block|\.user_avatar|user_avatar|\[is_user\s*=\s*["']true["']\][^}]*\.avatar/i, '用户头像'],
            [/#group_avatar|\.group_avatar|groupAvatar/i, '群组头像'],
            [/#avatar_div|\.avatar_load|\.char_avatar|character_avatar|\[is_user\s*=\s*["']false["']\][^}]*\.avatar/i, '角色头像'],
            [/\.mesAvatarWrapper/i, '气泡头像框'],
            [/#sheld|--bg-image|--background-image|--chat-bg|#bg1\b/i, '聊天背景'],
            [/#top-settings-holder|#top-bar|#extensionTopBar|\.top-bar|--top-bg|--topbar/i, '顶栏装饰'],
            [/#send_form|#form_sheld|--send-bg|--bottom-bg/i, '底栏发送框'],
            [/#leftNavDrawerIcon|#sys-settings-button|#ai-config-button|\.drawer-icon/i, '顶栏图标'],
            [/\.drawer-content|\.extension_menu|#select_chat_popup|dialog\.popup/i, '抽屉/弹窗'],
            [/\.mes::before/i, '气泡顶部贴图'],
            [/\.mes::after/i, '气泡底部贴图'],
            [/\.mes_reasoning/i, '思维链装饰'],
            [/\.mes\b/i, '聊天气泡'],
            [/blockquote/i, '引用块'],
            [/\bhr::after|\bhr\b|--divider-image/i, '分割线'],
            [/#options_button|#extensionsMenuButton|#send_but|#mes_stop|#quick-reply/i, '底栏按钮'],
            [/slider-thumb|slider-runnable-track|input\[type=["']?range/i, '滑块样式'],
        ];

        function cleanCommentLabel(raw) {
            const cleaned = String(raw || '')
                .replace(/^\/\*+|\*+\/$/g, '')
                .replace(/^<!--|-->$/g, '')
                .replace(/^\/\/+/, '')
                .split(/\r?\n/)
                .map((l) => l.replace(/^[\s=\-+#*·•|/\\_～~>《》【】\[\]]+/, '').replace(/[\s=\-+#*·•|/\\_～~<《》【】\[\]]+$/, '').trim())
                .find((l) => l.length >= 2 && l.length <= 36 && !/[{};]|url\(|https?:|作者|版本|禁止|二改/i.test(l));
            return cleaned || '';
        }

        function findNearbyLabel(text, index) {
            const before = text.slice(Math.max(0, index - 320), index);
            const cmtMatches = [...before.matchAll(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?:^|\s)\/\/[^\r\n]*/g)];
            if (cmtMatches.length) {
                const last = cmtMatches[cmtMatches.length - 1];
                const gap = before.slice(last.index + last[0].length);
                if (!/[{}]/.test(gap) && (gap.match(/\n/g) || []).length <= 2) {
                    const lbl = cleanCommentLabel(last[0]);
                    if (lbl) return lbl;
                }
            }
            const lineStart = text.lastIndexOf('\n', index - 1) + 1;
            const linePrefix = text.slice(lineStart, index);
            const varM = linePrefix.match(/(--[a-zA-Z0-9_-]+)\s*:/);
            if (varM) return varM[1];
            const keyM = linePrefix.match(/['"]?([a-zA-Z0-9_-]{2,24})['"]?\s*[:=]\s*$/);
            if (keyM && !/^(?:src|href|url|style|content)$/i.test(keyM[1])) return keyM[1];
            return '';
        }

        function isValidImageCandidate(url) {
            if (!url || url.length < 6 || url === 'none' || url === LAZY_PH) return false;
            if (NON_IMG_EXT_RE.test(url)) return false;
            if (/fonts\.googleapis|gstatic\.com\/s\/|meting|music\.163\.com/i.test(url)) return false;
            if (url.startsWith('#') || url.startsWith('data:font') || url.startsWith('data:application')) return false;
            return true;
        }

        function scanThemeImages() {
            const cssText = getCurrentCssText();
            const map = new Map();
            if (!cssText) return map;

            const masked = cssText.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\r\n]/g, ' '));
            const re = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s][^)]*?))\s*\)/gi;
            let m;
            while ((m = re.exec(cssText)) !== null) {
                const url = (m[1] || m[2] || m[3] || '').trim();
                if (!isValidImageCandidate(url)) continue;
                if (masked[m.index] === ' ') continue;
                const headBefore = masked.slice(Math.max(0, m.index - 40), m.index);
                if (/@import\b/i.test(headBefore)) continue;

                const brace = masked.lastIndexOf('{', m.index);
                let sel = '';
                if (brace !== -1) {
                    const area = masked.slice(0, brace);
                    const bnd = Math.max(area.lastIndexOf('}'), area.lastIndexOf('{'), area.lastIndexOf(';'));
                    sel = area.slice(bnd + 1).trim();
                }

                let label = findNearbyLabel(cssText, m.index);
                if (!label) {
                    const hit = UI_REGION_HINTS.find(([rx]) => rx.test(sel));
                    label = hit ? hit[1] : (sel && sel !== ':root' ? sel.slice(0, 28) : '主题图片');
                }

                if (!map.has(url)) {
                    map.set(url, { url, label, sub: sel || '自定义 CSS', sources: new Set(['theme']), detailNames: [] });
                } else {
                    map.get(url).sources.add('theme');
                }
            }
            return map;
        }

        function scanRegexImages() {
            const map = new Map();
            const getter = window.getTavernRegexes || window.parent?.getTavernRegexes;
            const rawList = [];

            if (typeof getter === 'function') {
                try { (getter({ type: 'global' }) || []).forEach((r) => rawList.push({ ...r, _scope: '全局正则' })); } catch {}
                try { (getter({ type: 'preset', name: 'in_use' }) || []).forEach((r) => rawList.push({ ...r, _scope: '预设正则' })); } catch {}
                try { (getter({ type: 'character', name: 'current' }) || []).forEach((r) => rawList.push({ ...r, _scope: '角色正则' })); } catch {}
            }
            if (!rawList.length) {
                const ctx = getStContext();
                const arr = ctx?.extensionSettings?.regex;
                if (Array.isArray(arr)) arr.forEach((r) => rawList.push({ ...r, _scope: '正则' }));
            }

            const seen = new Set();
            const pats = [
                /(?:src|href)\s*=\s*["']\s*(https?:\/\/[^"'\s]+?)\s*["']/gi,
                /url\(\s*["']?\s*(https?:\/\/[^"')'\s]+?)["']?\s*\)/gi,
            ];

            for (const rx of rawList) {
                const rs = rx?.replace_string || rx?.replaceString || '';
                if (!rs) continue;
                const dedupKey = rx.id || `${rx.script_name || rx.scriptName || ''}||${rx.find_regex || rx.findRegex || ''}`;
                if (seen.has(dedupKey)) continue;
                seen.add(dedupKey);

                const rxName = rx.script_name || rx.scriptName || '未命名正则';
                for (const p of pats) {
                    p.lastIndex = 0;
                    let m;
                    while ((m = p.exec(rs)) !== null) {
                        const url = (m[1] || '').trim();
                        if (!isValidImageCandidate(url)) continue;
                        const hint = findNearbyLabel(rs, m.index);
                        if (!map.has(url)) {
                            map.set(url, {
                                url,
                                label: hint || rxName,
                                sub: `${rx._scope} · ${rxName}`,
                                sources: new Set(['regex']),
                                detailNames: [rxName],
                            });
                        } else {
                            const ent = map.get(url);
                            ent.sources.add('regex');
                            if (!ent.detailNames.includes(rxName)) ent.detailNames.push(rxName);
                        }
                    }
                }
            }
            return map;
        }

        function collectAllScriptsFlat() {
            const list = [];
            const th = getTavernHelperApi();
            const pull = (typeOpt, scopeName) => {
                const before = list.length;
                try {
                    if (typeof th?.getScriptTrees === 'function') {
                        collectScriptsFromTrees(th.getScriptTrees(typeOpt), list);
                    }
                } catch {}
                for (let i = before; i < list.length; i++) list[i].scope = scopeName;
            };

            pull({ type: 'global' }, '全局脚本');
            pull({ type: 'preset', name: 'in_use' }, '预设脚本');
            pull({ type: 'character', name: 'current' }, '角色脚本');

            if (!list.length) {
                const refTrees = getGlobalScriptTreesRef();
                if (refTrees) {
                    collectScriptsFromTrees(refTrees, list);
                    list.forEach((s) => { s.scope = '全局脚本'; });
                }
            }
            return list;
        }

        function scanScriptImages() {
            const map = new Map();
            const scripts = collectAllScriptsFlat();
            const urlPats = [
                /url\(\s*["']?\s*(https?:\/\/[^"')'\s]+?)["']?\s*\)/gi,
                /(?:src|href)\s*=\s*["']\s*(https?:\/\/[^"'\s]+?)\s*["']/gi,
                /["'](https?:\/\/[^"'\s]+?\.(?:png|jpe?g|gif|webp|avif|svg|ico|bmp)(?:\?[^"'\s]*)?)["']/gi,
            ];

            for (const sc of scripts) {
                const content = sc.ref?.content || '';
                if (!content) continue;

                for (const p of urlPats) {
                    p.lastIndex = 0;
                    let m;
                    while ((m = p.exec(content)) !== null) {
                        const url = (m[1] || '').trim();
                        if (!isValidImageCandidate(url)) continue;
                        const hint = findNearbyLabel(content, m.index);
                        if (!map.has(url)) {
                            map.set(url, {
                                url,
                                label: hint || sc.name,
                                sub: `${sc.scope || '脚本'} · ${sc.name}`,
                                sources: new Set(['script']),
                                detailNames: [sc.name],
                            });
                        } else {
                            const ent = map.get(url);
                            ent.sources.add('script');
                            if (!ent.detailNames.includes(sc.name)) ent.detailNames.push(sc.name);
                        }
                    }
                }
            }

            // 同时扫描页面内 script/iframe 实际渲染出的外链图片（兼容动态拼接链接）
            const collectDomImgs = (doc, scopeLabel) => {
                if (!doc) return;
                doc.querySelectorAll('#chat img, .mes_text img, #top-bar img, #sheld img').forEach((im) => {
                    const url = im.dataset?.lmmwOrigSrc || im.getAttribute('src') || '';
                    if (!/^https?:\/\//i.test(url) || !isValidImageCandidate(url)) return;
                    if (url.includes('/thumbnail') || url.includes('/characters/') || url.includes('User%20Avatars')) return;
                    if (!map.has(url)) {
                        map.set(url, {
                            url,
                            label: im.alt || im.title || '页面内嵌图片',
                            sub: scopeLabel,
                            sources: new Set(['script']),
                            detailNames: [],
                        });
                    }
                });
            };
            collectDomImgs(document, '脚本/页面图片');
            document.querySelectorAll('iframe').forEach((ifr) => {
                try {
                    if (ifr.contentDocument) collectDomImgs(ifr.contentDocument, '脚本卡片内嵌图');
                } catch {}
            });

            return map;
        }

        function scanAllGalleryImages() {
            const merged = new Map();
            const mergeFrom = (srcMap) => {
                for (const [url, item] of srcMap.entries()) {
                    if (!merged.has(url)) {
                        merged.set(url, {
                            url: item.url,
                            label: item.label,
                            sub: item.sub,
                            sources: new Set(item.sources),
                            detailNames: [...item.detailNames],
                        });
                    } else {
                        const cur = merged.get(url);
                        item.sources.forEach((s) => cur.sources.add(s));
                        item.detailNames.forEach((n) => { if (!cur.detailNames.includes(n)) cur.detailNames.push(n); });
                    }
                }
            };

            mergeFrom(scanThemeImages());
            mergeFrom(scanRegexImages());
            mergeFrom(scanScriptImages());

            return Array.from(merged.values()).map((it) => ({
                ...it,
                sourceList: Array.from(it.sources),
            }));
        }

        // ---- 全局非破坏性替换引擎（主题 CSS + 主文档 DOM + iframe 穿透） ----
        const getActiveScopeKey = () => `theme:${getCurrentThemeName()}`;
        let urlToResolvedMap = {};
        let boundAvatarRoles = new Set();
        let lastAvatarSig = '';
        let applyVersion = 0;

        const escapeCssStr = (x) => String(x).replace(/["\\\n]/g, (m) => '\\' + (m === '\n' ? 'a ' : m));
        const escapeRx = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

        function applyOverridesToDocument(doc, mapping) {
            if (!doc || !doc.head) return;
            const urls = Object.keys(mapping);
            let st = doc.getElementById(GLOBAL_STYLE_ID);

            if (!urls.length) {
                if (st) st.remove();
            } else {
                const cssRules = urls
                    .map((u) => `img[src="${escapeCssStr(u)}"]{content:url("${escapeCssStr(mapping[u])}")!important}`)
                    .join('\n');
                if (!st) {
                    st = doc.createElement('style');
                    st.id = GLOBAL_STYLE_ID;
                }
                if (st.textContent !== cssRules) st.textContent = cssRules;
                if (doc.head.lastElementChild !== st) doc.head.appendChild(st);
            }

            // 同步修改 DOM 中的 <img> src 与内联 style background-image
            const imgs = doc.querySelectorAll('img');
            for (let i = 0; i < imgs.length; i++) {
                const im = imgs[i];
                const orig = im.dataset.lmmwOrigSrc || im.getAttribute('src') || '';
                if (!orig) continue;
                if (mapping[orig]) {
                    const target = mapping[orig];
                    if (im.getAttribute('src') !== target) {
                        im.dataset.lmmwOrigSrc = orig;
                        im.setAttribute('src', target);
                    }
                } else if (im.dataset.lmmwOrigSrc) {
                    im.setAttribute('src', im.dataset.lmmwOrigSrc);
                    delete im.dataset.lmmwOrigSrc;
                }
            }

            const styledEls = doc.querySelectorAll('[style*="url("], [data-lmmw-orig-style]');
            for (let i = 0; i < styledEls.length; i++) {
                const el = styledEls[i];
                const origStyle = el.dataset.lmmwOrigStyle ?? el.getAttribute('style') ?? '';
                if (!origStyle) continue;
                let nextStyle = origStyle;
                let changed = false;
                for (const u of urls) {
                    if (nextStyle.includes(u)) {
                        nextStyle = nextStyle.split(u).join(mapping[u]);
                        changed = true;
                    }
                }
                if (changed) {
                    if (!el.dataset.lmmwOrigStyle) el.dataset.lmmwOrigStyle = origStyle;
                    if (el.getAttribute('style') !== nextStyle) el.setAttribute('style', nextStyle);
                } else if (el.dataset.lmmwOrigStyle) {
                    el.setAttribute('style', el.dataset.lmmwOrigStyle);
                    delete el.dataset.lmmwOrigStyle;
                }
            }
        }

        function applyAllOverridesToPage(mapping) {
            // 1. 主题 CSS 变量映射覆盖（不污染 #customCSS 文本）
            const origCss = getCurrentCssText();
            const urls = Object.keys(mapping);
            let vars = ':root{\n';
            let cloned = origCss;
            let idx = 0;
            let hasThemeHit = false;

            for (const u of urls) {
                if (!origCss.includes(u)) continue;
                hasThemeHit = true;
                const vn = `--lmmw-sw-img-${idx++}`;
                vars += `  ${vn}:url('${String(mapping[u]).replace(/'/g, '%27')}')!important;\n`;
                cloned = cloned.replace(new RegExp(`url\\(\\s*['"]?${escapeRx(u)}['"]?\\s*\\)`, 'g'), `var(${vn})`);
            }
            vars += '}\n';

            let themeSt = document.getElementById(THEME_STYLE_ID);
            if (hasThemeHit) {
                const fullThemeOverride = vars + cloned;
                if (!themeSt) {
                    themeSt = document.createElement('style');
                    themeSt.id = THEME_STYLE_ID;
                }
                if (themeSt.textContent !== fullThemeOverride) themeSt.textContent = fullThemeOverride;
                if (document.head.lastElementChild !== themeSt) document.head.appendChild(themeSt);
            } else if (themeSt) {
                themeSt.remove();
            }

            // 2. 主文档 + 所有同源 iframe（覆盖正则与酒馆助手脚本渲染的全部图片）
            applyOverridesToDocument(document, mapping);
            document.querySelectorAll('iframe').forEach((ifr) => {
                try {
                    if (ifr.contentDocument) applyOverridesToDocument(ifr.contentDocument, mapping);
                } catch {}
            });
        }

        async function syncAllImageOverrides() {
            if (clearingDb || !pluginSettings.imgSwapEnabled) return;
            const ver = ++applyVersion;
            const scopeKey = getActiveScopeKey();

            let themeMap = {};
            let globalMap = {};
            try {
                [themeMap, globalMap] = await Promise.all([
                    swapDb.getMap(scopeKey),
                    swapDb.getMap('global_shared'),
                ]);
            } catch {
                return;
            }
            if (ver !== applyVersion || clearingDb) return;

            const combined = { ...globalMap, ...themeMap };
            const resolved = {};
            const keepIds = new Set();
            const roles = new Set();

            for (const [origUrl, entry] of Object.entries(combined)) {
                if (!entry) continue;
                let target = '';
                if (entry.k === 'blob') {
                    target = await resolveBlobUrl(entry.id);
                    if (target) keepIds.add(entry.id);
                } else if (entry.k === 'avatar') {
                    roles.add(entry.role);
                    target = resolveBoundAvatar(entry.role);
                } else if (entry.k === 'link') {
                    target = entry.url;
                }
                if (ver !== applyVersion) return;
                if (target) resolved[origUrl] = target;
            }

            urlToResolvedMap = resolved;
            boundAvatarRoles = roles;
            lastAvatarSig = JSON.stringify([...roles].sort().map((r) => [r, resolveBoundAvatar(r)]));
            applyAllOverridesToPage(resolved);
            pruneBlobUrls(keepIds);
        }

        let syncDebounce = null;
        lmmwImgSwapScheduleSync = () => {
            if (!pluginSettings.imgSwapEnabled) return;
            if (syncDebounce) clearTimeout(syncDebounce);
            syncDebounce = setTimeout(() => {
                syncAllImageOverrides().catch(() => {});
            }, 180);
        };

        // ---- 交互式自由裁剪器（用户自定义 UI 风格） ----
        const CROP_RATIOS = [
            ['自由', 'free'],
            ['原图比例', 'orig'],
            ['1:1 头像', '1'],
            ['4:3', '1.3333'],
            ['16:9 横幅', '1.7778'],
            ['3:1 气泡框', '3'],
            ['9:16 竖屏', '0.5625'],
        ];

        function openCanvasCropper(sheetEl, file, mode) {
            return new Promise(async (resolve) => {
                if (!isBlobLike(file) || NO_RESIZE_RE.test(file.type)) return resolve({ keep: true });
                let size;
                let proxy;
                try {
                    size = await measureBlobImage(file);
                    const pk = Math.min(1, 2048 / Math.max(size.w, size.h));
                    proxy = await decodeImageSource(file, Math.max(1, Math.round(size.w * pk)), Math.max(1, Math.round(size.h * pk)));
                } catch {
                    return resolve({ keep: true });
                }

                const SW = size.w;
                const SH = size.h;
                const PK = proxy.w / SW;
                const RAD = Math.PI / 180;
                const bw = (b) => b.r - b.l;
                const bh = (b) => b.b - b.t;
                const corners = (b) => [[b.l, b.t], [b.r, b.t], [b.r, b.b], [b.l, b.b]];
                const localPts = (b, ang) => {
                    const c = Math.cos(ang * RAD);
                    const s = Math.sin(ang * RAD);
                    const hx = bw(b) / 2;
                    const hy = bh(b) / 2;
                    return [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([x, y]) => [c * x + s * y, -s * x + c * y]);
                };
                const minScaleFor = (b, ang) => {
                    let m = 0;
                    for (const [x, y] of localPts(b, ang)) m = Math.max(m, (Math.abs(x) * 2) / SW, (Math.abs(y) * 2) / SH);
                    return m;
                };
                const boxCovered = (b, st) => {
                    const a = st.ang * RAD;
                    const cs = Math.cos(a);
                    const sn = Math.sin(a);
                    const hw = (SW * st.s) / 2 + 0.5;
                    const hh = (SH * st.s) / 2 + 0.5;
                    for (const [x, y] of corners(b)) {
                        const dx = x - st.cx;
                        const dy = y - st.cy;
                        if (Math.abs(cs * dx + sn * dy) > hw || Math.abs(-sn * dx + cs * dy) > hh) return false;
                    }
                    return true;
                };
                const fitState = (st, b, cov) => {
                    const o = { ...st };
                    const lo = cov ? minScaleFor(b, o.ang) : 0.02;
                    o.s = Math.min(Math.max(o.s, lo), Math.max(16, lo));
                    if (cov) {
                        const bx = (b.l + b.r) / 2;
                        const by = (b.t + b.b) / 2;
                        const a = o.ang * RAD;
                        const cs = Math.cos(a);
                        const sn = Math.sin(a);
                        const hw = (SW * o.s) / 2;
                        const hh = (SH * o.s) / 2;
                        let mx = 0;
                        let my = 0;
                        for (const [x, y] of localPts(b, o.ang)) {
                            mx = Math.max(mx, Math.abs(x));
                            my = Math.max(my, Math.abs(y));
                        }
                        const dx = bx - o.cx;
                        const dy = by - o.cy;
                        let lx = cs * dx + sn * dy;
                        let ly = -sn * dx + cs * dy;
                        const ex = Math.max(0, hw - mx);
                        const ey = Math.max(0, hh - my);
                        lx = Math.min(Math.max(lx, -ex), ex);
                        ly = Math.min(Math.max(ly, -ey), ey);
                        o.cx = bx - (cs * lx - sn * ly);
                        o.cy = by - (sn * lx + cs * ly);
                    }
                    return o;
                };

                sheetEl.querySelector('.cr')?.remove();
                const root = document.createElement('div');
                root.className = 'cr';
                root.innerHTML =
                    `<div class="cr-hd"><button class="cr-x" data-a="cancel" aria-label="取消">${ICONS.x}</button><b>裁剪</b><button class="cr-ok" data-a="ok">完成</button></div>` +
                    `<div class="cr-stage"><canvas></canvas></div>` +
                    `<div class="cr-pn">` +
                        `<div class="cr-chips">${CROP_RATIOS.map((r, i) => `<button data-r="${r[1]}"${i === 0 ? ' class="on"' : ''}>${r[0]}</button>`).join('')}</div>` +
                        `<div class="cr-tools"><button data-a="rotL">↺ 90°</button><button data-a="rotR">↻ 90°</button><button data-a="flip">⇋ 镜像</button><span class="sp"></span><button data-a="blank">留白</button><button data-a="reset">重置</button></div>` +
                        `<div class="cr-rot"><span>角度</span><input type="range" min="-45" max="45" step="0.5" value="0"><output>0°</output></div>` +
                        `<div class="cr-info"></div>` +
                    `</div>`;
                sheetEl.appendChild(root);

                const stage = root.querySelector('.cr-stage');
                const cv = root.querySelector('canvas');
                const ctx2d = cv.getContext('2d');
                const slider = root.querySelector('.cr-rot input');
                const sOut = root.querySelector('.cr-rot output');
                const info = root.querySelector('.cr-info');
                const okBtn = root.querySelector('.cr-ok');
                const chipEls = [...root.querySelectorAll('.cr-chips button')];

                let VW = 0;
                let VH = 0;
                let dpr = 1;
                let v = { cx: 0, cy: 0, s: 1, ang: 0, fx: 1 };
                let box = { l: 0, t: 0, r: 0, b: 0 };
                let q90 = 0;
                let fine = 0;
                let ratio = CROP_RATIOS[0][1];
                let rflip = false;
                let cover = true;
                let gesture = null;
                let busy = false;
                let raf = 0;
                let initSnap = null;
                const ptrs = new Map();

                const fitV = () => { v = fitState(v, box, cover); };
                const reqDraw = () => { if (!raf) raf = requestAnimationFrame(draw); };

                function fitAll() {
                    const s = Math.min((VW - 28) / SW, (VH - 28) / SH);
                    v = { cx: VW / 2, cy: VH / 2, s, ang: 0, fx: 1 };
                    box = { l: VW / 2 - (SW * s) / 2, t: VH / 2 - (SH * s) / 2, r: VW / 2 + (SW * s) / 2, b: VH / 2 + (SH * s) / 2 };
                    q90 = 0;
                    fine = 0;
                    ratio = CROP_RATIOS[0][1];
                    rflip = false;
                }

                function layout(first) {
                    const r = stage.getBoundingClientRect();
                    const w = Math.max(120, Math.round(r.width));
                    const h = Math.max(120, Math.round(r.height));
                    dpr = Math.min(window.devicePixelRatio || 1, 2);
                    cv.width = Math.round(w * dpr);
                    cv.height = Math.round(h * dpr);
                    if (first) {
                        VW = w;
                        VH = h;
                        fitAll();
                        initSnap = { v: { ...v }, box: { ...box } };
                    } else if (w !== VW || h !== VH) {
                        const f = Math.min(w / VW, h / VH);
                        const mx = (x) => w / 2 + (x - VW / 2) * f;
                        const my = (y) => h / 2 + (y - VH / 2) * f;
                        const mb = (b) => ({ l: mx(b.l), t: my(b.t), r: mx(b.r), b: my(b.b) });
                        v = { ...v, cx: mx(v.cx), cy: my(v.cy), s: v.s * f };
                        box = mb(box);
                        initSnap = { v: { ...initSnap.v, cx: mx(initSnap.v.cx), cy: my(initSnap.v.cy), s: initSnap.v.s * f }, box: mb(initSnap.box) };
                        VW = w;
                        VH = h;
                    }
                    draw();
                }

                const ratioVal = () => {
                    if (ratio === 'free') return null;
                    if (ratio === 'orig') return Math.abs(q90) % 2 ? SH / SW : SW / SH;
                    const r = parseFloat(ratio) || 1;
                    return rflip ? 1 / r : r;
                };

                function boxForRatio() {
                    const r = ratioVal();
                    if (!r) return box;
                    const aw = VW - 28;
                    const ah = VH - 28;
                    let w;
                    let h;
                    if (aw / ah > r) { h = ah; w = h * r; } else { w = aw; h = w / r; }
                    return { l: (VW - w) / 2, t: (VH - h) / 2, r: (VW + w) / 2, b: (VH + h) / 2 };
                }

                function outDims() {
                    const cap = (OPT_PARAMS[mode] || OPT_PARAMS.smart)[0];
                    const w = bw(box) / v.s;
                    const h = bh(box) / v.s;
                    const f = Math.min(1, cap / Math.max(w, h));
                    return { w: Math.max(1, Math.round(w * f)), h: Math.max(1, Math.round(h * f)) };
                }

                function draw() {
                    raf = 0;
                    if (!VW) return;
                    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
                    ctx2d.clearRect(0, 0, VW, VH);
                    ctx2d.save();
                    ctx2d.translate(v.cx, v.cy);
                    ctx2d.rotate(v.ang * RAD);
                    ctx2d.scale((v.s * v.fx * SW) / proxy.w, (v.s * SH) / proxy.h);
                    ctx2d.drawImage(proxy.src, -proxy.w / 2, -proxy.h / 2);
                    ctx2d.restore();

                    const { l, t, r, b } = box;
                    const w = r - l;
                    const h = b - t;
                    ctx2d.fillStyle = 'rgba(6,8,12,.62)';
                    ctx2d.beginPath();
                    ctx2d.rect(0, 0, VW, VH);
                    ctx2d.rect(l, t, w, h);
                    ctx2d.fill('evenodd');
                    ctx2d.lineWidth = 1;
                    ctx2d.strokeStyle = 'rgba(255,255,255,.92)';
                    ctx2d.strokeRect(l + 0.5, t + 0.5, w - 1, h - 1);

                    ctx2d.strokeStyle = '#fff';
                    ctx2d.lineWidth = 3;
                    const L = Math.min(18, w / 3, h / 3);
                    ctx2d.beginPath();
                    ctx2d.moveTo(l, t + L); ctx2d.lineTo(l, t); ctx2d.lineTo(l + L, t);
                    ctx2d.moveTo(r - L, t); ctx2d.lineTo(r, t); ctx2d.lineTo(r, t + L);
                    ctx2d.moveTo(r, b - L); ctx2d.lineTo(r, b); ctx2d.lineTo(r - L, b);
                    ctx2d.moveTo(l + L, b); ctx2d.lineTo(l, b); ctx2d.lineTo(l, b - L);
                    ctx2d.stroke();

                    const o = outDims();
                    info.textContent = `输出 ${o.w} × ${o.h} px`;
                    sOut.textContent = fine.toFixed(1).replace(/\.0$/, '') + '°';
                    slider.value = String(fine);
                }

                const pos = (e) => {
                    const r = cv.getBoundingClientRect();
                    return { x: e.clientX - r.left, y: e.clientY - r.top };
                };

                function hitHandle(x, y, type) {
                    const { l, t, r, b } = box;
                    const H = Math.min(type === 'mouse' ? 14 : 26, Math.min(r - l, b - t) / 3);
                    const wx = Math.abs(x - l) < H ? 'w' : Math.abs(x - r) < H ? 'e' : '';
                    const wy = Math.abs(y - t) < H ? 'n' : Math.abs(y - b) < H ? 's' : '';
                    const inX = x > l - H && x < r + H;
                    const inY = y > t - H && y < b + H;
                    if (wx && wy && inX && inY) return wy + wx;
                    if (wy && inX) return wy;
                    if (wx && inY) return wx;
                    return '';
                }

                function resizeBox(px, py) {
                    const b0 = gesture.b0;
                    const dx = px - gesture.x0;
                    const dy = py - gesture.y0;
                    const h = gesture.h;
                    const r0 = ratioVal();
                    let nb;
                    if (!r0) {
                        nb = { ...b0 };
                        if (h.includes('w')) nb.l = Math.min(Math.max(b0.l + dx, 6), b0.r - 40);
                        if (h.includes('e')) nb.r = Math.max(Math.min(b0.r + dx, VW - 6), b0.l + 40);
                        if (h.includes('n')) nb.t = Math.min(Math.max(b0.t + dy, 6), b0.b - 40);
                        if (h.includes('s')) nb.b = Math.max(Math.min(b0.b + dy, VH - 6), b0.t + 40);
                    } else {
                        const w0 = bw(b0);
                        const h0 = bh(b0);
                        const sx = h.includes('w') ? -1 : h.includes('e') ? 1 : 0;
                        const sy = h.includes('n') ? -1 : h.includes('s') ? 1 : 0;
                        let nw = w0 + sx * dx;
                        let nh = h0 + sy * dy;
                        if (sx && sy) { if (Math.abs(nw / w0 - 1) >= Math.abs(nh / h0 - 1)) nh = nw / r0; else nw = nh * r0; }
                        else if (sx) nh = nw / r0;
                        else nw = nh * r0;
                        const mcx = (b0.l + b0.r) / 2;
                        const mcy = (b0.t + b0.b) / 2;
                        nw = Math.max(40, Math.min(nw, VW - 12));
                        nh = nw / r0;
                        const l = sx < 0 ? b0.r - nw : sx > 0 ? b0.l : mcx - nw / 2;
                        const t = sy < 0 ? b0.b - nh : sy > 0 ? b0.t : mcy - nh / 2;
                        nb = { l, t, r: l + nw, b: t + nh };
                    }
                    if (!cover || boxCovered(nb, v)) {
                        box = nb;
                        fitV();
                    }
                }

                cv.addEventListener('pointerdown', (e) => {
                    if (busy) return;
                    e.preventDefault();
                    try { cv.setPointerCapture(e.pointerId); } catch {}
                    const p = pos(e);
                    ptrs.set(e.pointerId, { x: p.x, y: p.y });
                    if (ptrs.size === 1) {
                        const hh = hitHandle(p.x, p.y, e.pointerType);
                        gesture = hh ? { t: 'rs', h: hh, x0: p.x, y0: p.y, b0: { ...box } } : { t: 'pan', x: p.x, y: p.y };
                    } else if (ptrs.size === 2) {
                        const [a, b] = [...ptrs.values()];
                        gesture = { t: 'pz', d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
                    }
                    reqDraw();
                });

                cv.addEventListener('pointermove', (e) => {
                    const p = ptrs.get(e.pointerId);
                    const n = pos(e);
                    if (!p || !gesture) return;
                    p.x = n.x;
                    p.y = n.y;
                    if (gesture.t === 'pan' && ptrs.size === 1) {
                        v.cx += n.x - gesture.x;
                        v.cy += n.y - gesture.y;
                        gesture.x = n.x;
                        gesture.y = n.y;
                        fitV();
                    } else if (gesture.t === 'rs' && ptrs.size === 1) {
                        resizeBox(n.x, n.y);
                    } else if (gesture.t === 'pz' && ptrs.size === 2) {
                        const [a, b] = [...ptrs.values()];
                        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
                        const mx = (a.x + b.x) / 2;
                        const my = (a.y + b.y) / 2;
                        const lo = cover ? minScaleFor(box, v.ang) : 0.02;
                        const ns = Math.min(Math.max(v.s * (d / gesture.d), lo), Math.max(16, lo));
                        const k = ns / v.s;
                        v.cx = mx + (v.cx - mx) * k + (mx - gesture.mx);
                        v.cy = my + (v.cy - my) * k + (my - gesture.my);
                        v.s = ns;
                        fitV();
                        gesture.d = d;
                        gesture.mx = mx;
                        gesture.my = my;
                    }
                    reqDraw();
                });

                const endPtr = (e) => {
                    if (!ptrs.delete(e.pointerId)) return;
                    try { cv.releasePointerCapture(e.pointerId); } catch {}
                    if (ptrs.size === 1) {
                        const p = [...ptrs.values()][0];
                        gesture = { t: 'pan', x: p.x, y: p.y };
                    } else if (!ptrs.size) {
                        gesture = null;
                    }
                    reqDraw();
                };
                cv.addEventListener('pointerup', endPtr);
                cv.addEventListener('pointercancel', endPtr);
                cv.addEventListener('wheel', (e) => {
                    e.preventDefault();
                    if (busy) return;
                    const p = pos(e);
                    const lo = cover ? minScaleFor(box, v.ang) : 0.02;
                    const ns = Math.min(Math.max(v.s * Math.exp(-e.deltaY * 0.0015), lo), Math.max(16, lo));
                    const k = ns / v.s;
                    v.cx = p.x + (v.cx - p.x) * k;
                    v.cy = p.y + (v.cy - p.y) * k;
                    v.s = ns;
                    fitV();
                    reqDraw();
                }, { passive: false });

                slider.addEventListener('input', () => {
                    if (busy) return;
                    const nf = parseFloat(slider.value) || 0;
                    const deg = q90 * 90 + nf - v.ang;
                    const bx = (box.l + box.r) / 2;
                    const by = (box.t + box.b) / 2;
                    const a = deg * RAD;
                    const cs = Math.cos(a);
                    const sn = Math.sin(a);
                    const dx = v.cx - bx;
                    const dy = v.cy - by;
                    v = { ...v, ang: v.ang + deg, cx: bx + cs * dx - sn * dy, cy: by + sn * dx + cs * dy };
                    fine = nf;
                    fitV();
                    reqDraw();
                });

                const onKey = (e) => {
                    if (e.key === 'Escape') closeCrop({ cancelled: true });
                    else if (e.key === 'Enter') commitCrop();
                };

                function closeCrop(res) {
                    cancelAnimationFrame(raf);
                    window.removeEventListener('keydown', onKey, true);
                    proxy.close();
                    root.remove();
                    resolve(res);
                }

                async function commitCrop() {
                    if (busy) return;
                    busy = true;
                    okBtn.disabled = true;
                    okBtn.textContent = '处理中…';
                    try {
                        const a = initSnap.v;
                        const c0 = initSnap.box;
                        const changed = Math.abs(a.cx - v.cx) > 0.5 || Math.abs(a.cy - v.cy) > 0.5 ||
                            Math.abs(a.s - v.s) > 1e-4 || Math.abs(a.ang - v.ang) > 0.01 || a.fx !== v.fx ||
                            ['l', 't', 'r', 'b'].some((k) => Math.abs(c0[k] - box[k]) > 0.5);
                        if (!changed) return closeCrop({ keep: true });

                        const o = outDims();
                        const hole = !boxCovered(box, v);
                        let full = proxy;
                        if (PK < 0.999) {
                            try { full = await decodeImageSource(file, SW, SH); } catch { full = proxy; }
                        }
                        const c = createCanvas(o.w, o.h);
                        const x = c.getContext('2d');
                        x.imageSmoothingEnabled = true;
                        x.imageSmoothingQuality = 'high';
                        const sx = o.w / bw(box);
                        const sy = o.h / bh(box);
                        x.setTransform(sx, 0, 0, sy, -box.l * sx, -box.t * sy);
                        x.translate(v.cx, v.cy);
                        x.rotate(v.ang * RAD);
                        x.scale((v.s * v.fx * SW) / full.w, (v.s * SH) / full.h);
                        x.drawImage(full.src, -full.w / 2, -full.h / 2);
                        if (full !== proxy) full.close();

                        const thumb = await buildThumbnailBlob(c, o.w, o.h);
                        const { blob, fmt } = await encodeCanvasBlob(c, mode, hole);
                        releaseCanvas(c);
                        if (!blob) throw new Error('编码失败');
                        closeCrop({ blob, meta: { fmt, w: o.w, h: o.h, origSize: file.size, finalSize: blob.size }, thumb });
                    } catch {
                        busy = false;
                        okBtn.disabled = false;
                        okBtn.textContent = '完成';
                        closeCrop({ keep: true });
                    }
                }

                root.addEventListener('click', (e) => {
                    const el = e.target.closest('button');
                    if (!el || busy) return;
                    if (el.dataset.r) {
                        const val = el.dataset.r;
                        if (val === ratio && val !== 'free' && val !== 'orig' && Math.abs((parseFloat(val) || 1) - 1) > 1e-3) rflip = !rflip;
                        else { ratio = val; rflip = false; }
                        chipEls.forEach((c) => c.classList.toggle('on', c.dataset.r === ratio));
                        if (ratio !== 'free') {
                            box = boxForRatio();
                            fitV();
                        }
                        reqDraw();
                        return;
                    }
                    const act = el.dataset.a;
                    if (act === 'cancel') closeCrop({ cancelled: true });
                    else if (act === 'ok') commitCrop();
                    else if (act === 'rotL' || act === 'rotR') {
                        const deg = act === 'rotL' ? -90 : 90;
                        q90 += deg / 90;
                        const bx = (box.l + box.r) / 2;
                        const by = (box.t + box.b) / 2;
                        const a = deg * RAD;
                        const cs = Math.cos(a);
                        const sn = Math.sin(a);
                        const dx = v.cx - bx;
                        const dy = v.cy - by;
                        v = { ...v, ang: v.ang + deg, cx: bx + cs * dx - sn * dy, cy: by + sn * dx + cs * dy };
                        if (ratio === 'orig') box = boxForRatio();
                        fitV();
                        reqDraw();
                    } else if (act === 'flip') {
                        const bx = (box.l + box.r) / 2;
                        v = { ...v, cx: 2 * bx - v.cx, fx: -v.fx, ang: -v.ang };
                        q90 = -q90;
                        fine = -fine;
                        fitV();
                        reqDraw();
                    } else if (act === 'blank') {
                        cover = !cover;
                        el.classList.toggle('on', !cover);
                        if (cover) fitV();
                        reqDraw();
                    } else if (act === 'reset') {
                        fitAll();
                        chipEls.forEach((c, i) => c.classList.toggle('on', i === 0));
                        reqDraw();
                    }
                });

                window.addEventListener('keydown', onKey, true);
                layout(true);
                requestAnimationFrame(() => layout(false));
            });
        }

        // ---- 统一弹窗 UI（Shadow DOM 隔离，复用用户自定义美观样式） ----
        const MODAL_CSS = `
*{scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--mut,#888) 32%,transparent) transparent}
*::-webkit-scrollbar{width:5px;height:5px}
*::-webkit-scrollbar-track{background:transparent}
*::-webkit-scrollbar-thumb{border-radius:999px;background:color-mix(in srgb,var(--mut,#888) 30%,transparent)}
:host{all:initial}*{box-sizing:border-box;margin:0}button,input{font:inherit;color:inherit}button{cursor:pointer;border:0;background:none}
.ov{--sheet:#f1eaed;--card:#fbf9fa;--text:#2b282a;--acc:#4a4a4f;--accfg:#fff;--red:#d6454a;--field:color-mix(in srgb,var(--text) 7%,var(--card));--fs:color-mix(in srgb,var(--text) 7%,var(--sheet));--hair:color-mix(in srgb,var(--text) 10%,var(--card));--mut:color-mix(in srgb,var(--text) 52%,var(--card));--badge:color-mix(in srgb,var(--text) 12%,var(--card));--btn:linear-gradient(color-mix(in srgb,var(--acc) 86%,#fff),var(--acc));--shadow:0 6px 16px color-mix(in srgb,var(--acc) 30%,transparent);--sh:0 1px 3px color-mix(in srgb,var(--text) 9%,transparent);position:fixed;left:0;top:0;width:100vw;height:100dvh;z-index:99999;display:none;align-items:center;justify-content:center;background:rgba(15,18,24,.42);color:var(--text);font:14.5px/1.4 system-ui,-apple-system,"PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif;-webkit-tap-highlight-color:transparent}
.ov.open{display:flex}
.sheet{position:relative;width:min(540px,calc(100vw - 28px));height:min(82dvh,760px);overflow:hidden;display:flex;flex-direction:column;background:var(--sheet);border-radius:26px;box-shadow:0 18px 50px rgba(0,0,0,.26),0 0 0 1px var(--hair);animation:popIn .2s cubic-bezier(.2,.85,.25,1)}
@keyframes popIn{from{opacity:0;transform:scale(.95) translateY(8px)}}
.hd{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:14px 14px 8px}
.hl,.hr{display:flex;align-items:center;gap:6px;flex:none}
.ib{width:36px;height:36px;border-radius:50%;background:var(--card);box-shadow:var(--sh);display:grid;place-items:center;transition:transform .12s,opacity .15s}
.ib:active{transform:scale(.93)}.ib:disabled{opacity:.36;pointer-events:none}
.ttl{flex:1;min-width:0;text-align:center;line-height:1.28;padding:0 2px}
.ttl b{display:block;font-size:17px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ttl small{display:block;color:var(--mut);font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.seg{position:relative;flex:none;display:grid;grid-template-columns:repeat(4,1fr);margin:2px 16px 8px;padding:4px;border-radius:999px;background:var(--fs)}
.seg::before{content:"";position:absolute;top:4px;bottom:4px;left:4px;width:calc((100% - 8px)/4);border-radius:999px;background:var(--card);box-shadow:var(--sh);transform:translateX(calc(var(--i,0)*100%));transition:transform .26s cubic-bezier(.3,.8,.3,1)}
.seg button{position:relative;height:34px;color:var(--mut);font-size:13.5px;font-weight:600;transition:color .2s;white-space:nowrap}.seg button.on{color:var(--text)}
.seg.mini{margin:0;width:142px;background:var(--field);grid-template-columns:repeat(2,1fr)}.seg.mini::before{width:calc((100% - 8px)/2);background:var(--sheet)}.seg.mini button{height:30px;font-size:13px}
.pane{display:none;flex:1;min-height:0;flex-direction:column;gap:10px;padding:2px 16px 16px;overflow-y:auto;overscroll-behavior:contain}
.pane.on{display:flex}#p-main{overflow:hidden}
.card{flex:none;background:var(--card);border-radius:22px;padding:15px;display:flex;flex-direction:column;gap:11px;box-shadow:var(--sh)}
h3{font-size:15px;font-weight:700}
.inp{width:100%;height:38px;border-radius:999px;padding:0 16px;background:var(--field);outline:none;border:1.5px solid transparent;font-size:13.5px}
.inp:focus{border-color:var(--acc)}::placeholder{color:var(--mut);opacity:.9}
.sf{position:relative;flex:1}.sf svg{position:absolute;left:13px;top:50%;margin-top:-8px;color:var(--mut);pointer-events:none}.sf .inp{padding-left:36px;background:var(--fs)}
.src-bar{flex:none;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}.src-bar::-webkit-scrollbar{display:none}
.src-pill{flex:none;height:30px;padding:0 12px;border-radius:999px;background:var(--fs);color:var(--mut);font-size:12.5px;font-weight:600;display:inline-flex;align-items:center;gap:5px}
.src-pill b{font-size:11px;padding:0 6px;border-radius:999px;background:var(--badge)}
.src-pill.on{background:var(--acc);color:var(--accfg)}.src-pill.on b{background:rgba(255,255,255,.22)}
.tools{flex:none;display:flex;gap:8px;align-items:center}
.chips{flex:none;display:flex;align-items:center;gap:6px;overflow-x:auto;scrollbar-width:none}.chips::-webkit-scrollbar{display:none}
.chips button{flex:none;height:28px;padding:0 12px;border-radius:999px;color:var(--mut);font-size:12.5px;font-weight:600;background:var(--fs)}
.chips button i{font-style:normal;opacity:.75;margin-left:3px}.chips button.on{background:var(--acc);color:var(--accfg)}
.list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:10px;padding-bottom:4px}
.it{position:relative;background:var(--card);border-radius:20px;padding:12px;display:flex;flex-direction:column;gap:9px;box-shadow:var(--sh);border:1.5px solid transparent;contain:layout style}
.it.on{border-color:var(--acc)}
.it-top{display:flex;gap:11px;align-items:flex-start}
.pv{width:72px;height:72px;flex:none;border-radius:15px;background:var(--field);overflow:hidden;position:relative;display:grid;place-items:center;cursor:zoom-in;border:1px solid var(--hair)}
.pv img{width:100%;height:100%;object-fit:cover;display:block}.pv svg{display:none;color:var(--mut);opacity:.45}
.mid{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.nm{font-weight:700;font-size:14px;line-height:1.3;display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.sub{font-size:11.5px;color:var(--mut);font-family:ui-monospace,Menlo,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tag{font-size:10.5px;font-weight:600;color:var(--mut);background:var(--badge);padding:2px 7px;border-radius:999px;white-space:nowrap}
.tag.cur{background:var(--acc);color:var(--accfg)}
.acts{display:flex;gap:7px;flex-wrap:wrap}
.sb{height:32px;padding:0 11px;border-radius:999px;background:var(--field);font-size:12.5px;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:5px;flex:1;white-space:nowrap;transition:transform .1s}
.sb:active{transform:scale(.97)}.sb.pri{background:var(--btn);color:var(--accfg);box-shadow:var(--shadow)}.sb.dg{color:var(--red)}
.btn{height:42px;padding:0 20px;border-radius:999px;background:var(--btn);color:var(--accfg);font-size:14px;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:7px;box-shadow:var(--shadow)}
.btn:disabled{opacity:.45;pointer-events:none}.btn.wide{width:100%}.btn.ghost{background:var(--field);color:var(--text);box-shadow:none;flex:1}.btn.nuke{background:transparent;border:1.5px solid var(--red);color:var(--red);box-shadow:none}
.row{display:flex;align-items:center;justify-content:space-between;gap:10px}
.hint{color:var(--mut);font-size:12.5px;line-height:1.55}
.stat{font-size:13px;color:var(--mut);background:var(--field);padding:10px 14px;border-radius:14px;font-family:ui-monospace,Menlo,monospace;display:flex;justify-content:space-between}
.empty{display:flex;flex-direction:column;align-items:center;gap:8px;color:var(--mut);padding:40px 16px;text-align:center;background:var(--card);border-radius:22px}
.opt-list{display:flex;flex-direction:column;gap:8px}
.opt-item{display:flex;align-items:center;justify-content:space-between;padding:11px 15px;border-radius:16px;background:var(--field);font-size:14px;font-weight:600;border:1.5px solid transparent}
.opt-item.on{border-color:var(--acc);background:color-mix(in srgb,var(--acc) 10%,var(--card))}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.tl{display:flex;flex-direction:column;gap:5px;padding:7px;border-radius:14px;background:var(--field);font-size:12px;font-weight:600;box-shadow:inset 0 0 0 2px transparent}
.tl.on{box-shadow:inset 0 0 0 2px var(--acc)}.tl i{display:block;height:24px;border-radius:8px;box-shadow:0 0 0 1px var(--hair)}
.picks{display:grid;grid-template-columns:1fr 1fr;gap:9px}
.cp{display:flex;align-items:center;gap:9px;padding:7px 11px 7px 7px;border-radius:999px;background:var(--field);cursor:pointer}
.cp input{-webkit-appearance:none;appearance:none;flex:none;width:30px;height:30px;padding:0;border:0;border-radius:50%;background:none;cursor:pointer}
.cp input::-webkit-color-swatch-wrapper{padding:0}.cp input::-webkit-color-swatch{border:0;border-radius:50%}
.cp b{display:block;font-size:13px;line-height:1.2}.cp code{font:11px ui-monospace,Menlo,monospace;color:var(--mut)}
.av-box{position:relative}
.av-pop{position:absolute;right:0;top:32px;z-index:10;background:var(--card);border:1px solid var(--hair);border-radius:14px;padding:5px;box-shadow:0 8px 24px rgba(0,0,0,.22);display:none;flex-direction:column;gap:4px;min-width:124px}
.av-pop.on{display:flex}
.av-pop button{padding:6px 10px;border-radius:9px;font-size:12.5px;text-align:left;font-weight:600;background:var(--field)}.av-pop button:hover{background:var(--acc);color:var(--accfg)}
.ps-row{display:flex;align-items:center;gap:8px;padding:10px 13px;border-radius:16px;background:var(--field)}
.ps-row b{flex:1;font-size:13.5px;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lb{position:absolute;inset:0;z-index:20;background:rgba(12,14,20,.9);backdrop-filter:blur(6px);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;gap:12px;cursor:zoom-out}
.lb img{max-width:100%;max-height:calc(100% - 48px);border-radius:14px;object-fit:contain}
.lb button{padding:7px 18px;border-radius:999px;background:rgba(255,255,255,.18);color:#fff;font-size:13px;border:1px solid rgba(255,255,255,.28)}
.cr{position:absolute;inset:0;z-index:25;display:flex;flex-direction:column;background:#0d0f13;color:#e9ecf2}
.cr-hd{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px 6px}
.cr-hd b{font-size:15px;font-weight:700}
.cr-x{width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.09);color:#fff;display:grid;place-items:center}
.cr-ok{height:38px;padding:0 22px;border-radius:999px;background:var(--btn);color:var(--accfg);font-weight:700;font-size:14px}
.cr-ok:disabled{opacity:.6}
.cr-stage{position:relative;flex:1;min-height:140px;touch-action:none}
.cr-stage canvas{position:absolute;left:0;top:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab}
.cr-pn{flex:none;display:flex;flex-direction:column;gap:9px;padding:8px 14px 16px}
.cr-chips,.cr-tools{display:flex;align-items:center;gap:6px;overflow-x:auto;scrollbar-width:none}.cr-chips::-webkit-scrollbar,.cr-tools::-webkit-scrollbar{display:none}
.cr-chips button,.cr-tools button{flex:none;height:32px;padding:0 13px;border-radius:999px;background:rgba(255,255,255,.09);color:#cfd4de;font-size:12.5px;font-weight:600;white-space:nowrap}
.cr-chips button.on,.cr-tools button.on{background:#f2f4f8;color:#14161b}
.cr-tools .sp{flex:1;min-width:2px}
.cr-rot{display:flex;align-items:center;gap:10px;font-size:12px;color:#97a0af}
.cr-rot input{flex:1;accent-color:var(--acc);height:24px}
.cr-rot output{min-width:44px;text-align:right}
.cr-info{font-size:11.5px;color:#7f8897;text-align:center}
.toast{position:absolute;top:14px;left:50%;transform:translate(-50%,-16px);opacity:0;pointer-events:none;max-width:88%;padding:9px 16px;border-radius:999px;background:#262325;color:#fff;font-size:13.5px;text-align:center;transition:.22s;z-index:30}
.toast.show{opacity:1;transform:translate(-50%,0)}.toast.err{background:#c93a3f}
`;

        const UI_STORE = {
            palKey: 'lmmw_swap_palette_v1',
            darkKey: 'lmmw_swap_dark_v1',
            optKey: 'lmmw_swap_opt_v1',
        };
        let palState = readJsonLS(UI_STORE.palKey, {});
        let isDark = localStorage.getItem(UI_STORE.darkKey)
            ? localStorage.getItem(UI_STORE.darkKey) === 'dark'
            : Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
        let optMode = localStorage.getItem(UI_STORE.optKey) || 'smart';
        if (!OPT_MODES.some((m) => m.id === optMode)) optMode = 'smart';

        const getPreset = (id) => PALETTES.find((p) => p.id === id) || PALETTES[0];
        const getModeKey = () => (isDark ? 'd' : 'l');
        const getPalColors = () => (palState.preset === 'custom' && palState.custom ? palState.custom[getModeKey()] : getPreset(palState.preset)[getModeKey()]);

        let swapModal = null;
        let sourceTab = 'all';
        let statusTab = 'all';
        let modalQuery = '';

        function syncModalViewport() {
            if (!swapModal || !swapModal.ov.classList.contains('open')) return;
            const vv = window.visualViewport;
            const vw = Math.round(vv ? vv.width : window.innerWidth);
            const vh = Math.round(vv ? vv.height : window.innerHeight);
            const ox = Math.round(vv ? vv.offsetLeft : 0);
            const oy = Math.round(vv ? vv.offsetTop : 0);
            const padX = vw >= 640 ? 24 : 14;
            const padY = Math.max(20, Math.round(vh * 0.08));
            Object.assign(swapModal.ov.style, { left: ox + 'px', top: oy + 'px', width: vw + 'px', height: vh + 'px' });
            Object.assign(swapModal.sheet.style, {
                width: Math.min(540, Math.max(280, vw - padX * 2)) + 'px',
                height: Math.min(760, Math.max(360, vh - padY * 2)) + 'px',
            });
        }

        function paintModalTheme() {
            if (!swapModal) return;
            const c = getPalColors();
            const st = swapModal.ov.style;
            ['sheet', 'card', 'text', 'acc'].forEach((k, i) => st.setProperty('--' + k, c[i]));
            st.setProperty('--accfg', hexLum(c[3]) > 0.55 ? '#27232a' : '#fff');
            st.colorScheme = hexLum(c[0]) < 0.5 ? 'dark' : 'light';
            swapModal.themeBtn.innerHTML = isDark ? ICONS.sun : ICONS.moon;
        }

        function renderLookTab() {
            if (!swapModal) return;
            swapModal.modeSeg.style.setProperty('--i', isDark ? 1 : 0);
            swapModal.modeSeg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', (b.dataset.m === 'd') === isDark));
            const cur = palState.preset === 'custom' && palState.custom;
            const src = cur || getPreset(palState.preset);
            const sel = palState.preset || 'rose';
            swapModal.tiles.innerHTML = [...PALETTES, { id: 'custom', name: '自定义', l: src.l, d: src.d }]
                .map((p) => {
                    const [s, c, , a] = p[getModeKey()];
                    return `<button class="tl${p.id === sel ? ' on' : ''}" data-id="${p.id}"><i style="background:linear-gradient(90deg,${s} 0 34%,${c} 34% 67%,${a} 67%)"></i>${p.name}</button>`;
                })
                .join('');
            const c = getPalColors();
            swapModal.picks.forEach((inp, i) => {
                inp.value = c[i];
                inp.parentNode.querySelector('code').textContent = c[i];
            });
            swapModal.palReset.disabled = palState.preset !== 'custom';
            swapModal.optList.innerHTML = OPT_MODES.map(
                (m) => `<button class="opt-item${optMode === m.id ? ' on' : ''}" data-opt="${m.id}"><span>${m.name}</span>${optMode === m.id ? '<span>✓</span>' : ''}</button>`
            ).join('');
        }

        async function exportSwapPack(toast) {
            const scopeKey = getActiveScopeKey();
            const map = await swapDb.getMap(scopeKey);
            const entries = Object.entries(map);
            if (!entries.length) return toast('当前暂无可导出的替换项', true);

            const metas = await swapDb.getMetas(entries.filter(([, e]) => e.k === 'blob').map(([, e]) => e.id));
            const items = [];
            const blobs = [];
            for (const [url, e] of entries) {
                if (e.k === 'avatar') items.push({ url, kind: 'avatar', role: e.role });
                else if (e.k === 'link') items.push({ url, kind: 'link', link: e.url });
                else if (e.k === 'blob') {
                    const b = await swapDb.getBlob(e.id);
                    const m = metas.get(e.id) || {};
                    if (isBlobLike(b)) {
                        items.push({ url, kind: 'blob', size: b.size, type: b.type || m.type || 'image/webp', meta: { fmt: m.fmt || 'PACK', origSize: m.orig || b.size } });
                        blobs.push(b);
                    }
                }
            }
            const enc = new TextEncoder();
            const hb = enc.encode(JSON.stringify({ v: 1, items }));
            const head = new Uint8Array(12);
            head.set(enc.encode(PACK_MAGIC));
            new DataView(head.buffer).setUint32(8, hb.length, true);
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([head, hb, ...blobs], { type: 'application/octet-stream' }));
            a.download = `lmmw-img-${new Date().toISOString().slice(0, 10)}.lmmwpack`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 60000);
            toast(`已导出换图包 (${items.length} 项)`);
        }

        async function importSwapPack(file, toast, refresh) {
            try {
                const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
                if (head.length < 12 || String.fromCharCode(...head.slice(0, 8)) !== PACK_MAGIC) {
                    return toast('无效的换图包文件', true);
                }
                const hl = new DataView(head.buffer).getUint32(8, true);
                const meta = JSON.parse(await file.slice(12, 12 + hl).text());
                const add = {};
                let off = 12 + hl;
                let ok = 0;
                for (const it of meta.items || []) {
                    if (it.kind === 'avatar') { add[it.url] = { k: 'avatar', role: it.role }; ok++; }
                    else if (it.kind === 'link') { add[it.url] = { k: 'link', url: it.link }; ok++; }
                    else if (it.kind === 'blob') {
                        const blob = file.slice(off, off + it.size, it.type || 'image/webp');
                        off += it.size;
                        if (blob.size !== it.size) continue;
                        const m = it.meta || {};
                        add[it.url] = { k: 'blob', id: await swapDb.putBlob(blob, { fmt: m.fmt || 'PACK', origSize: m.origSize || blob.size }, null) };
                        ok++;
                    }
                }
                await swapDb.editMap(getActiveScopeKey(), (d) => Object.assign(d, add));
                await syncAllImageOverrides();
                toast(`已导入 ${ok} 项换图配置`);
                refresh();
            } catch {
                toast('换图包解析失败', true);
            }
        }

        async function openUniversalImgSwapModal() {
            if (!pluginSettings.imgSwapEnabled) return;
            if (swapModal && swapModal.host && swapModal.host.isConnected) {
                swapModal.ov.classList.add('open');
                syncModalViewport();
                requestAnimationFrame(syncModalViewport);
                await syncAllImageOverrides();
                await swapModal.refreshAll();
                return;
            }
            if (swapModal?.host) {
                try { swapModal.host.remove(); } catch {}
                swapModal = null;
            }

            const host = document.createElement('div');
            host.setAttribute(SWAP_TAG, '1');
            const root = host.attachShadow({ mode: 'open' });
            root.innerHTML =
                `<style>${MODAL_CSS}</style>` +
                `<div class="ov"><div class="sheet">` +
                    `<div class="hd">` +
                        `<div class="hl"><button class="ib" id="themeBtn" title="切换深浅色">${ICONS.moon}</button><button class="ib" id="refreshBtn" title="重新扫描">${ICONS.refresh}</button></div>` +
                        `<div class="ttl"><b>一键换图</b><small id="subTtl">扫描中…</small></div>` +
                        `<div class="hr"><button class="ib" id="resetAllBtn" title="清空当前全部替换">${ICONS.reset}</button><button class="ib" id="closeBtn" title="关闭">${ICONS.x}</button></div>` +
                    `</div>` +
                    `<div class="seg" id="seg"><button data-t="main" class="on">全部图库</button><button data-t="presets">预设方案</button><button data-t="storage">备份/清理</button><button data-t="look">外观设置</button></div>` +
                    `<div class="pane on" id="p-main">` +
                        `<div class="src-bar" id="srcBar"></div>` +
                        `<div class="tools"><div class="sf">${ICONS.search}<input class="inp" id="qInp" placeholder="搜索部位、正则、脚本或链接…" autocomplete="off"></div></div>` +
                        `<div class="chips" id="chips"><button data-f="all" class="on">全部<i>0</i></button><button data-f="replaced">已替换<i>0</i></button><button data-f="unreplaced">未替换<i>0</i></button></div>` +
                        `<div class="list" id="list"></div>` +
                    `</div>` +
                    `<div class="pane" id="p-presets"><section class="card"><h3>换图预设方案</h3><p class="hint">保存当前主题、正则与脚本的整套图片替换组合，一键切换不同视觉方案。</p><button class="btn wide" id="addPresetBtn">+ 保存当前配置为新预设</button><div id="presetList" style="display:flex;flex-direction:column;gap:8px"></div></section></div>` +
                    `<div class="pane" id="p-storage"><section class="card"><h3>换图包导出 / 导入</h3><p class="hint">打包所有本地替换图、外链与头像绑定为单个 .lmmwpack 文件，方便迁移分享。</p><div class="row"><button class="btn ghost" id="expPackBtn">${ICONS.up}导出换图包</button><button class="btn ghost" id="impPackBtn">${ICONS.down}导入换图包</button></div><input type="file" id="packFile" accept=".lmmwpack" hidden></section><section class="card" id="storageCard"></section></div>` +
                    `<div class="pane" id="p-look"><section class="card"><h3>图片压缩优化</h3><div class="opt-list" id="optList"></div></section><section class="card"><div class="row"><h3>配色方案</h3><div class="seg mini" id="modeSeg"><button data-m="l">浅色</button><button data-m="d">深色</button></div></div><div class="tiles" id="tiles"></div></section><section class="card"><div class="row"><h3>自定义颜色</h3><button class="sb" style="flex:none;padding:0 12px" id="palReset">放弃自定义</button></div><div class="picks" id="picks">${PICK_LABELS.map((n, i) => `<label class="cp"><input type="color" data-i="${i}"><div><b>${n}</b><code></code></div></label>`).join('')}</div></section></div>` +
                    `<input type="file" id="imgFile" accept="image/*" hidden><div class="toast" id="toast"></div>` +
                `</div></div>`;

            const $id = (id) => root.getElementById(id);
            swapModal = {
                host,
                ov: root.querySelector('.ov'),
                sheet: root.querySelector('.sheet'),
                toastEl: $id('toast'),
                seg: $id('seg'),
                themeBtn: $id('themeBtn'),
                subTtl: $id('subTtl'),
                srcBar: $id('srcBar'),
                qInp: $id('qInp'),
                chips: root.querySelectorAll('#chips [data-f]'),
                resetAllBtn: $id('resetAllBtn'),
                list: $id('list'),
                presetList: $id('presetList'),
                storageCard: $id('storageCard'),
                optList: $id('optList'),
                modeSeg: $id('modeSeg'),
                tiles: $id('tiles'),
                picks: root.querySelectorAll('#picks input'),
                palReset: $id('palReset'),
                imgFile: $id('imgFile'),
                packFile: $id('packFile'),
                refreshAll: null,
            };
            document.body.appendChild(host);
            paintModalTheme();
            renderLookTab();

            let toastTimer = 0;
            const toast = (msg, isErr = false) => {
                swapModal.toastEl.textContent = msg;
                swapModal.toastEl.className = 'toast show' + (isErr ? ' err' : '');
                clearTimeout(toastTimer);
                toastTimer = setTimeout(() => swapModal.toastEl.classList.remove('show'), 2400);
            };

            const TABS = ['main', 'presets', 'storage', 'look'];
            const switchTab = (t) => {
                swapModal.seg.style.setProperty('--i', TABS.indexOf(t));
                swapModal.seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
                root.querySelectorAll('.pane').forEach((p) => p.classList.toggle('on', p.id === 'p-' + t));
                if (t === 'presets') renderPresetsTab();
                if (t === 'storage') renderStorageTab();
                if (t === 'look') renderLookTab();
            };

            let allImages = [];
            let curOverrides = {};
            let curMetas = new Map();
            let thumbObserver = null;

            const SRC_LABELS = { theme: '主题', regex: '正则', script: '脚本' };

            function renderGalleryList() {
                const bySrc = sourceTab === 'all' ? allImages : allImages.filter((it) => it.sources.has(sourceTab));
                const repCnt = bySrc.filter((i) => curOverrides[i.url] !== undefined).length;
                const counts = { all: bySrc.length, replaced: repCnt, unreplaced: bySrc.length - repCnt };
                swapModal.chips.forEach((c) => {
                    c.classList.toggle('on', c.dataset.f === statusTab);
                    c.querySelector('i').textContent = counts[c.dataset.f];
                });
                swapModal.resetAllBtn.disabled = Object.keys(curOverrides).length === 0;

                const q = modalQuery.trim().toLowerCase();
                const shown = bySrc.filter((item) => {
                    const isOv = curOverrides[item.url] !== undefined;
                    if (statusTab === 'replaced' && !isOv) return false;
                    if (statusTab === 'unreplaced' && isOv) return false;
                    if (q && !`${item.label} ${item.sub} ${item.detailNames.join(' ')} ${item.url}`.toLowerCase().includes(q)) return false;
                    return true;
                });

                if (!shown.length) {
                    swapModal.list.innerHTML = `<div class="empty"><span>当前筛选下暂无图片</span><small>可切换上方「全部 / 主题 / 正则 / 脚本」标签</small></div>`;
                    return;
                }

                swapModal.list.innerHTML = shown
                    .map((item) => {
                        const u = item.url;
                        const ov = curOverrides[u];
                        const isOv = ov !== undefined;
                        const bind = ov?.k === 'avatar' ? ov : null;
                        const tid = ov?.k === 'blob' ? ov.id : '';
                        const pvSrc = tid ? '' : bind ? (resolveBoundAvatar(bind.role) || '') : ov?.k === 'link' ? ov.url : u;
                        const meta = tid ? curMetas.get(tid) : null;

                        let desc = u;
                        if (bind) desc = `实时绑定 ${bind.role} 头像`;
                        else if (ov?.k === 'link') desc = `[外链] ${ov.url}`;
                        else if (meta) desc = `[${meta.fmt || '图片'}${meta.w ? ` · ${meta.w}×${meta.h}` : ''} · ${fmtBytes(meta.size)}] 原 ${fmtBytes(meta.orig)}`;
                        else if (tid) desc = '[本地图片]';

                        const srcTags = item.sourceList.map((s) => `<span class="tag">${SRC_LABELS[s] || s}</span>`).join('');
                        return (
                            `<div class="it${isOv ? ' on' : ''}" data-u="${escapeHtml(u)}">` +
                                `<div class="it-top">` +
                                    `<div class="pv" data-act="zoom" data-src="${escapeHtml(pvSrc)}"${tid ? ` data-zid="${escapeHtml(tid)}"` : ''} title="点击查看大图">` +
                                        `<img decoding="async"${tid ? ` data-tid="${escapeHtml(tid)}"` : ` loading="lazy" src="${escapeHtml(pvSrc)}"`} onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='block'">${ICONS.img}` +
                                    `</div>` +
                                    `<div class="mid">` +
                                        `<div class="nm">` +
                                            `<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(item.label)}</span>` +
                                            srcTags +
                                            (isOv ? `<span class="tag cur">${bind ? `跟随 ${bind.role}` : '已替换'}</span>` : '') +
                                            `<div class="av-box">` +
                                                `<button class="sb" style="flex:none;height:26px;padding:0 8px" data-act="avMenu" title="绑定角色或用户头像">${ICONS.user}</button>` +
                                                `<div class="av-pop"><button data-act="bindAv" data-role="user">跟随 user 头像</button><button data-act="bindAv" data-role="char">跟随 char 头像</button></div>` +
                                            `</div>` +
                                        `</div>` +
                                        `<div class="sub" title="${escapeHtml(item.sub)}">${escapeHtml(item.sub)}</div>` +
                                        `<div class="sub" title="${escapeHtml(u)}">${escapeHtml(desc)}</div>` +
                                    `</div>` +
                                `</div>` +
                                `<div class="acts">` +
                                    (isOv ? `<button class="sb dg" data-act="reset">${ICONS.reset}重置</button>` : '') +
                                    (tid ? `<button class="sb" data-act="crop">${ICONS.crop}裁剪</button>` : '') +
                                    `<button class="sb" data-act="url">${ICONS.link}链接</button>` +
                                    `<button class="sb pri" data-act="pick">${ICONS.img}${isOv ? '换图' : '选图'}</button>` +
                                `</div>` +
                            `</div>`
                        );
                    })
                    .join('');

                thumbObserver?.disconnect();
                thumbObserver = null;
                const lazyImgs = swapModal.list.querySelectorAll('img[data-tid]');
                if (lazyImgs.length) {
                    thumbObserver = new IntersectionObserver(
                        (entries) => {
                            entries.forEach((en) => {
                                if (!en.isIntersecting) return;
                                const im = en.target;
                                thumbObserver.unobserve(im);
                                resolveThumbUrl(im.dataset.tid).then((u) => { if (u && im.isConnected) im.src = u; }).catch(() => {});
                            });
                        },
                        { root: swapModal.list, rootMargin: '240px' }
                    );
                    lazyImgs.forEach((im) => thumbObserver.observe(im));
                }
            }

            async function renderPresetsTab() {
                const scopeKey = getActiveScopeKey();
                const list = await swapDb.getPresets(scopeKey);
                swapModal.presetList.innerHTML = list.length
                    ? list
                          .map(
                              (p, i) =>
                                  `<div class="ps-row"><b data-p-apply="${i}">${escapeHtml(p.name)} (${Object.keys(p.items || {}).length} 项)</b>` +
                                  `<button class="sb" style="flex:none;padding:0 10px" data-p-ren="${i}">${ICONS.edit}</button>` +
                                  `<button class="sb dg" style="flex:none;padding:0 10px" data-p-del="${i}">${ICONS.trash}</button></div>`
                          )
                          .join('')
                    : `<div class="hint" style="text-align:center;padding:8px">暂无已保存预设</div>`;
            }

            async function renderStorageTab() {
                const { maps, metas } = await swapDb.stats();
                const scopeKey = getActiveScopeKey();
                const cur = maps.get(scopeKey) || {};
                const activeSet = new Set(allImages.map((i) => i.url));
                const deadKeys = Object.keys(cur).filter((k) => !activeSet.has(k));
                const sizeOf = (ids) => {
                    let n = 0;
                    ids.forEach((id) => { n += metas.get(id)?.size || 0; });
                    return n;
                };
                const totalBytes = sizeOf(new Set(metas.keys()));

                swapModal.storageCard.innerHTML =
                    `<h3>空间统计与清理</h3>` +
                    `<div class="stat"><span>独立图片存储 (${metas.size} 张)</span><span>${fmtBytes(totalBytes)}</span></div>` +
                    `<div class="stat"><span>当前失效缓存 (${deadKeys.length} 项)</span><span>${Object.keys(cur).length} 项替换</span></div>` +
                    `<p class="hint">相同图片内容寻址去重存储，多个槽位与预设共用同一份数据。</p>` +
                    `<button class="btn wide" id="cleanZBtn" ${deadKeys.length ? '' : 'disabled'}>一键清理失效缓存</button>` +
                    `<button class="btn nuke wide" id="nukeDbBtn">清空全部换图数据库</button>`;

                $id('cleanZBtn').onclick = async () => {
                    await swapDb.editMap(scopeKey, (m) => { deadKeys.forEach((k) => delete m[k]); });
                    toast('已清理失效缓存');
                    renderStorageTab();
                    await refreshAll();
                };
                $id('nukeDbBtn').onclick = async () => {
                    if (!(await ltmConfirm('确定清空全部换图数据与预设？'))) return;
                    await swapDb.clearAll();
                    clearThumbUrls();
                    pruneBlobUrls(new Set());
                    applyAllOverridesToPage({});
                    toast('数据库已清空');
                    await refreshAll();
                    renderStorageTab();
                };
            }

            async function refreshAll() {
                const scopeKey = getActiveScopeKey();
                curOverrides = await swapDb.getMap(scopeKey);
                curMetas = await swapDb.getMetas(Object.values(curOverrides).filter((e) => e?.k === 'blob').map((e) => e.id));
                allImages = scanAllGalleryImages();

                for (const u of Object.keys(curOverrides)) {
                    if (!allImages.some((it) => it.url === u)) {
                        allImages.push({
                            url: u,
                            label: '已替换项',
                            sub: '当前未在活动规则中匹配',
                            sources: new Set(['theme']),
                            sourceList: ['theme'],
                            detailNames: [],
                        });
                    }
                }

                allImages.sort((a, b) => (curOverrides[b.url] !== undefined) - (curOverrides[a.url] !== undefined));

                const cAll = allImages.length;
                const cTheme = allImages.filter((i) => i.sources.has('theme')).length;
                const cRegex = allImages.filter((i) => i.sources.has('regex')).length;
                const cScript = allImages.filter((i) => i.sources.has('script')).length;
                const repCnt = allImages.filter((i) => curOverrides[i.url] !== undefined).length;

                swapModal.srcBar.innerHTML = [
                    ['all', '全部', cAll],
                    ['theme', '主题', cTheme],
                    ['regex', '正则', cRegex],
                    ['script', '脚本', cScript],
                ]
                    .map(([id, lb, cnt]) => `<button class="src-pill${sourceTab === id ? ' on' : ''}" data-src="${id}">${lb}<b>${cnt}</b></button>`)
                    .join('');

                swapModal.subTtl.textContent = `主题 ${cTheme} · 正则 ${cRegex} · 脚本 ${cScript} · 已换 ${repCnt}`;
                renderGalleryList();

                const curTab = swapModal.seg.querySelector('button.on')?.dataset.t;
                if (curTab === 'presets') renderPresetsTab();
                else if (curTab === 'storage') renderStorageTab();
            }

            swapModal.refreshAll = refreshAll;

            async function saveBlobForUrl(targetUrl, processed) {
                try {
                    toast('正在保存…');
                    const r = isBlobLike(processed) ? await processUploadBlob(processed, optMode) : processed;
                    await swapDb.commitImage(getActiveScopeKey(), targetUrl, r.blob, r.meta, r.thumb);
                    await syncAllImageOverrides();
                    toast(`已保存 (${r.meta.fmt} · ${fmtBytes(r.meta.finalSize)})`);
                    await refreshAll();
                } catch (err) {
                    toast('保存失败：' + (err?.message || err), true);
                }
            }

            let pickTargetUrl = '';
            swapModal.list.onclick = async (e) => {
                if (!e.target.closest('.av-box')) {
                    swapModal.list.querySelectorAll('.av-pop.on').forEach((p) => p.classList.remove('on'));
                }
                const actEl = e.target.closest('[data-act]');
                if (!actEl) return;
                const act = actEl.dataset.act;

                if (act === 'zoom') {
                    let src = actEl.dataset.src;
                    let tmp = '';
                    if (actEl.dataset.zid) {
                        const b = await swapDb.getBlob(actEl.dataset.zid);
                        if (isBlobLike(b)) src = tmp = URL.createObjectURL(b);
                    }
                    if (!src) return;
                    swapModal.sheet.querySelector('.lb')?.remove();
                    const lb = document.createElement('div');
                    lb.className = 'lb';
                    lb.innerHTML = `<img src="${escapeHtml(src)}"><button>关闭预览</button>`;
                    lb.onclick = () => { lb.remove(); if (tmp) URL.revokeObjectURL(tmp); };
                    swapModal.sheet.appendChild(lb);
                    return;
                }

                const u = actEl.closest('.it')?.dataset.u;
                if (!u) return;

                if (act === 'avMenu') {
                    const pop = actEl.nextElementSibling;
                    const opening = !pop.classList.contains('on');
                    swapModal.list.querySelectorAll('.av-pop.on').forEach((p) => p.classList.remove('on'));
                    if (opening) pop.classList.add('on');
                } else if (act === 'bindAv') {
                    const role = actEl.dataset.role;
                    try {
                        detectLiveAvatar(role);
                        await swapDb.editMap(getActiveScopeKey(), (d) => { d[u] = { k: 'avatar', role }; });
                        await syncAllImageOverrides();
                        toast(`已绑定 ${role} 头像`);
                        await refreshAll();
                    } catch (err) {
                        toast(err.message, true);
                    }
                } else if (act === 'pick') {
                    pickTargetUrl = u;
                    swapModal.imgFile.click();
                } else if (act === 'url') {
                    const nu = await ltmPrompt('输入新的图片直链 (https://...)：', curOverrides[u]?.k === 'link' ? curOverrides[u].url : '');
                    if (nu && nu.trim()) {
                        await swapDb.editMap(getActiveScopeKey(), (d) => { d[u] = { k: 'link', url: nu.trim() }; });
                        await syncAllImageOverrides();
                        toast('已替换为外链');
                        await refreshAll();
                    }
                } else if (act === 'crop') {
                    const e0 = curOverrides[u];
                    if (e0?.k !== 'blob') return;
                    const existing = await swapDb.getBlob(e0.id);
                    if (!isBlobLike(existing)) return;
                    const res = await openCanvasCropper(swapModal.sheet, existing, optMode);
                    if (res.cancelled) return;
                    if (res.keep) return toast('未做修改');
                    await saveBlobForUrl(u, res);
                } else if (act === 'reset') {
                    await swapDb.editMap(getActiveScopeKey(), (d) => { delete d[u]; });
                    await syncAllImageOverrides();
                    toast('已恢复原图');
                    await refreshAll();
                }
            };

            swapModal.imgFile.onchange = async () => {
                const f = swapModal.imgFile.files?.[0];
                swapModal.imgFile.value = '';
                if (!f) return;
                const target = pickTargetUrl;
                const res = await openCanvasCropper(swapModal.sheet, f, optMode);
                if (res.cancelled) return;
                await saveBlobForUrl(target, res.keep ? f : res);
            };

            const closeModal = () => {
                swapModal.ov.classList.remove('open');
                thumbObserver?.disconnect();
                thumbObserver = null;
                clearThumbUrls();
            };

            $id('closeBtn').onclick = closeModal;
            swapModal.ov.onclick = (e) => { if (e.target === swapModal.ov) closeModal(); };
            $id('refreshBtn').onclick = async () => {
                await syncAllImageOverrides();
                await refreshAll();
                toast('已刷新扫描');
            };
            swapModal.themeBtn.onclick = () => {
                isDark = !isDark;
                localStorage.setItem(UI_STORE.darkKey, isDark ? 'dark' : 'light');
                paintModalTheme();
                renderLookTab();
            };
            swapModal.seg.onclick = (e) => {
                const b = e.target.closest('[data-t]');
                if (b) switchTab(b.dataset.t);
            };
            swapModal.srcBar.onclick = (e) => {
                const b = e.target.closest('[data-src]');
                if (!b) return;
                sourceTab = b.dataset.src;
                swapModal.srcBar.querySelectorAll('.src-pill').forEach((p) => p.classList.toggle('on', p === b));
                renderGalleryList();
            };
            swapModal.qInp.oninput = () => {
                modalQuery = swapModal.qInp.value;
                renderGalleryList();
            };
            swapModal.chips.forEach((c) => {
                c.onclick = () => {
                    statusTab = c.dataset.f;
                    renderGalleryList();
                };
            });
            swapModal.resetAllBtn.onclick = async () => {
                if (!(await ltmConfirm('确定清空当前全部图片替换吗？（预设保留）'))) return;
                await swapDb.setMap(getActiveScopeKey(), {});
                await syncAllImageOverrides();
                toast('已重置全部替换');
                await refreshAll();
            };

            $id('addPresetBtn').onclick = async () => {
                const name = await ltmPrompt('输入预设名称：', '');
                if (!name?.trim()) return;
                const scopeKey = getActiveScopeKey();
                const items = await swapDb.getMap(scopeKey);
                const list = await swapDb.getPresets(scopeKey);
                list.push({ name: name.trim(), items });
                await swapDb.setPresets(scopeKey, list);
                renderPresetsTab();
                toast('预设已保存');
            };
            swapModal.presetList.onclick = async (e) => {
                const scopeKey = getActiveScopeKey();
                const list = await swapDb.getPresets(scopeKey);
                const ap = e.target.closest('[data-p-apply]');
                const rn = e.target.closest('[data-p-ren]');
                const dl = e.target.closest('[data-p-del]');
                if (ap) {
                    const p = list[ap.dataset.pApply];
                    if (p && (await ltmConfirm(`应用预设「${p.name}」？`))) {
                        await swapDb.setMap(scopeKey, p.items || {});
                        await syncAllImageOverrides();
                        toast('预设已应用');
                        await refreshAll();
                    }
                } else if (rn) {
                    const idx = rn.dataset.pRen;
                    const nn = await ltmPrompt('重命名预设：', list[idx]?.name || '');
                    if (nn?.trim()) {
                        list[idx].name = nn.trim();
                        await swapDb.setPresets(scopeKey, list);
                        renderPresetsTab();
                    }
                } else if (dl && (await ltmConfirm('确定删除该预设？'))) {
                    list.splice(dl.dataset.pDel, 1);
                    await swapDb.setPresets(scopeKey, list);
                    renderPresetsTab();
                }
            };

            $id('expPackBtn').onclick = () => exportSwapPack(toast);
            $id('impPackBtn').onclick = () => swapModal.packFile.click();
            swapModal.packFile.onchange = () => {
                const f = swapModal.packFile.files?.[0];
                swapModal.packFile.value = '';
                if (f) importSwapPack(f, toast, refreshAll);
            };

            swapModal.optList.onclick = (e) => {
                const b = e.target.closest('[data-opt]');
                if (!b) return;
                optMode = b.dataset.opt;
                localStorage.setItem(UI_STORE.optKey, optMode);
                renderLookTab();
            };
            swapModal.modeSeg.onclick = (e) => {
                const b = e.target.closest('[data-m]');
                if (b) {
                    isDark = b.dataset.m === 'd';
                    localStorage.setItem(UI_STORE.darkKey, isDark ? 'dark' : 'light');
                    paintModalTheme();
                    renderLookTab();
                }
            };
            swapModal.tiles.onclick = (e) => {
                const b = e.target.closest('[data-id]');
                if (!b) return;
                if (b.dataset.id === 'custom') {
                    if (palState.preset !== 'custom' || !palState.custom) {
                        const p = getPreset(palState.preset);
                        palState = { preset: 'custom', custom: { base: p.id, l: [...p.l], d: [...p.d] } };
                    }
                } else {
                    palState = { preset: b.dataset.id };
                }
                writeJsonLS(UI_STORE.palKey, palState);
                paintModalTheme();
                renderLookTab();
            };
            swapModal.picks.forEach((inp) => {
                inp.oninput = () => {
                    if (palState.preset !== 'custom' || !palState.custom) {
                        const p = getPreset(palState.preset);
                        palState = { preset: 'custom', custom: { base: p.id, l: [...p.l], d: [...p.d] } };
                    }
                    palState.custom[getModeKey()][inp.dataset.i] = inp.value;
                    inp.parentNode.querySelector('code').textContent = inp.value;
                    writeJsonLS(UI_STORE.palKey, palState);
                    paintModalTheme();
                    renderLookTab();
                };
            });
            swapModal.palReset.onclick = () => {
                palState = { preset: palState.custom?.base || 'rose' };
                writeJsonLS(UI_STORE.palKey, palState);
                paintModalTheme();
                renderLookTab();
                toast('已还原配色');
            };

            swapModal.ov.classList.add('open');
            syncModalViewport();
            requestAnimationFrame(syncModalViewport);
            window.addEventListener('resize', syncModalViewport, { passive: true });
            window.visualViewport?.addEventListener('resize', syncModalViewport, { passive: true });
            window.visualViewport?.addEventListener('scroll', syncModalViewport, { passive: true });
            await syncAllImageOverrides();
            await refreshAll();
        }

        // ---- 魔棒区域入口按钮与动态监听 ----
        let menuObserver = null;
        let domObserver = null;
        let avatarTimer = null;
        let domRaf = 0;

        function injectMagicWandButton() {
            if (!pluginSettings.imgSwapEnabled) return;
            const menu = document.getElementById('extensionsMenu') || document.getElementById('extensions_menu');
            if (!menu || document.getElementById(MENU_ITEM_ID)) return;

            const btn = document.createElement('div');
            btn.id = MENU_ITEM_ID;
            btn.setAttribute(SWAP_TAG, '1');
            btn.className = 'list-group-item flex-container flexGap5 interactable';
            btn.title = '一键换图（主题 / 正则 / 脚本）';
            btn.innerHTML = `<i class="fa-solid fa-images"></i><span>一键换图</span>`;
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                openUniversalImgSwapModal().catch((err) => console.error(`[${MODULE_NAME}] ImgSwap error:`, err));
            });
            menu.appendChild(btn);
        }

        mountImgSwap = () => {
            if (!pluginSettings.imgSwapEnabled) {
                unmountImgSwap();
                return;
            }
            injectMagicWandButton();

            const menu = document.getElementById('extensionsMenu') || document.getElementById('extensions_menu');
            if (menu && !menuObserver) {
                menuObserver = new MutationObserver(() => injectMagicWandButton());
                menuObserver.observe(menu, { childList: true });
            }

            if (!domObserver && document.body) {
                domObserver = new MutationObserver(() => {
                    if (!Object.keys(urlToResolvedMap).length || domRaf) return;
                    domRaf = requestAnimationFrame(() => {
                        domRaf = 0;
                        applyAllOverridesToPage(urlToResolvedMap);
                    });
                });
                domObserver.observe(document.body, { childList: true, subtree: true });
            }

            if (!avatarTimer) {
                avatarTimer = setInterval(() => {
                    if (!pluginSettings.imgSwapEnabled || !boundAvatarRoles.size) return;
                    const sig = JSON.stringify([...boundAvatarRoles].sort().map((r) => [r, resolveBoundAvatar(r)]));
                    if (sig !== lastAvatarSig) syncAllImageOverrides().catch(() => {});
                }, 1200);
            }

            const ctx = getStContext();
            if (ctx?.eventSource && ctx?.event_types) {
                ['CHAT_CHANGED', 'SETTINGS_UPDATED', 'CHARACTER_PAGE_LOADED'].forEach((evName) => {
                    const ev = ctx.event_types[evName];
                    if (ev) {
                        ctx.eventSource.removeListener?.(ev, lmmwImgSwapScheduleSync);
                        ctx.eventSource.on(ev, lmmwImgSwapScheduleSync);
                    }
                });
            }

            syncAllImageOverrides().catch(() => {});
        };

        unmountImgSwap = () => {
            if (syncDebounce) clearTimeout(syncDebounce);
            if (avatarTimer) clearInterval(avatarTimer);
            if (domRaf) cancelAnimationFrame(domRaf);
            syncDebounce = avatarTimer = null;
            domRaf = 0;
            menuObserver?.disconnect();
            domObserver?.disconnect();
            menuObserver = domObserver = null;

            document.getElementById(MENU_ITEM_ID)?.remove();
            document.getElementById(THEME_STYLE_ID)?.remove();
            document.getElementById(GLOBAL_STYLE_ID)?.remove();
            applyAllOverridesToPage({});
            if (swapModal?.host) {
                try { swapModal.host.remove(); } catch {}
                swapModal = null;
            }
        };
    })();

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
                    <label class="lmmw-setting-row">
                        <span>一键换图</span>
                        <input type="checkbox" id="lmmw-toggle-img-swap" ${pluginSettings.imgSwapEnabled ? 'checked' : ''} />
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

        $panel.on('change.lmmw', '#lmmw-toggle-img-swap', (e) => {
            pluginSettings.imgSwapEnabled = Boolean(e.target.checked);
            savePluginSettings();
            if (pluginSettings.imgSwapEnabled) {
                mountImgSwap();
            } else {
                unmountImgSwap();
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
            mountImgSwap();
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
