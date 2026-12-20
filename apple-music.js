(function initAppleMusicIslandPlayer() {
    'use strict';

    const WIDGET_ID = 'st-apple-music-island';
    const MENU_BTN_NAME = '显隐灵动岛音乐';

    // 1. 跨 iframe 获取宿主页上下文
    let targetWin = window;
    let targetDoc = document;
    try {
        if (window.parent && window.parent !== window && window.parent.document) {
            targetWin = window.parent;
            targetDoc = window.parent.document;
        }
    } catch (e) {}

    // 注入 no-referrer 元标签，防止音频与封面防盗链拦截
    try {
        if (targetDoc.head && !targetDoc.querySelector('meta[name="referrer"]')) {
            const metaRef = targetDoc.createElement('meta');
            metaRef.name = 'referrer';
            metaRef.content = 'no-referrer';
            metaRef.id = 'am-no-referrer-meta';
            targetDoc.head.appendChild(metaRef);
        }
    } catch (e) {}

    // 清理旧实例
    const oldEl = targetDoc.getElementById(WIDGET_ID);
    if (oldEl) oldEl.remove();
    if (targetWin.__appleIslandPrewarmAudio) {
        try {
            targetWin.__appleIslandPrewarmAudio.pause();
            targetWin.__appleIslandPrewarmAudio.removeAttribute('src');
            targetWin.__appleIslandPrewarmAudio.load();
        } catch (e) {}
        delete targetWin.__appleIslandPrewarmAudio;
    }
    if (targetWin.__appleIslandKeepAliveAudio) {
        try {
            targetWin.__appleIslandKeepAliveAudio.pause();
            targetWin.__appleIslandKeepAliveAudio.removeAttribute('src');
        } catch (e) {}
        delete targetWin.__appleIslandKeepAliveAudio;
    }
    if (targetWin.__appleIslandAudio) {
        try {
            targetWin.__appleIslandAudio.pause();
            targetWin.__appleIslandAudio.removeAttribute('src');
            targetWin.__appleIslandAudio.src = '';
        } catch (e) {}
    }
    if (targetWin.__appleIslandQrTimer) {
        clearInterval(targetWin.__appleIslandQrTimer);
    }
    if (targetWin.__appleIslandAbortCtrl) {
        try { targetWin.__appleIslandAbortCtrl.abort(); } catch (e) {}
    }
    if (typeof targetWin.__appleIslandCleanup === 'function') {
        try { targetWin.__appleIslandCleanup(); } catch (e) {}
    }
    const abortCtrl = typeof AbortController === 'function' ? new AbortController() : null;
    const abortSignal = abortCtrl ? abortCtrl.signal : undefined;
    targetWin.__appleIslandAbortCtrl = abortCtrl;
    function addGlobalListener(target, type, handler, extraOpts) {
        if (!target || typeof target.addEventListener !== 'function') return;
        const opts = Object.assign({}, extraOpts || {});
        if (abortSignal) opts.signal = abortSignal;
        target.addEventListener(type, handler, opts);
    }

    let maxViewportHeight = Math.max(targetWin.innerHeight || 0, 640);

    // 2. 接口配置
    const CONFIG = {
        API_BASE: 'https://api-enhanced-ten.vercel.app',
        API_BASES: [
            'https://api-enhanced-ten.vercel.app',
            'https://netease-cloud-music-api-gamma-orpin.vercel.app'
        ],
        NETEASE_REAL_IP: '116.25.146.177',
        GD_APIS: [
            'https://music.gdstudio.xyz/api.php',
            'https://music.gdstudio.org/api.php',
            'https://music-api.gdstudio.xyz/api.php'
        ],
        QQ_OPEN_API: 'https://tang.api.s01s.cn/music_open_api.php',
        QQ_FALLBACK_APIS: {
            VKEYS_LINK: 'https://api.vkeys.cn/music/tencent/song/link',
            VKEYS_LYRIC: 'https://api.vkeys.cn/v2/music/tencent/lyric',
            HK0CC: 'https://api.hk0.cc/api/qqmusic',
            CHKSZ: 'https://api.chksz.com/api/qq_music',
            XUNHUISI: 'https://api.xunhuisi.store/API/QQMusic/Song.php',
            YUTANG: 'https://api.yutangxiaowu.cn/api/v1/qqmusic/music',
            LPZ: 'https://lpz.chatc.vip/apiqq.php',
            MIKUS_METING: 'https://meting.mikus.ink/api'
        },
        API_GD: 'https://music-api.gdstudio.xyz/api.php',
        API_VKEYS: 'https://api.vkeys.cn/v2/music',
        BILI_NAV_API: 'https://api.bilibili.com/x/web-interface/nav',
        BILI_WBI_SEARCH_API: 'https://api.bilibili.com/x/web-interface/wbi/search/type',
        BILI_APP_SEARCH_API: 'https://app.bilibili.com/x/v2/search',
        BILI_SEARCH_API: 'https://api.bilibili.com/x/web-interface/search/type',
        BILI_AUDIO_SEARCH_API: 'https://api.bilibili.com/audio/music-service-c/s',
        BILI_AUDIO_URL_API: 'https://www.bilibili.com/audio/music-service-c/web/url',
        BILI_VIEW_API: 'https://api.bilibili.com/x/web-interface/view',
        BILI_PLAYURL_API: 'https://api.bilibili.com/x/player/playurl',
        BILI_RSSHUB_BASES: [
            'https://rsshub.app',
            'https://rsshub.rssforever.com'
        ],
        BILI_52VMY_SEARCH_API: 'https://api.52vmy.cn/api/query/bilibili/video',
        BILI_BPARSE_API: 'https://api.injahow.cn/bparse/',
        BILI_MIR6_API: 'https://api.mir6.com/api/bzjiexi',
        CORS_PROXIES: [
            (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
            (u) => `https://corsproxy.io/?${encodeURIComponent(u)}`,
            (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`
        ],
        METING_APIS: [
            'https://api.qijieya.cn/meting/',
            'https://api.i-meto.com/meting/api',
            'https://api.injahow.cn/meting/',
            'https://api.amarea.cn/meting/',
            'https://api.moeyao.cn/meting/'
        ],
        NETEASE_TIMEOUT_MS: 5000,
        STORAGE_KEYS: {
            COOKIE: 'st_am_net_cookie',
            API_BASE: 'st_am_net_api_base_v1',
            USER: 'st_am_net_user',
            PLAYLIST: 'st_am_playlists_v1',
            GROUPS_ORDER: 'st_am_groups_order_v1',
            CUR_IDX: 'st_am_cur_index_v1',
            PLAYING_GROUP: 'st_am_playing_group_v1',
            MODE: 'st_am_play_mode_v1',
            FAVS: 'st_am_favorites_v1',
            POS: 'st_am_island_pos_v1',
            SEARCH_SRC: 'st_am_search_src_v1',
            THEME: 'st_am_theme_cfg_v1',
            DAILY_HISTORY: 'st_am_daily_history_v1',
            DAILY_HISTORY_DELETED: 'st_am_daily_history_deleted_v1',
            FLOAT_LRC_POS: 'st_am_float_lrc_pos_v1',
            VISIBLE: 'st_am_visible_v1'
        },
        Z_INDEX: 2147483640
    };

    const DEFAULT_PLAYLIST = [
        {
            title: 'Chasing Pavements',
            artist: 'Adele',
            id: '16435049',
            source: 'netease',
            apiType: 'netease',
            cover: 'https://p2.music.126.net/6y-UleORITEDbvrOLV0Q8A==/5639395138885805.jpg',
            src: null,
            playlistName: '默认歌单'
        },
        {
            title: 'Rolling in the Deep',
            artist: 'Adele',
            id: '16431842',
            source: 'netease',
            apiType: 'netease',
            cover: 'https://p1.music.126.net/1g3s5c6k9p0q2r4t6u8w0y==/109951165432109876.jpg',
            src: null,
            playlistName: '默认歌单'
        },
        {
            title: 'Manchild',
            artist: 'Sabrina Carpenter',
            src: 'https://www.image2url.com/r2/default/audio/1786023382019-6ca49f72-25bd-4fa3-a373-337ef5dc9d15.mp3',
            cover: '',
            playlistName: '默认歌单'
        },
        {
            title: 'Espresso',
            artist: 'Sabrina Carpenter',
            src: 'https://www.image2url.com/r2/default/audio/1786023250217-11d64d7c-b785-4739-8f0a-f98bd5afc9c7.mp3',
            cover: '',
            playlistName: '默认歌单'
        }
    ];

    // 3. Apple SF Symbols 风格矢量图标库
    const ICONS = {
        appleMusic: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><rect width="24" height="24" rx="6" fill="rgba(255,255,255,0.22)"/><path d="M16.5 6.2c0-.45-.38-.78-.82-.7l-6.4 1.15c-.45.08-.78.47-.78.93v7.25c-.4-.28-.92-.43-1.5-.43-1.38 0-2.5.95-2.5 2.12s1.12 2.12 2.5 2.12 2.5-.95 2.5-2.12V10.1l5.5-1v4.7c-.4-.28-.92-.43-1.5-.43-1.38 0-2.5.95-2.5 2.12s1.12 2.12 2.5 2.12 2.5-.95 2.5-2.12V6.2z" fill="#fff"/></svg>`,
        play: `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M7.5 5.25c0-.96 1.05-1.55 1.87-1.04l10.5 6.75c.75.48.75 1.6 0 2.08l-10.5 6.75c-.82.51-1.87-.08-1.87-1.04V5.25z"/></svg>`,
        pause: `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><rect x="6.5" y="4.5" width="4.2" height="15" rx="1.6"/><rect x="13.3" y="4.5" width="4.2" height="15" rx="1.6"/></svg>`,
        prev: `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M11.8 12.68a.85.85 0 0 1 0-1.36l7.85-5.72c.58-.42 1.35 0 1.35.68v11.44c0 .68-.77 1.1-1.35.68l-7.85-5.72zM3.3 12.68a.85.85 0 0 1 0-1.36l7.85-5.72c.58-.42 1.35 0 1.35.68v11.44c0 .68-.77 1.1-1.35.68L3.3 12.68z"/></svg>`,
        next: `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M12.2 11.32a.85.85 0 0 1 0 1.36l-7.85 5.72c-.58.42-1.35 0-1.35-.68V6.28c0-.68.77-1.1 1.35-.68l7.85 5.72zm8.5 0a.85.85 0 0 1 0 1.36l-7.85 5.72c-.58.42-1.35 0-1.35-.68V6.28c0-.68.77-1.1 1.35-.68l7.85 5.72z"/></svg>`,
        starOutline: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2.5 14.9 8.4 21.4 9.3 16.7 13.9 17.8 20.4 12 17.3 6.2 20.4 7.3 13.9 2.6 9.3 9.1 8.4 12 2.5"/></svg>`,
        starFilled: `<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2.5 14.9 8.4 21.4 9.3 16.7 13.9 17.8 20.4 12 17.3 6.2 20.4 7.3 13.9 2.6 9.3 9.1 8.4 12 2.5"/></svg>`,
        airplay: `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 17.5a7.5 7.5 0 1 1 11 0"/><path d="M8.8 14.8a4.2 4.2 0 1 1 6.4 0"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><polygon points="12 15.8 7.8 21 16.2 21 12 15.8" fill="currentColor" stroke="none"/></svg>`,
        expandApp: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`,
        collapseIsland: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 15 12 9 18 15"/></svg>`,
        chevronDown: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`,
        arrowUp: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>`,
        arrowDown: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`,
        shuffle: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>`,
        repeat: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 2 21 6 17 10"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 22 3 18 7 14"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`,
        repeatOne: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 2 21 6 17 10"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 22 3 18 7 14"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/><path d="M11 10h1.5v4.5"/></svg>`,
        sourceSwitch: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`,
        lyricsBubble: `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M9.5 9.5h.01M14.5 9.5h.01" stroke-width="2.4"/></svg>`,
        listQueue: `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><line x1="8" y1="6" x2="20" y2="6"/><line x1="8" y1="12" x2="20" y2="12"/><line x1="8" y1="18" x2="20" y2="18"/><circle cx="4.2" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="4.2" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="4.2" cy="18" r="1.2" fill="currentColor" stroke="none"/></svg>`,
        dots: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><circle cx="6" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18" cy="12" r="1.7"/></svg>`,
        plus: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
        trash: `<svg viewBox="0 0 24 24" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>`,
        refresh: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8.1 8.1 0 0 0-15.5-2m-.5-4v4h4"/><path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4"/></svg>`,
        download: `<svg viewBox="0 0 24 24" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
        upload: `<svg viewBox="0 0 24 24" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
        search: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>`,
        user: `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
        folderPlus: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>`,
        check: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
        close: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
        palette: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".9" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".9" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".9" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".9" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-1 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9z"/></svg>`,
        uploadImg: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
        locate: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.3" fill="currentColor" stroke="none"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/></svg>`
    };

    // 正在收听歌曲标题前的三柱动态音轨图形 HTML
    const PLAYING_EQ_HTML = `<span class="am-playing-eq-icon" title="正在播放"><i></i><i></i><i></i></span>`;

    // 4. 状态管理
    const STATE = {
        view: 'mini', // 'mini' | 'island' | 'app'
        appTab: 'cover', // 'cover' | 'lyrics' | 'library' | 'account' | 'sources' | 'collect'
        prevAppTab: 'cover',
        libSubTab: 'playlists', // 'playlists' | 'search' | 'cloud' (仅三个Tab，账号登录已独立到底部第4个按钮)
        cloudMode: 'user', // 'user' | 'daily'
        searchSource: 'netease', // 'netease' | 'qq' | 'bilibili' | 'all'
        playlist: [],
        currentIndex: 0,
        playingGroup: '默认歌单',
        // 在线不导入直接展开收听的云端/日推临时播放队列
        onlineQueue: null, // { id: string, name: string, tracks: Array, currentIndex: number }
        isPlayingOnlineQueue: false,
        expandedOnlinePlaylists: new Set(), // 默认为空 = 所有在线歌单默认关闭折叠
        onlinePlaylistTracksCache: new Map(),
        userCloudPlaylistsCache: [],
        subArtistsCache: [],
        subArtistIds: new Set(),
        subArtistsLoaded: false,
        currentArtistView: null, // { id, name, order: 'hot'|'time', offset: 0, more: false, tracks: [] }
        pendingCollectSong: null,
        playMode: 'all', // 'all' | 'shuffle' | 'one'
        favorites: new Set(),
        // 本地歌单折叠栏：默认把所有歌单加入 collapsedGroups（即默认全部折叠关闭，点击才展开）
        collapsedGroups: new Set(),
        initializedCollapse: false,
        customGroups: ['默认歌单', '我的最爱'],
        activeTargetGroup: '默认歌单',
        groupSelectOpen: false,
        userCookie: '',
        userInfo: null,
        loginMode: 'qr', // 'qr' | 'phone' | 'email' | 'guest'（默认二维码登录）
        phoneLoginType: 'captcha', // 'captcha' | 'password'
        smsCountdown: 0,
        smsTimer: null,
        lyrics: [],
        lyricNodes: [],
        lastActiveLyricNode: null,
        lastCurTimeStr: '',
        lastRemTimeStr: '',
        lastPctStr: '',
        currentLyricIdx: -1,
        userScrollingLyrics: false,
        userScrollTimer: null,
        isDraggingProgress: false,
        isResolvingTrack: false,
        userPaused: true,
        bgRecoveryRetries: 0,
        bgRecoveryTimer: null,
        prewarmedForToken: -1,
        prewarmedNextIndex: null,
        keepAliveStopTimer: null,
        deferredMetaTimer: null,
        consecutiveFailures: 0,
        loadToken: 0,
        sourceSearchToken: 0,
        qrTimer: null,
        visible: true,
        theme: null
    };

    const DEFAULT_THEME = {
        mode: 'ambient', // 'ambient' | 'image' | 'solid'
        imageData: '',
        solidColor: '#26282E',
        brightness: 100, // 20 - 180 (%)
        scale: 100,      // 60 - 250 (%)
        posX: 50,        // 0 - 100 (%)
        posY: 50,        // 0 - 100 (%)
        feather: 0,      // 0 - 100 (%)
        blur: 38,        // 0 - 50 (px)
        opacity: 76,     // 10 - 100 (%)
        overlayColor: '#1E1E22',
        overlayOpacity: 18, // 0 - 85 (%)，0 表示完全关闭遮罩
        uiColor: '#F7F7F9',
        lyricColor: '#F7F7F9',
        floatingLyrics: false, // 开启后在收起态显示悬浮歌词并隐藏灵动岛胶囊（两者互斥）
        floatLyricSize: 16,    // 悬浮歌词主字号 12 - 26 (px)
        floatLyricColor: '#F7F7F9', // 悬浮歌词独立颜色
        floatLyricShadowColor: '#000000', // 悬浮歌词阴影颜色
        floatLyricShadowOpacity: 18,      // 悬浮歌词阴影浓度 0 - 100 (%)，0 为完全关闭阴影
        floatLyricShadowBlur: 3,          // 悬浮歌词阴影柔和度 0 - 14 (px)
        textTheme: 'light' // 兼容旧配置字段，实际由 uiColor 自由驱动
    };
    STATE.theme = { ...DEFAULT_THEME };

    const qqDetailCache = new Map();
    const biliDetailCache = new Map();

    // 读取本地持久化数据
    try {
        STATE.userCookie = targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.COOKIE) || '';
        STATE.userInfo = JSON.parse(targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.USER) || 'null');
        const savedList = JSON.parse(targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.PLAYLIST) || 'null');
        STATE.playlist = Array.isArray(savedList) && savedList.length > 0 ? savedList : DEFAULT_PLAYLIST.slice();

        const savedGroups = JSON.parse(targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.GROUPS_ORDER) || 'null');
        if (Array.isArray(savedGroups) && savedGroups.length > 0) {
            STATE.customGroups = savedGroups;
        }
        STATE.playlist.forEach((s) => {
            const g = s.playlistName || '默认歌单';
            if (!STATE.customGroups.includes(g)) STATE.customGroups.push(g);
        });

        // ★ 默认将所有本地歌单折叠关闭，不全部展开 ★
        STATE.customGroups.forEach((g) => STATE.collapsedGroups.add(g));
        STATE.initializedCollapse = true;

        STATE.currentIndex = Math.min(
            parseInt(targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.CUR_IDX) || '0', 10) || 0,
            Math.max(0, STATE.playlist.length - 1)
        );
        const savedGroup = targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.PLAYING_GROUP);
        const curSong = STATE.playlist[STATE.currentIndex];
        STATE.playingGroup = savedGroup || (curSong && curSong.playlistName) || '默认歌单';

        const savedMode = targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.MODE);
        if (['all', 'one', 'shuffle'].includes(savedMode)) STATE.playMode = savedMode;
        const savedFavs = JSON.parse(targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.FAVS) || '[]');
        if (Array.isArray(savedFavs)) STATE.favorites = new Set(savedFavs);
        const savedSrc = targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.SEARCH_SRC);
        if (['netease', 'qq', 'bilibili', 'all'].includes(savedSrc)) STATE.searchSource = savedSrc;
        const savedVisible = targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.VISIBLE);
        if (savedVisible === '0' || savedVisible === 'false') STATE.visible = false;
        else if (savedVisible === '1' || savedVisible === 'true') STATE.visible = true;
        const savedTheme = JSON.parse(targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.THEME) || 'null');
        if (savedTheme && typeof savedTheme === 'object') {
            STATE.theme = { ...DEFAULT_THEME, ...savedTheme };
            if (!savedTheme.uiColor) {
                STATE.theme.uiColor = savedTheme.textTheme === 'dark' ? '#2C2C30' : '#F7F7F9';
            }
        }
    } catch (e) {
        STATE.playlist = DEFAULT_PLAYLIST.slice();
        STATE.customGroups.forEach((g) => STATE.collapsedGroups.add(g));
    }

    function saveState() {
        try {
            targetWin.localStorage.setItem(CONFIG.STORAGE_KEYS.PLAYLIST, JSON.stringify(STATE.playlist));
            targetWin.localStorage.setItem(CONFIG.STORAGE_KEYS.GROUPS_ORDER, JSON.stringify(STATE.customGroups));
            targetWin.localStorage.setItem(CONFIG.STORAGE_KEYS.CUR_IDX, String(STATE.currentIndex));
            targetWin.localStorage.setItem(CONFIG.STORAGE_KEYS.PLAYING_GROUP, STATE.playingGroup || '默认歌单');
            targetWin.localStorage.setItem(CONFIG.STORAGE_KEYS.MODE, STATE.playMode);
            targetWin.localStorage.setItem(CONFIG.STORAGE_KEYS.FAVS, JSON.stringify([...STATE.favorites]));
            targetWin.localStorage.setItem(CONFIG.STORAGE_KEYS.SEARCH_SRC, STATE.searchSource);
        } catch (e) {}
    }

    function saveThemeConfig() {
        try {
            targetWin.localStorage.setItem(CONFIG.STORAGE_KEYS.THEME, JSON.stringify(STATE.theme));
            return true;
        } catch (e) {
            return false;
        }
    }

    function saveVisibleState() {
        try {
            targetWin.localStorage.setItem(CONFIG.STORAGE_KEYS.VISIBLE, STATE.visible ? '1' : '0');
        } catch (e) {}
    }

    function getCurrentPlayingSong() {
        if (STATE.isPlayingOnlineQueue && STATE.onlineQueue && Array.isArray(STATE.onlineQueue.tracks)) {
            return STATE.onlineQueue.tracks[STATE.onlineQueue.currentIndex] || null;
        }
        return STATE.playlist[STATE.currentIndex] || null;
    }

    function isSameSong(a, b) {
        if (!a || !b) return false;
        if (a === b) return true;
        if (a.id && b.id && String(a.id) === String(b.id) && (a.source || 'netease') === (b.source || 'netease')) {
            return true;
        }
        if (a.src && b.src && a.src === b.src) return true;
        return false;
    }

    // 5. 构建宿主容器与 Shadow DOM（兼容老版本安卓内核：补全 top/right/bottom/left 与 100vh 兜底）
    const host = targetDoc.createElement('div');
    host.id = WIDGET_ID;
    host.style.cssText = `
        position: fixed !important;
        top: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        left: 0 !important;
        inset: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        height: 100dvh !important;
        pointer-events: none !important;
        z-index: ${CONFIG.Z_INDEX} !important;
        overflow: visible !important;
    `;
    targetDoc.body.appendChild(host);

    // 使用挂载在 DOM 中的 <audio playsinline>，比游离 new Audio() 在手机后台更不易被系统回收/暂停
    const audio = targetDoc.createElement('audio');
    audio.setAttribute('playsinline', '');
    audio.setAttribute('webkit-playsinline', '');
    audio.setAttribute('x5-playsinline', '');
    audio.preload = 'auto';
    audio.volume = 0.9;
    audio.style.display = 'none';
    host.appendChild(audio);
    targetWin.__appleIslandAudio = audio;
    // 独立预缓冲 <audio>：提前缓存下一首开头数据
    const prewarmAudio = targetDoc.createElement('audio');
    prewarmAudio.setAttribute('playsinline', '');
    prewarmAudio.setAttribute('webkit-playsinline', '');
    prewarmAudio.preload = 'auto';
    prewarmAudio.muted = true;
    prewarmAudio.style.display = 'none';
    host.appendChild(prewarmAudio);
    targetWin.__appleIslandPrewarmAudio = prewarmAudio;
    // 极微静音保活 <audio>：切歌衔接瞬间维持安卓/ColorOS 媒体前台服务，防止系统判定「未在播放」并冻结浏览器进程导致 1 秒一卡
    function buildSilentWavDataUrl() {
        const sampleRate = 8000;
        const numSamples = 4000; // 0.5秒无声 PCM
        const buf = new ArrayBuffer(44 + numSamples);
        const v = new DataView(buf);
        const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
        writeStr(0, 'RIFF');
        v.setUint32(4, 36 + numSamples, true);
        writeStr(8, 'WAVE');
        writeStr(12, 'fmt ');
        v.setUint32(16, 16, true);
        v.setUint16(20, 1, true);
        v.setUint16(22, 1, true);
        v.setUint32(24, sampleRate, true);
        v.setUint32(28, sampleRate, true);
        v.setUint16(32, 1, true);
        v.setUint16(34, 8, true);
        writeStr(36, 'data');
        v.setUint32(40, numSamples, true);
        for (let i = 0; i < numSamples; i++) v.setUint8(44 + i, 128);
        const bytes = new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return 'data:audio/wav;base64,' + btoa(bin);
    }
    const keepAliveAudio = targetDoc.createElement('audio');
    keepAliveAudio.setAttribute('playsinline', '');
    keepAliveAudio.setAttribute('webkit-playsinline', '');
    keepAliveAudio.loop = true;
    keepAliveAudio.volume = 0.005;
    keepAliveAudio.src = buildSilentWavDataUrl();
    keepAliveAudio.style.display = 'none';
    host.appendChild(keepAliveAudio);
    targetWin.__appleIslandKeepAliveAudio = keepAliveAudio;
    function startBgKeepAlive() {
        if (STATE.userPaused) return;
        clearTimeout(STATE.keepAliveStopTimer);
        try {
            if (keepAliveAudio && keepAliveAudio.paused) {
                keepAliveAudio.play().catch(() => {});
            }
        } catch (e) {}
    }
    function stopBgKeepAlive(delayMs = 0) {
        clearTimeout(STATE.keepAliveStopTimer);
        const doStop = () => {
            try { if (keepAliveAudio && !keepAliveAudio.paused) keepAliveAudio.pause(); } catch (e) {}
        };
        if (delayMs > 0) {
            STATE.keepAliveStopTimer = setTimeout(doStop, delayMs);
        } else {
            doStop();
        }
    }

    const shadow = host.attachShadow({ mode: 'open' });

    // 6. Apple Music 极简无框毛玻璃与三态丝滑过渡 CSS
    const styleEl = targetDoc.createElement('style');
    styleEl.textContent = `
        :host {
            all: initial;
            font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
            -webkit-font-smoothing: antialiased;
            color: #FFFFFF;
            --am-safe-vh: ${maxViewportHeight}px;
        }
        * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            user-select: none;
            -webkit-user-select: none;
            scrollbar-width: none !important;
            -ms-overflow-style: none !important;
        }
        *::-webkit-scrollbar {
            display: none !important;
            width: 0 !important;
            height: 0 !important;
        }
        .force-hide {
            display: none !important;
        }

        /* 背景遮罩 */
        .am-backdrop {
            position: fixed;
            top: 0; right: 0; bottom: 0; left: 0;
            inset: 0;
            background: rgba(0, 0, 0, 0.12);
            backdrop-filter: blur(2px);
            -webkit-backdrop-filter: blur(2px);
            opacity: 0;
            visibility: hidden;
            pointer-events: none;
            transition: opacity 0.42s cubic-bezier(0.22, 1, 0.36, 1), visibility 0.42s cubic-bezier(0.22, 1, 0.36, 1);
            z-index: 1;
        }
        .am-backdrop.is-active {
            opacity: 1;
            visibility: visible;
            pointer-events: auto;
        }

        /* 灵动岛主外壳（默认下移避开 iPhone 灵动岛与状态栏，同时兼容老安卓兜底 top: 58px） */
        .am-shell {
            position: fixed;
            top: 58px;
            top: calc(max(58px, env(safe-area-inset-top, 0px) + 18px));
            left: 0;
            right: 0;
            margin-left: auto;
            margin-right: auto;
            transform: translateZ(0);
            backface-visibility: hidden;
            -webkit-backface-visibility: hidden;
            isolation: isolate;
            z-index: 2;
            pointer-events: auto;
            overflow: hidden;
            background: rgba(28, 28, 32, 0.74);
            backdrop-filter: blur(38px) saturate(190%);
            -webkit-backdrop-filter: blur(38px) saturate(190%);
            border: 1px solid rgba(255, 255, 255, 0.18);
            box-shadow:
                0 6px 20px rgba(0, 0, 0, 0.16),
                0 1px 4px rgba(0, 0, 0, 0.08),
                inset 0 1px 0 rgba(255, 255, 255, 0.18);
            transition:
                width 0.5s cubic-bezier(0.22, 1, 0.36, 1),
                height 0.5s cubic-bezier(0.22, 1, 0.36, 1),
                border-radius 0.5s cubic-bezier(0.22, 1, 0.36, 1),
                top 0.5s cubic-bezier(0.22, 1, 0.36, 1),
                left 0.5s cubic-bezier(0.22, 1, 0.36, 1),
                transform 0.35s cubic-bezier(0.22, 1, 0.36, 1),
                background-color 0.38s ease,
                box-shadow 0.38s ease;
        }
        .am-shell.is-solid-mode {
            border: none !important;
            box-shadow:
                inset 0 0 0 1px var(--am-ui-border, rgba(255, 255, 255, 0.18)),
                0 6px 20px rgba(0, 0, 0, 0.16),
                0 1px 4px rgba(0, 0, 0, 0.08);
        }
        .am-shell.is-dragging {
            transition: none !important;
        }

        /* 动态封面流光毛玻璃背景层 */
        .am-ambient-bg {
            position: absolute;
            inset: -45px;
            background-size: cover;
            background-position: center;
            filter: blur(44px) saturate(175%) brightness(0.64);
            opacity: 0.68;
            pointer-events: none;
            z-index: 0;
            transition: background-image 0.65s ease, opacity 0.35s ease, filter 0.25s ease;
        }
        .am-shell[data-view="mini"] .am-ambient-bg {
            opacity: 0.38;
        }

        /* 自定义图片 / 纯色背景独立图层（微扩 1px 由父级 overflow 统一裁切，避免圆角亚像素缝隙闪烁） */
        .am-custom-bg-layer {
            position: absolute;
            top: -1px; right: -1px; bottom: -1px; left: -1px;
            inset: -1px;
            z-index: 0;
            pointer-events: none;
            overflow: hidden;
            border-radius: 0;
            display: none;
        }
        .am-custom-bg-img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: none;
            transform-origin: center center;
        }
        /* 可自由调节颜色与浓度的独立背景遮罩层 */
        .am-bg-overlay-layer {
            position: absolute;
            top: -1px; right: -1px; bottom: -1px; left: -1px;
            inset: -1px;
            z-index: 1;
            pointer-events: none;
            border-radius: 0;
            transition: background-color 0.15s ease, opacity 0.15s ease;
        }

        /* 通用全局自定义 UI 配色语义变量（支持任意低饱和/个性色，不再局限于黑/白） */
        .am-shell {
            color: var(--am-ui-color, #F7F7F9);
            border-color: var(--am-ui-border, rgba(255, 255, 255, 0.18));
        }
        .am-text-strong {
            color: var(--am-ui-color, #F7F7F9);
        }
        .am-text-muted {
            color: var(--am-ui-muted, rgba(255, 255, 255, 0.62));
        }
        .am-text-subtle {
            color: var(--am-ui-subtle, rgba(255, 255, 255, 0.45));
        }

        /* 全局 UI 元素随 --am-ui-color 联动 */
        .am-shell .am-mini-title,
        .am-shell .am-island-title-row,
        .am-shell .am-cover-song,
        .am-shell .am-app-mini-title,
        .am-shell .am-ctrl-btn.is-play,
        .am-shell .am-ctrl-btn.is-accent,
        .am-shell .am-mini-play-btn,
        .am-shell .am-bottom-tab-btn.is-active,
        .am-shell .am-lib-nav-btn.is-active,
        .am-shell .am-src-btn.is-active,
        .am-shell .am-song-row.is-current .am-song-row-title,
        .am-shell .am-song-row:hover .am-song-row-title,
        .am-shell .am-pill-btn,
        .am-shell .am-custom-select-trigger,
        .am-shell .am-input,
        .am-shell .am-theme-label,
        .am-shell .am-text-strong,
        .am-shell .am-account-name,
        .am-shell .am-pane-header-title,
        .am-shell .am-palette-trigger-btn {
            color: var(--am-ui-color, #F7F7F9) !important;
        }
        .am-shell .am-ctrl-btn.is-primary-icon,
        .am-shell .am-group-hdr,
        .am-shell .am-app-circle-btn {
            color: var(--am-ui-strong, rgba(255, 255, 255, 0.9)) !important;
        }
        .am-shell .am-mini-status,
        .am-shell .am-island-lyric-row,
        .am-shell .am-cover-artist,
        .am-shell .am-app-mini-artist,
        .am-shell .am-time-label,
        .am-shell .am-song-row-title,
        .am-shell .am-group-count,
        .am-shell .am-locate-icon-btn,
        .am-shell .am-source-sec-hdr,
        .am-shell .am-theme-val,
        .am-shell .am-account-sub,
        .am-shell .am-toolbar-hint,
        .am-shell .am-pill-btn.is-ghost {
            color: var(--am-ui-muted, rgba(255, 255, 255, 0.64)) !important;
        }
        .am-shell .am-song-row-sub,
        .am-shell .am-group-sub,
        .am-shell .am-lib-nav-btn,
        .am-shell .am-src-btn,
        .am-shell .am-bottom-tab-btn,
        .am-shell .am-ctrl-btn,
        .am-shell .am-icon-mini-btn,
        .am-shell .am-lyrics-empty {
            color: var(--am-ui-subtle, rgba(255, 255, 255, 0.46));
        }
        .am-shell .am-pill-btn.is-ghost:hover,
        .am-shell .am-lib-nav-btn:hover,
        .am-shell .am-src-btn:hover,
        .am-shell .am-bottom-tab-btn:hover,
        .am-shell .am-ctrl-btn:hover,
        .am-shell .am-icon-mini-btn:hover,
        .am-shell .am-locate-icon-btn:hover,
        .am-shell .am-group-hdr:hover {
            color: var(--am-ui-color, #F7F7F9) !important;
        }
        .am-shell .am-app-pill-handle {
            background: var(--am-ui-handle, rgba(255, 255, 255, 0.42));
        }
        .am-shell .am-app-topbar:hover .am-app-pill-handle {
            background: var(--am-ui-strong, rgba(255, 255, 255, 0.78));
        }
        .am-shell .am-prog-track,
        .am-shell .am-theme-slider {
            background: var(--am-ui-track, rgba(255, 255, 255, 0.22));
        }
        .am-shell .am-prog-fill,
        .am-shell .am-waveform span,
        .am-shell .am-playing-eq-icon i,
        .am-shell .am-lib-nav-btn.is-active::after,
        .am-shell .am-theme-slider::-webkit-slider-thumb {
            background: var(--am-ui-color, #F7F7F9);
        }
        .am-shell .am-app-circle-btn,
        .am-shell .am-pill-btn:not(.is-ghost),
        .am-shell .am-palette-trigger-btn {
            background: var(--am-ui-surface, rgba(255, 255, 255, 0.12));
            border-color: var(--am-ui-border, rgba(255, 255, 255, 0.18));
        }
        .am-shell .am-app-circle-btn:hover,
        .am-shell .am-pill-btn:not(.is-ghost):hover,
        .am-shell .am-palette-trigger-btn:hover {
            background: var(--am-ui-surface-hover, rgba(255, 255, 255, 0.22));
        }
        .am-shell .am-app-circle-btn.is-active {
            background: var(--am-ui-surface-hover, rgba(255, 255, 255, 0.24));
            color: var(--am-ui-color, #F7F7F9) !important;
        }
        .am-shell .am-input {
            background: var(--am-ui-surface, rgba(255, 255, 255, 0.08));
            border-bottom-color: var(--am-ui-border, rgba(255, 255, 255, 0.22));
        }
        .am-shell .am-input:focus {
            border-bottom-color: var(--am-ui-strong, rgba(255, 255, 255, 0.78));
            background: var(--am-ui-surface-hover, rgba(255, 255, 255, 0.16));
        }
        .am-shell .am-input::placeholder {
            color: var(--am-ui-subtle, rgba(255, 255, 255, 0.42));
        }
        .am-shell .am-lib-nav,
        .am-shell .am-group-section,
        .am-shell .am-source-sec-hdr,
        .am-shell .am-theme-section,
        .am-shell .am-lyric-preview-box {
            border-color: var(--am-ui-border, rgba(255, 255, 255, 0.14)) !important;
        }
        .am-shell .am-song-row {
            border-bottom-color: var(--am-ui-border-soft, rgba(255, 255, 255, 0.08)) !important;
        }
        .am-shell .am-user-avatar {
            border-color: var(--am-ui-border, rgba(255, 255, 255, 0.35));
        }
        .am-shell .am-color-dot {
            border-color: var(--am-ui-border, rgba(255, 255, 255, 0.35));
        }
        .am-shell .am-color-dot.is-active {
            border-color: var(--am-ui-color, #F7F7F9);
            box-shadow: 0 0 0 2px var(--am-ui-subtle, rgba(255, 255, 255, 0.42));
        }

        /* 浅底深字时仅调整弹层/下拉底色，确保与深色 UI 字对比清晰 */
        .am-shell.is-light-bg .am-lyric-preview-box {
            background: rgba(255, 255, 255, 0.28);
        }
        .am-shell.is-light-bg .am-custom-select-menu {
            background: rgba(246, 246, 250, 0.92);
            border-color: var(--am-ui-border, rgba(0, 0, 0, 0.12));
        }
        .am-shell.is-light-bg .am-custom-select-opt {
            color: var(--am-ui-muted, rgba(28, 28, 30, 0.78));
        }
        .am-shell.is-light-bg .am-custom-select-opt:hover,
        .am-shell.is-light-bg .am-custom-select-opt.is-selected {
            background: var(--am-ui-surface, rgba(0, 0, 0, 0.08));
            color: var(--am-ui-color, #2C2C30);
        }


        /* 状态1：迷你灵动岛胶囊（传统 min/max-width 兜底 + clamp 渐进增强，老安卓与新设备双兼容） */
        .am-shell[data-view="mini"] {
            width: 56vw;
            min-width: 192px;
            max-width: 224px;
            width: clamp(192px, 56vw, 224px);
            max-width: calc(100vw - 16px);
            height: 44px;
            border-radius: 999px;
            cursor: pointer;
        }
        .am-shell[data-view="mini"]:hover {
            transform: translateZ(0) scale(1.02);
            border-color: var(--am-ui-muted, rgba(255, 255, 255, 0.35));
        }

        /* 状态2：展开灵动岛卡片（传统 min/max-width 兜底 + clamp 渐进增强） */
        .am-shell[data-view="island"] {
            width: 92vw;
            min-width: 280px;
            max-width: 388px;
            width: clamp(280px, 92vw, 388px);
            max-width: calc(100vw - 16px);
            height: 196px;
            border-radius: 38px;
        }

        /* 状态3：放大版 Apple Music APP 界面（传统 min/max 兜底 + clamp 渐进增强，老安卓与现代设备全兼容） */
        .am-shell[data-view="app"] {
            top: 24px;
            top: max(12px, calc(var(--am-safe-vh, 720px) * 0.035));
            width: 92vw;
            min-width: 296px;
            max-width: 420px;
            width: clamp(296px, 92vw, 420px);
            max-width: calc(100vw - 16px);
            height: 86vh;
            min-height: 460px;
            max-height: 700px;
            height: clamp(460px, calc(var(--am-safe-vh, 720px) * 0.86), 700px);
            max-height: calc(100vh - 24px);
            max-height: calc(100dvh - 24px);
            border-radius: 42px;
        }
        @supports not (aspect-ratio: 1 / 1) {
            .am-big-artwork {
                width: 256px;
                height: 256px;
            }
        }
        @media (max-width: 360px) {
            .am-shell[data-view="app"] {
                border-radius: 32px;
            }
            .am-view-app {
                padding: 12px 16px 14px 16px !important;
            }
            .am-big-artwork {
                max-width: 236px;
            }
        }
        @media (min-width: 768px) {
            .am-shell[data-view="app"] {
                top: max(16px, calc((var(--am-safe-vh, 760px) - min(calc(var(--am-safe-vh, 760px) * 0.86), 700px)) / 2));
            }
        }
        .am-shell[data-view="app"].is-input-focused {
            top: 8px !important;
            height: min(calc(var(--am-safe-vh, 720px) * 0.56), 440px) !important;
        }
        .am-shell[data-view="app"].is-input-focused .am-app-mini-header,
        .am-shell[data-view="app"].is-input-focused .am-app-footer {
            max-height: 0 !important;
            opacity: 0 !important;
            padding-top: 0 !important;
            padding-bottom: 0 !important;
            margin: 0 !important;
            overflow: hidden !important;
            pointer-events: none !important;
        }

        /* 内部视图层丝滑交叉淡入淡出 */
        .am-view-layer {
            position: absolute;
            top: 0; right: 0; bottom: 0; left: 0;
            inset: 0;
            z-index: 2;
            width: 100%;
            height: 100%;
            display: flex;
            opacity: 0;
            visibility: hidden;
            pointer-events: none;
            transform: scale(0.95);
            transition:
                opacity 0.34s cubic-bezier(0.22, 1, 0.36, 1),
                transform 0.42s cubic-bezier(0.22, 1, 0.36, 1),
                visibility 0.34s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .am-shell[data-view="mini"] .am-view-mini,
        .am-shell[data-view="island"] .am-view-island,
        .am-shell[data-view="app"] .am-view-app {
            opacity: 1;
            visibility: visible;
            pointer-events: auto;
            transform: scale(1);
        }

        /* =========================================================
           正在播放歌曲标题前的三柱动态音轨图标 (.am-playing-eq-icon)
           ========================================================= */
        .am-playing-eq-icon {
            display: inline-flex;
            align-items: flex-end;
            gap: 2px;
            width: 13px;
            height: 12px;
            margin-right: 6px;
            vertical-align: -1px;
            flex-shrink: 0;
        }
        .am-playing-eq-icon i {
            display: block;
            width: 2.6px;
            height: 12px;
            background: #FFFFFF;
            border-radius: 99px;
            transform-origin: bottom center;
            animation: amEqBarPulse 0.8s ease-in-out infinite;
            animation-play-state: paused;
        }
        .am-playing-eq-icon i:nth-child(1) { transform: scaleY(0.5); animation-delay: 0s; }
        .am-playing-eq-icon i:nth-child(2) { transform: scaleY(0.92); animation-delay: 0.22s; }
        .am-playing-eq-icon i:nth-child(3) { transform: scaleY(0.67); animation-delay: 0.42s; }
        .am-shell.is-playing[data-view="app"]:not(.force-hide):not(.is-hidden-for-float):not(.is-page-hidden) .am-view-app[data-tab="library"] .am-playing-eq-icon i,
        .am-shell.is-playing[data-view="app"]:not(.force-hide):not(.is-hidden-for-float):not(.is-page-hidden) .am-view-app[data-tab="artist"] .am-playing-eq-icon i {
            animation-play-state: running;
        }
        @keyframes amEqBarPulse {
            0%, 100% { transform: scaleY(0.33); opacity: 0.75; }
            50% { transform: scaleY(1); opacity: 1; }
        }

        /* =========================================================
           视图 1：Mini 灵动岛胶囊
           ========================================================= */
        .am-view-mini {
            align-items: center;
            justify-content: space-between;
            padding: 0 11px 0 8px;
            gap: 9px;
            touch-action: none;
        }
        .am-mini-cover {
            width: 30px;
            height: 30px;
            border-radius: 8px;
            overflow: hidden;
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            background: rgba(255, 255, 255, 0.16);
        }
        .am-mini-cover img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: none;
        }
        .am-mini-cover.has-img img {
            display: block;
        }
        .am-mini-cover.has-img .am-mini-fallback {
            display: none;
        }
        .am-mini-text {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            justify-content: center;
            line-height: 1.22;
        }
        .am-mini-status {
            font-size: 10px;
            font-weight: 600;
            color: rgba(255, 255, 255, 0.65);
            letter-spacing: 0.2px;
        }
        .am-mini-title {
            font-size: 12px;
            font-weight: 700;
            color: #FFFFFF;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .am-mini-right {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-shrink: 0;
        }
        .am-mini-play-btn {
            background: transparent;
            border: none;
            color: #FFFFFF;
            width: 26px;
            height: 26px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: transform 0.15s ease, opacity 0.15s ease;
        }
        .am-mini-play-btn:hover {
            opacity: 0.85;
        }
        .am-mini-play-btn:active {
            transform: scale(0.88);
        }
        .am-mini-play-btn svg {
            width: 15px;
            height: 15px;
        }

        /* 律动音频波形动画 */
        .am-waveform {
            display: inline-flex;
            align-items: center;
            gap: 2.2px;
            height: 16px;
            padding: 0 2px;
        }
        .am-waveform span {
            display: block;
            width: 2.3px;
            height: 5px;
            border-radius: 99px;
            background: rgba(255, 255, 255, 0.82);
            animation: amWaveBounce 0.9s ease-in-out infinite;
            animation-play-state: paused;
        }
        .am-waveform span:nth-child(1) { animation-delay: 0.0s; height: 6px; }
        .am-waveform span:nth-child(2) { animation-delay: 0.2s; height: 13px; }
        .am-waveform span:nth-child(3) { animation-delay: 0.4s; height: 9px; }
        .am-waveform span:nth-child(4) { animation-delay: 0.15s; height: 14px; }
        .am-waveform span:nth-child(5) { animation-delay: 0.35s; height: 7px; }
        .am-shell.is-playing[data-view="mini"]:not(.force-hide):not(.is-hidden-for-float):not(.is-page-hidden) .am-view-mini .am-waveform span,
        .am-shell.is-playing[data-view="island"]:not(.force-hide):not(.is-page-hidden) .am-view-island .am-waveform span {
            animation-play-state: running;
        }
        @keyframes amWaveBounce {
            0%, 100% { transform: scaleY(0.42); opacity: 0.52; }
            50% { transform: scaleY(1.22); opacity: 0.96; }
        }

        /* =========================================================
           视图 2：展开灵动岛卡片（修复顶部内边距，防止专辑图与标题上移贴边）
           ========================================================= */
        .am-view-island {
            flex-direction: column;
            justify-content: space-between;
            padding: 20px 20px 16px 20px !important;
            touch-action: none;
            cursor: grab;
        }
        .am-shell.is-dragging .am-view-island,
        .am-shell.is-dragging .am-app-topbar {
            cursor: grabbing;
        }
        .am-island-top {
            display: flex;
            align-items: center;
            gap: 13px;
            width: 100%;
            margin-top: 2px;
        }
        .am-island-cover {
            width: 54px;
            height: 54px;
            border-radius: 13px;
            overflow: hidden;
            flex-shrink: 0;
            background: rgba(255, 255, 255, 0.12);
            box-shadow: 0 3px 10px rgba(0, 0, 0, 0.15);
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
        }
        .am-island-cover img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: none;
        }
        .am-island-cover.has-img img {
            display: block;
        }
        .am-island-cover.has-img .am-island-fallback {
            display: none;
        }
        .am-island-meta {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            justify-content: center;
            gap: 4px;
            cursor: pointer;
        }
        .am-island-title-row {
            font-size: 15px;
            font-weight: 700;
            line-height: 1.25;
            color: #FFFFFF;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            letter-spacing: 0.2px;
        }
        .am-island-lyric-row {
            font-size: 12.5px;
            font-weight: 500;
            line-height: 1.25;
            color: rgba(255, 255, 255, 0.65);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            transition: opacity 0.2s ease;
        }
        .am-island-top-right {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-shrink: 0;
        }

        /* 进度条 */
        .am-progress-row {
            display: flex;
            align-items: center;
            gap: 10px;
            width: 100%;
            margin: 4px 0 2px;
        }
        .am-time-label {
            font-size: 11px;
            font-weight: 600;
            color: rgba(255, 255, 255, 0.55);
            font-variant-numeric: tabular-nums;
            min-width: 34px;
        }
        .am-time-label.is-right {
            text-align: right;
        }
        .am-prog-track-wrap {
            flex: 1;
            height: 18px;
            display: flex;
            align-items: center;
            cursor: pointer;
            touch-action: none;
        }
        .am-prog-track {
            width: 100%;
            height: 5px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.22);
            overflow: hidden;
            position: relative;
            transition: height 0.18s ease;
        }
        .am-prog-track-wrap:hover .am-prog-track {
            height: 7px;
        }
        .am-prog-fill {
            height: 100%;
            width: 0%;
            background: rgba(255, 255, 255, 0.92);
            border-radius: 999px;
        }

        /* 控制栏按钮 */
        .am-island-controls {
            display: flex;
            align-items: center;
            justify-content: space-between;
            width: 100%;
            padding: 0 6px;
        }
        .am-ctrl-btn {
            background: transparent !important;
            border: none;
            color: rgba(255, 255, 255, 0.5);
            width: 38px;
            height: 38px;
            border-radius: 50%;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), color 0.2s ease;
        }
        .am-ctrl-btn:hover {
            color: rgba(255, 255, 255, 0.88);
        }
        .am-ctrl-btn:active {
            transform: scale(0.86);
        }
        .am-ctrl-btn.is-primary-icon {
            color: rgba(255, 255, 255, 0.92);
        }
        .am-ctrl-btn.is-play {
            width: 44px;
            height: 44px;
            color: #FFFFFF;
        }
        .am-ctrl-btn.is-play svg {
            width: 28px;
            height: 28px;
        }
        .am-ctrl-btn.is-accent {
            background: transparent !important;
            color: #FFFFFF !important;
        }

        /* =========================================================
           视图 3：放大版 Apple Music APP 完整界面
           （恢复原本饱满的顶部间距 + 28px 高顶部收起横线栏，彻底杜绝整体上移与横线消失）
           ========================================================= */
        .am-view-app {
            flex-direction: column;
            justify-content: space-between;
            padding: 14px 22px 18px 22px !important;
            height: 100%;
            overflow: hidden;
            overflow: clip;
        }

        .am-app-topbar {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 100%;
            height: 26px;
            min-height: 26px;
            flex-shrink: 0;
            cursor: grab;
            touch-action: none;
        }
        .am-app-pill-handle {
            display: block !important;
            width: 42px;
            height: 5px;
            min-height: 5px;
            border-radius: 99px;
            background: rgba(255, 255, 255, 0.42);
            cursor: pointer;
            flex-shrink: 0;
            transition: background-color 0.2s ease, width 0.2s ease;
        }
        .am-app-topbar:hover .am-app-pill-handle {
            background: rgba(255, 255, 255, 0.72);
            width: 50px;
        }

        /* 歌词或歌单视图下的顶部迷你曲目栏（调高 max-height 防止歌手名被下边框裁切） */
        .am-app-mini-header {
            display: flex;
            align-items: center;
            gap: 12px;
            width: 100%;
            touch-action: none;
            max-height: 0;
            opacity: 0;
            overflow: hidden;
            padding: 0;
            pointer-events: none;
            flex-shrink: 0;
            transition:
                max-height 0.36s cubic-bezier(0.22, 1, 0.36, 1),
                opacity 0.28s ease,
                padding 0.36s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .am-view-app:not([data-tab="cover"]) .am-app-mini-header {
            max-height: 74px;
            opacity: 1;
            padding: 6px 0 12px 0;
            pointer-events: auto;
        }
        .am-app-mini-cover {
            width: 46px;
            height: 46px;
            border-radius: 10px;
            overflow: hidden;
            flex-shrink: 0;
            background: rgba(255, 255, 255, 0.12);
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
        }
        .am-app-mini-cover img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: none;
        }
        .am-app-mini-cover.has-img img {
            display: block;
        }
        .am-app-mini-cover.has-img .am-mini-hdr-fallback {
            display: none;
        }
        .am-app-mini-info {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            justify-content: center;
            cursor: pointer;
        }
        .am-app-mini-title {
            font-size: 14.5px;
            font-weight: 700;
            line-height: 1.25;
            color: #FFFFFF;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .am-app-mini-artist {
            font-size: 12.5px;
            font-weight: 500;
            line-height: 1.25;
            color: rgba(255, 255, 255, 0.62);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            margin-top: 3px;
        }
        .am-app-circle-btn {
            background: rgba(255, 255, 255, 0.14);
            border: none;
            color: rgba(255, 255, 255, 0.9);
            width: 30px;
            height: 30px;
            border-radius: 50%;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: background-color 0.15s ease, transform 0.15s ease;
        }
        .am-app-circle-btn:hover {
            background: rgba(255, 255, 255, 0.24);
        }
        .am-app-circle-btn:active {
            transform: scale(0.9);
        }
        .am-app-circle-btn.is-active {
            background: rgba(255, 255, 255, 0.28);
            color: #FFFFFF;
        }

        /* 中央主舞台区域 */
        .am-app-stage {
            flex: 1;
            min-height: 0;
            width: 100%;
            position: relative;
            overflow: hidden;
            overflow: clip;
        }
        .am-stage-pane {
            position: absolute;
            top: 0; right: 0; bottom: 0; left: 0;
            inset: 0;
            width: 100%;
            height: 100%;
            display: flex;
            flex-direction: column;
            opacity: 0;
            visibility: hidden;
            pointer-events: none;
            transform: translateY(10px) scale(0.98);
            transition:
                opacity 0.36s cubic-bezier(0.22, 1, 0.36, 1),
                transform 0.4s cubic-bezier(0.22, 1, 0.36, 1),
                visibility 0.36s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .am-view-app[data-tab="cover"] .am-pane-cover,
        .am-view-app[data-tab="lyrics"] .am-pane-lyrics,
        .am-view-app[data-tab="library"] .am-pane-library,
        .am-view-app[data-tab="account"] .am-pane-account,
        .am-view-app[data-tab="theme"] .am-pane-theme,
        .am-view-app[data-tab="sources"] .am-pane-sources,
        .am-view-app[data-tab="collect"] .am-pane-collect,
        .am-view-app[data-tab="artist"] .am-pane-artist {
            opacity: 1;
            visibility: visible;
            pointer-events: auto;
            transform: translateY(0) scale(1);
        }
        .am-artist-link {
            cursor: pointer;
            transition: color 0.16s ease, opacity 0.16s ease;
        }
        .am-artist-link:hover {
            color: var(--am-ui-color, #F7F7F9) !important;
            text-decoration: underline;
            text-underline-offset: 2px;
        }

        /* 舞台 1：Apple Music 专辑大封面模式 */
        .am-pane-cover {
            justify-content: space-between;
            align-items: center;
            padding: 8px 0 10px 0;
            touch-action: none;
        }
        .am-big-artwork-wrap {
            flex: 1;
            width: 100%;
            display: flex;
            align-items: center;
            justify-content: center;
            min-height: 0;
            padding: 10px;
        }
        .am-big-artwork {
            width: 100%;
            max-width: 296px;
            aspect-ratio: 1 / 1;
            max-height: 100%;
            border-radius: 18px;
            overflow: hidden;
            background: rgba(255, 255, 255, 0.1);
            box-shadow:
                0 4px 18px rgba(0, 0, 0, 0.13),
                0 0 12px rgba(0, 0, 0, 0.08);
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: default;
            transition:
                transform 0.48s cubic-bezier(0.22, 1, 0.36, 1),
                box-shadow 0.48s ease;
            transform: scale(0.92);
        }
        .am-shell.is-playing .am-big-artwork {
            transform: scale(1);
            box-shadow:
                0 6px 22px rgba(0, 0, 0, 0.16),
                0 0 16px rgba(0, 0, 0, 0.1);
        }
        .am-big-artwork img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: none;
        }
        .am-big-artwork.has-img img {
            display: block;
        }
        .am-big-artwork.has-img .am-big-fallback {
            display: none;
        }
        .am-cover-title-bar {
            width: 100%;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding-top: 8px;
            flex-shrink: 0;
        }
        .am-cover-title-text {
            flex: 1;
            min-width: 0;
        }
        .am-cover-song {
            font-size: 19px;
            font-weight: 700;
            color: #FFFFFF;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            letter-spacing: 0.2px;
        }
        .am-cover-artist {
            font-size: 15px;
            font-weight: 500;
            color: rgba(255, 255, 255, 0.64);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            margin-top: 2px;
        }
        .am-cover-actions {
            display: flex;
            align-items: center;
            gap: 8px;
        }

        /* =========================================================
           舞台 2：干净清爽的原版双语滚动歌词（去掉逐字扫光与重度模糊动效，完美兼容网易云 LRC）
           ========================================================= */
        .am-pane-lyrics {
            position: absolute;
            top: 0; right: 0; bottom: 0; left: 0;
            inset: 0;
            overflow: hidden;
        }
        .am-lyrics-scroll {
            width: 100%;
            height: 100%;
            overflow-y: auto;
            overflow-x: hidden;
            padding: 85px 6px 120px 6px;
            scroll-behavior: smooth;
            scrollbar-width: none;
            contain: layout style;
            mask-image: linear-gradient(180deg, transparent 0%, #000 14%, #000 84%, transparent 100%);
            -webkit-mask-image: linear-gradient(180deg, transparent 0%, #000 14%, #000 84%, transparent 100%);
            touch-action: pan-y;
        }
        .am-lyrics-scroll::-webkit-scrollbar {
            display: none;
        }
        .am-lyric-item {
            font-size: 20px;
            font-weight: 700;
            line-height: 1.36;
            color: var(--am-lyric-idle, rgba(255, 255, 255, 0.36));
            text-shadow: none !important;
            padding: 10px 8px;
            border-radius: 12px;
            cursor: pointer;
            transform-origin: left center;
            transform: scale(0.97);
            transition:
                color 0.3s ease,
                transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
            word-break: break-word;
        }
        .am-lyric-trans {
            font-size: 14px;
            font-weight: 500;
            line-height: 1.42;
            color: var(--am-lyric-trans-idle, rgba(255, 255, 255, 0.28));
            text-shadow: none !important;
            margin-top: 4px;
            transition: color 0.3s ease;
        }
        .am-lyrics-scroll.is-user-scrolling .am-lyric-item {
            color: var(--am-lyric-scroll, rgba(255, 255, 255, 0.68));
        }
        .am-lyrics-scroll.is-user-scrolling .am-lyric-trans {
            color: var(--am-lyric-trans-scroll, rgba(255, 255, 255, 0.52));
        }
        .am-lyric-item:hover {
            color: var(--am-lyric-active, #FFFFFF);
        }
        .am-lyric-item:hover .am-lyric-trans {
            color: var(--am-lyric-trans-active, rgba(255, 255, 255, 0.82));
        }
        .am-lyric-item.is-active {
            color: var(--am-lyric-active, #FFFFFF) !important;
            transform: scale(1.02);
            text-shadow: none !important;
        }
        .am-lyric-item.is-active .am-lyric-trans {
            color: var(--am-lyric-trans-active, rgba(255, 255, 255, 0.82)) !important;
            text-shadow: none !important;
        }
        .am-lyrics-empty {
            height: 100%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 15px;
            font-weight: 600;
            color: rgba(255, 255, 255, 0.45);
            text-align: center;
        }

        /* 舞台 3：曲库管理（顶部只保留「我的歌单 / 全网搜歌 / 云端与日推」三个Tab，去掉账号登录Tab） & 舞台 4：账号登录独立页 & 舞台 5：换源页 & 舞台 6：收藏页 */
        .am-pane-library,
        .am-pane-account,
        .am-pane-theme,
        .am-pane-sources,
        .am-pane-collect,
        .am-pane-artist {
            gap: 8px;
            padding-top: 0;
            overflow: hidden;
        }
        .am-lib-nav {
            display: flex;
            align-items: center;
            justify-content: space-between;
            background: transparent !important;
            border-bottom: 1px solid rgba(255, 255, 255, 0.1);
            padding: 0 2px;
            flex-shrink: 0;
        }
        .am-lib-nav-btn {
            position: relative;
            flex: 1;
            border: none;
            background: transparent !important;
            color: rgba(255, 255, 255, 0.46);
            font-size: 12.5px;
            font-weight: 500;
            padding: 8px 4px 10px 4px;
            cursor: pointer;
            transition: color 0.22s ease;
        }
        .am-lib-nav-btn:hover {
            color: rgba(255, 255, 255, 0.78);
        }
        .am-lib-nav-btn.is-active {
            background: transparent !important;
            color: #FFFFFF;
            font-weight: 700;
        }
        .am-lib-nav-btn.is-active::after {
            content: "";
            position: absolute;
            bottom: -1px;
            left: 28%;
            right: 28%;
            height: 2px;
            border-radius: 99px;
            background: #FFFFFF;
        }

        .am-lib-body {
            flex: 1;
            min-height: 0;
            position: relative;
            overflow-y: auto;
            overflow-x: hidden;
            padding-right: 2px;
            padding-bottom: 12px;
            scrollbar-width: none !important;
            scroll-behavior: smooth;
            contain: layout style;
        }
        .am-subpane {
            display: none;
            flex-direction: column;
            gap: 8px;
            animation: amSubpaneFadeIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .am-subpane.is-active {
            display: flex;
        }
        @keyframes amSubpaneFadeIn {
            from { opacity: 0; transform: translateY(6px); }
            to { opacity: 1; transform: translateY(0); }
        }

        .am-source-sec-hdr {
            font-size: 11.5px;
            font-weight: 700;
            color: rgba(255, 255, 255, 0.52);
            padding: 10px 4px 4px 4px;
            border-bottom: 1px solid rgba(255, 255, 255, 0.1);
            letter-spacing: 0.3px;
            display: flex;
            align-items: center;
            justify-content: space-between;
        }

        .am-toolbar-row {
            display: flex;
            gap: 8px;
            align-items: center;
            position: relative;
            flex-shrink: 0;
        }
        .am-input {
            flex: 1;
            min-width: 0;
            height: 34px;
            padding: 0 11px;
            border-radius: 9px;
            border: none;
            border-bottom: 1px solid rgba(255, 255, 255, 0.22);
            background: rgba(255, 255, 255, 0.08);
            color: #FFFFFF;
            font-size: 13px;
            outline: none;
            user-select: text;
            -webkit-user-select: text;
            transition: background-color 0.2s ease, border-color 0.2s ease;
        }
        .am-input::placeholder {
            color: rgba(255, 255, 255, 0.42);
        }
        .am-input:focus {
            border-bottom-color: rgba(255, 255, 255, 0.75);
            background: rgba(255, 255, 255, 0.14);
        }

        .am-src-switch {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            flex-shrink: 0;
        }
        .am-src-btn {
            border: none;
            background: transparent !important;
            color: rgba(255, 255, 255, 0.45);
            font-size: 12px;
            font-weight: 500;
            padding: 2px 3px;
            cursor: pointer;
            transition: color 0.2s ease;
        }
        .am-src-btn:hover {
            color: rgba(255, 255, 255, 0.78);
        }
        .am-src-btn.is-active {
            color: #FFFFFF;
            font-weight: 700;
        }

        .am-pill-btn {
            height: 30px;
            padding: 0 11px;
            border-radius: 999px;
            border: 1px solid rgba(255, 255, 255, 0.18);
            background: rgba(255, 255, 255, 0.1);
            color: #FFFFFF;
            font-size: 11.5px;
            font-weight: 600;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            cursor: pointer;
            flex-shrink: 0;
            transition: background-color 0.18s ease, transform 0.15s ease;
        }
        .am-pill-btn:hover {
            background: rgba(255, 255, 255, 0.2);
        }
        .am-pill-btn:active {
            transform: scale(0.95);
        }
        .am-pill-btn.is-ghost {
            background: transparent !important;
            border-color: transparent !important;
            color: rgba(255, 255, 255, 0.75);
            padding: 0 6px;
        }
        .am-pill-btn.is-ghost:hover {
            color: #FFFFFF;
        }

        /* 自定义毛玻璃歌单选择下拉组件 */
        .am-custom-select-wrap {
            position: relative;
            display: inline-flex;
            align-items: center;
        }
        .am-custom-select-trigger {
            height: 28px;
            padding: 0 8px;
            border: none;
            background: transparent !important;
            color: #FFFFFF;
            font-size: 12px;
            font-weight: 600;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            cursor: pointer;
            opacity: 0.88;
            transition: opacity 0.18s ease;
        }
        .am-custom-select-trigger:hover {
            opacity: 1;
        }
        .am-custom-select-menu {
            position: absolute;
            top: calc(100% + 4px);
            right: 0;
            min-width: 136px;
            max-width: 210px;
            max-height: 180px;
            overflow-y: auto;
            padding: 5px;
            border-radius: 14px;
            border: 1px solid rgba(255, 255, 255, 0.22);
            background: rgba(36, 36, 42, 0.78);
            backdrop-filter: blur(28px) saturate(190%);
            -webkit-backdrop-filter: blur(28px) saturate(190%);
            box-shadow: 0 10px 26px rgba(0, 0, 0, 0.28);
            display: flex;
            flex-direction: column;
            gap: 2px;
            z-index: 35;
            opacity: 0;
            pointer-events: none;
            transform: translateY(-6px) scale(0.96);
            transition: opacity 0.22s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .am-custom-select-wrap.is-open .am-custom-select-menu {
            opacity: 1;
            pointer-events: auto;
            transform: translateY(0) scale(1);
        }
        .am-custom-select-opt {
            padding: 7px 10px;
            border-radius: 9px;
            font-size: 12px;
            font-weight: 500;
            color: rgba(255, 255, 255, 0.82);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            cursor: pointer;
            transition: background-color 0.15s ease;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .am-custom-select-opt:hover {
            background: rgba(255, 255, 255, 0.14);
            color: #FFFFFF;
        }
        .am-custom-select-opt.is-selected {
            color: #FFFFFF;
            font-weight: 700;
        }

        /* 歌单列表与云端/日推直接展开列表（默认折叠关闭，点击展开） */
        .am-group-section {
            background: transparent !important;
            border: none !important;
            border-bottom: 1px solid rgba(255, 255, 255, 0.1) !important;
            padding: 2px 0;
        }
        .am-group-hdr {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 9px 4px;
            cursor: pointer;
            background: transparent !important;
            font-size: 13px;
            font-weight: 700;
            color: rgba(255, 255, 255, 0.88);
            transition: color 0.18s ease;
        }
        .am-group-hdr:hover {
            color: #FFFFFF;
        }
        .am-group-title {
            display: flex;
            align-items: center;
            gap: 6px;
            flex: 1;
            min-width: 0;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        /* ★ 歌单名称旁的定位按钮：仅保留纯粹简洁的单图标，无文字、无边框、无背景 ★ */
        .am-locate-icon-btn {
            background: transparent !important;
            border: none !important;
            box-shadow: none !important;
            color: rgba(255, 255, 255, 0.62);
            width: 22px;
            height: 22px;
            padding: 0;
            margin-left: 2px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: color 0.18s ease, transform 0.15s ease;
        }
        .am-locate-icon-btn:hover {
            color: #FFFFFF;
        }
        .am-locate-icon-btn:active {
            transform: scale(0.86);
        }

        .am-group-sub {
            font-size: 11px;
            font-weight: 400;
            color: rgba(255, 255, 255, 0.46);
            margin-top: 2px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .am-group-count {
            font-size: 11px;
            font-weight: 500;
            color: rgba(255, 255, 255, 0.45);
            flex-shrink: 0;
        }
        .am-row-actions {
            display: inline-flex;
            align-items: center;
            gap: 2px;
            flex-shrink: 0;
        }
        .am-group-songs-wrapper {
            display: grid;
            grid-template-rows: 1fr;
            transition: grid-template-rows 0.34s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s ease;
            opacity: 1;
        }
        .am-group-songs-wrapper.is-collapsed {
            grid-template-rows: 0fr;
            opacity: 0;
        }
        .am-group-songs {
            overflow: hidden;
            min-height: 0;
            display: flex;
            flex-direction: column;
            padding-left: 10px;
        }
        .am-song-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 8px 6px;
            gap: 8px;
            border-radius: 8px;
            background: transparent !important;
            border-bottom: 1px solid rgba(255, 255, 255, 0.06);
            cursor: pointer;
            transition: opacity 0.15s ease, background-color 0.35s ease;
        }
        .am-song-row:last-child {
            border-bottom: none;
        }
        .am-song-row:hover .am-song-row-title {
            color: #FFFFFF;
        }
        .am-song-row.is-locate-flash {
            animation: amLocateFlash 1.4s ease;
        }
        @keyframes amLocateFlash {
            0%, 100% { background-color: transparent; }
            25%, 60% { background-color: rgba(255, 255, 255, 0.22) !important; }
        }
        .am-song-row-info {
            flex: 1;
            min-width: 0;
        }
        .am-song-row-title {
            font-size: 12.5px;
            font-weight: 500;
            color: rgba(255, 255, 255, 0.82);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            transition: color 0.15s ease;
            display: flex;
            align-items: center;
        }
        .am-song-row.is-current .am-song-row-title {
            color: #FFFFFF;
            font-weight: 700;
        }
        .am-song-row-sub {
            font-size: 11px;
            color: rgba(255, 255, 255, 0.46);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            margin-top: 1px;
        }
        .am-icon-mini-btn {
            background: transparent !important;
            border: none;
            color: rgba(255, 255, 255, 0.42);
            width: 24px;
            height: 24px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: color 0.15s ease, transform 0.15s ease;
        }
        .am-icon-mini-btn:hover {
            color: #FFFFFF;
        }
        .am-icon-mini-btn:active {
            transform: scale(0.86);
        }

        /* 扫码登录区（底部第 4 个按钮专属页面） */
        .am-account-card {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            text-align: center;
            padding: 28px 12px;
            gap: 12px;
            height: 100%;
        }
        .am-qr-box {
            width: 146px;
            height: 146px;
            border-radius: 16px;
            background: #FFFFFF;
            padding: 8px;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
        }
        .am-qr-box img {
            width: 100%;
            height: 100%;
            object-fit: contain;
        }
        .am-user-avatar {
            width: 64px;
            height: 64px;
            border-radius: 50%;
            object-fit: cover;
            border: 2px solid rgba(255, 255, 255, 0.45);
        }
        .am-login-tabs {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 12px;
            padding-bottom: 6px;
            border-bottom: 1px solid var(--am-ui-border-soft, rgba(255, 255, 255, 0.1));
            width: 100%;
            max-width: 280px;
        }
        .am-login-form {
            width: 100%;
            max-width: 268px;
            display: flex;
            flex-direction: column;
            gap: 9px;
            text-align: left;
        }
        .am-login-notice {
            font-size: 11px;
            line-height: 1.5;
            padding: 8px 10px;
            border-radius: 10px;
            background: var(--am-ui-surface, rgba(255, 255, 255, 0.08));
            border: 1px solid var(--am-ui-border, rgba(255, 255, 255, 0.14));
            color: var(--am-ui-muted, rgba(255, 255, 255, 0.68));
            text-align: left;
        }

        /* =========================================================
           Apple Music APP 底部主控区
           - 在大封面主页与歌词页完整显示进度条和播放按钮
           - 在歌单页、账号页、换源页、收藏页自动隐藏进度条与播放按钮下半部分，仅保留最底下四个切换按键
           ========================================================= */
        .am-app-footer {
            display: flex;
            flex-direction: column;
            gap: 10px;
            width: 100%;
            padding-top: 6px;
            flex-shrink: 0;
            touch-action: none;
            transition:
                max-height 0.36s cubic-bezier(0.22, 1, 0.36, 1),
                opacity 0.36s ease,
                padding 0.34s ease;
        }
        .am-app-playback-controls {
            display: flex;
            flex-direction: column;
            gap: 10px;
            width: 100%;
            max-height: 110px;
            opacity: 1;
            overflow: hidden;
            transition:
                max-height 0.38s cubic-bezier(0.22, 1, 0.36, 1),
                opacity 0.32s cubic-bezier(0.22, 1, 0.36, 1),
                margin 0.38s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .am-view-app[data-tab="library"] .am-app-playback-controls,
        .am-view-app[data-tab="account"] .am-app-playback-controls,
        .am-view-app[data-tab="theme"] .am-app-playback-controls,
        .am-view-app[data-tab="sources"] .am-app-playback-controls,
        .am-view-app[data-tab="collect"] .am-app-playback-controls,
        .am-view-app[data-tab="artist"] .am-app-playback-controls {
            max-height: 0 !important;
            opacity: 0 !important;
            margin: 0 !important;
            pointer-events: none !important;
        }

        .am-app-transport {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 2px 10px;
        }
        .am-app-bottom-tabs {
            display: flex;
            align-items: center;
            justify-content: space-around;
            padding-top: 2px;
        }
        .am-bottom-tab-btn {
            background: transparent !important;
            border: none;
            color: rgba(255, 255, 255, 0.42);
            width: 38px;
            height: 32px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: color 0.22s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .am-bottom-tab-btn:hover {
            color: rgba(255, 255, 255, 0.78);
        }
        .am-bottom-tab-btn:active {
            transform: scale(0.88);
        }
        .am-bottom-tab-btn.is-active {
            background: transparent !important;
            color: #FFFFFF !important;
        }

        /* 外观与背景调节面板专用样式 */
        .am-theme-section {
            display: flex;
            flex-direction: column;
            gap: 10px;
            padding: 10px 2px;
            border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        }
        .am-theme-section:last-child {
            border-bottom: none;
        }
        .am-theme-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
        }
        .am-theme-label {
            font-size: 12px;
            font-weight: 600;
            color: rgba(255, 255, 255, 0.88);
            min-width: 62px;
            flex-shrink: 0;
        }
        .am-theme-val {
            font-size: 11px;
            font-weight: 600;
            color: rgba(255, 255, 255, 0.65);
            font-variant-numeric: tabular-nums;
            min-width: 38px;
            text-align: right;
            flex-shrink: 0;
        }
        .am-theme-slider {
            flex: 1;
            -webkit-appearance: none;
            appearance: none;
            height: 4px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.24);
            outline: none;
            cursor: pointer;
        }
        .am-theme-slider::-webkit-slider-thumb {
            -webkit-appearance: none;
            appearance: none;
            width: 14px;
            height: 14px;
            border-radius: 50%;
            background: #FFFFFF;
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
            cursor: pointer;
        }
        .am-color-dots {
            display: flex;
            align-items: center;
            flex-wrap: nowrap;
            justify-content: flex-end;
            gap: 8px;
        }
        .am-color-dot {
            width: 22px;
            height: 22px;
            border-radius: 50%;
            border: 2px solid rgba(255, 255, 255, 0.35);
            cursor: pointer;
            transition: transform 0.15s ease, border-color 0.15s ease;
        }
        .am-color-dot:hover {
            transform: scale(1.12);
        }
        .am-color-dot.is-active {
            border-color: #FFFFFF;
            box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.45);
            transform: scale(1.12);
        }
        /* 调色盘图标触发按钮（替代丑陋的原生 color input） */
        .am-palette-trigger-btn {
            width: 24px;
            height: 24px;
            border-radius: 50%;
            border: 1.5px solid rgba(255, 255, 255, 0.38);
            background: rgba(255, 255, 255, 0.14);
            color: #FFFFFF;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: transform 0.15s ease, background-color 0.18s ease;
        }
        .am-palette-trigger-btn:hover {
            transform: scale(1.1);
            background: rgba(255, 255, 255, 0.24);
        }
        .am-palette-trigger-btn:active {
            transform: scale(0.92);
        }

        /* 适配本组件的自制调色盘弹窗（固定深黑半透明、无磨砂，任何背景主题下文字均清晰可见） */
        .am-color-modal {
            position: fixed;
            top: 0; right: 0; bottom: 0; left: 0;
            inset: 0;
            z-index: 60;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 16px;
            background: rgba(0, 0, 0, 0.36);
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.24s ease;
        }
        .am-color-modal.is-open {
            opacity: 1;
            pointer-events: auto;
        }
        .am-color-modal-card {
            width: 100%;
            max-width: 310px;
            border-radius: 22px;
            padding: 14px 16px 16px 16px;
            background: rgba(24, 24, 28, 0.88);
            border: 1px solid rgba(255, 255, 255, 0.16);
            box-shadow: 0 14px 36px rgba(0, 0, 0, 0.36);
            color: #F7F7F9;
            display: flex;
            flex-direction: column;
            gap: 12px;
            transform: scale(0.94);
            transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .am-color-modal.is-open .am-color-modal-card {
            transform: scale(1);
        }
        .am-color-modal-hdr {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }
        .am-color-modal-title {
            font-size: 13px;
            font-weight: 700;
            color: #FFFFFF;
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }
        .am-cp-sv-box {
            position: relative;
            width: 100%;
            height: 132px;
            border-radius: 12px;
            overflow: hidden;
            cursor: crosshair;
            touch-action: none;
            background: #FF0000;
            box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.16);
        }
        .am-cp-sv-white {
            position: absolute;
            inset: 0;
            background: linear-gradient(90deg, #FFFFFF, rgba(255, 255, 255, 0));
            pointer-events: none;
        }
        .am-cp-sv-black {
            position: absolute;
            inset: 0;
            background: linear-gradient(0deg, #000000, rgba(0, 0, 0, 0));
            pointer-events: none;
        }
        .am-cp-sv-cursor {
            position: absolute;
            width: 16px;
            height: 16px;
            border-radius: 50%;
            border: 2.5px solid #FFFFFF;
            box-shadow: 0 0 0 1.5px rgba(0, 0, 0, 0.45), 0 2px 6px rgba(0, 0, 0, 0.35);
            transform: translate(-50%, -50%);
            pointer-events: none;
            left: 100%;
            top: 0%;
        }
        .am-cp-hue-row {
            display: flex;
            align-items: center;
            gap: 10px;
        }
        .am-cp-preview-swatch {
            width: 28px;
            height: 28px;
            border-radius: 50%;
            border: 2px solid rgba(255, 255, 255, 0.45);
            flex-shrink: 0;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
        }
        .am-cp-hue-slider {
            flex: 1;
            -webkit-appearance: none;
            appearance: none;
            height: 10px;
            border-radius: 999px;
            background: linear-gradient(90deg, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%);
            outline: none;
            cursor: pointer;
        }
        .am-cp-hue-slider::-webkit-slider-thumb {
            -webkit-appearance: none;
            appearance: none;
            width: 16px;
            height: 16px;
            border-radius: 50%;
            background: #FFFFFF;
            border: 1.5px solid rgba(0, 0, 0, 0.25);
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
            cursor: pointer;
        }
        .am-lyric-preview-box {
            padding: 10px 12px;
            border-radius: 12px;
            border: 1px solid rgba(255, 255, 255, 0.12);
            background: rgba(0, 0, 0, 0.1);
            display: flex;
            flex-direction: column;
            gap: 3px;
        }
        .am-lyric-preview-active {
            font-size: 14.5px;
            font-weight: 700;
            color: var(--am-lyric-active, #FFFFFF);
        }
        .am-lyric-preview-trans {
            font-size: 11.5px;
            font-weight: 500;
            color: var(--am-lyric-trans-active, rgba(255, 255, 255, 0.82));
        }
        .am-lyric-preview-idle {
            font-size: 12.5px;
            font-weight: 600;
            color: var(--am-lyric-idle, rgba(255, 255, 255, 0.36));
        }

        /* 顶部毛玻璃轻提示 Toast */
        .am-toast {
            position: absolute;
            top: 12px;
            left: 50%;
            transform: translateX(-50%) translateY(-10px);
            background: rgba(35, 35, 42, 0.88);
            backdrop-filter: blur(20px);
            -webkit-backdrop-filter: blur(20px);
            border: 1px solid rgba(255, 255, 255, 0.22);
            color: #FFFFFF;
            font-size: 11.5px;
            font-weight: 600;
            padding: 6px 15px;
            border-radius: 999px;
            box-shadow: 0 6px 18px rgba(0, 0, 0, 0.22);
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.24s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
            z-index: 50;
            max-width: 90%;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .am-toast.is-on {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
        }

        /* =========================================================
           独立悬浮歌词（平时纯文字无背景无边框；单击弹出与主组件同风格的毛玻璃控制面板）
           ========================================================= */
        .am-shell.is-hidden-for-float {
            opacity: 0 !important;
            visibility: hidden !important;
            pointer-events: none !important;
            transform: translateZ(0) scale(0.92) !important;
        }
        .am-float-lyrics {
            position: fixed;
            top: 62px;
            top: calc(max(62px, env(safe-area-inset-top, 0px) + 20px));
            left: 50%;
            transform: translateX(-50%);
            z-index: 4;
            width: 92vw;
            min-width: 280px;
            max-width: 400px;
            padding: 6px 14px;
            border-radius: 26px;
            background: transparent;
            border: 1px solid transparent;
            box-shadow: none;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            text-align: center;
            gap: 2px;
            pointer-events: none;
            opacity: 0;
            cursor: grab;
            touch-action: none;
            transition:
                opacity 0.26s ease,
                padding 0.28s cubic-bezier(0.22, 1, 0.36, 1),
                background-color 0.28s ease,
                border-color 0.28s ease,
                box-shadow 0.28s ease;
        }
        .am-float-lyrics.is-visible {
            opacity: 1;
            pointer-events: auto;
        }
        .am-float-lyrics.is-dragging {
            transition: none !important;
            cursor: grabbing;
        }
        /* 单击展开悬浮歌词控制面板（固定深黑半透明、无磨砂，浅色自定义背景下也清晰可见） */
        .am-float-lyrics.is-panel-open {
            padding: 12px 16px 14px 16px;
            background: rgba(22, 22, 26, 0.84);
            border-color: rgba(255, 255, 255, 0.16);
            box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28);
            gap: 10px;
        }
        .am-float-top-bar {
            width: 100%;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }
        .am-float-corner-btn {
            background: transparent;
            border: none;
            color: var(--am-float-ui-muted, rgba(255, 255, 255, 0.72));
            width: 26px;
            height: 26px;
            border-radius: 50%;
            display: none;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: color 0.16s ease, transform 0.15s ease;
        }
        .am-float-lyrics.is-panel-open .am-float-corner-btn {
            display: inline-flex;
        }
        .am-float-corner-btn:hover {
            color: var(--am-float-ui-color, #FFFFFF);
        }
        .am-float-corner-btn:active {
            transform: scale(0.88);
        }
        .am-float-lrc-wrap {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 3px;
        }
        .am-float-lrc-main {
            width: 100%;
            font-size: var(--am-float-lrc-size, 16px);
            font-weight: 700;
            line-height: 1.35;
            color: var(--am-float-lrc-color, #F7F7F9);
            text-shadow: var(--am-float-lrc-shadow, none);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            letter-spacing: 0.2px;
        }
        .am-float-lrc-trans {
            width: 100%;
            font-size: calc(var(--am-float-lrc-size, 16px) * 0.76);
            font-weight: 500;
            line-height: 1.3;
            color: var(--am-float-lrc-trans, rgba(247, 247, 249, 0.85));
            text-shadow: var(--am-float-lrc-shadow, none);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .am-float-lrc-trans:empty {
            display: none;
        }
        .am-float-controls {
            display: none;
            flex-direction: column;
            gap: 10px;
            width: 100%;
            padding-top: 2px;
        }
        .am-float-lyrics.is-panel-open .am-float-controls {
            display: flex;
        }
        .am-float-transport {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 26px;
            width: 100%;
        }
        .am-float-ctrl-btn {
            background: transparent;
            border: none;
            color: var(--am-float-ui-color, #F7F7F9);
            width: 34px;
            height: 34px;
            border-radius: 50%;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: opacity 0.16s ease, transform 0.15s ease;
        }
        .am-float-ctrl-btn:hover {
            opacity: 0.85;
        }
        .am-float-ctrl-btn:active {
            transform: scale(0.88);
        }
        .am-float-ctrl-btn.is-play {
            width: 40px;
            height: 40px;
            background: var(--am-float-ui-surface, rgba(255, 255, 255, 0.14));
            border: 1px solid var(--am-float-ui-border, rgba(255, 255, 255, 0.2));
        }
        .am-float-style-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            width: 100%;
            padding-top: 8px;
            border-top: 1px solid var(--am-float-ui-border, rgba(255, 255, 255, 0.12));
        }
        .am-float-size-btns {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
        }
        .am-float-size-btn {
            background: transparent;
            border: none;
            color: var(--am-float-ui-color, #F7F7F9);
            font-size: 13px;
            font-weight: 700;
            padding: 4px 7px;
            border-radius: 8px;
            cursor: pointer;
            transition: background-color 0.15s ease, transform 0.14s ease;
        }
        .am-float-size-btn:hover {
            background: var(--am-float-ui-surface, rgba(255, 255, 255, 0.12));
        }
        .am-float-size-btn:active {
            transform: scale(0.9);
        }
    `;
    shadow.appendChild(styleEl);

    // 7. 构建 DOM 结构
    const backdrop = targetDoc.createElement('div');
    backdrop.className = 'am-backdrop';
    shadow.appendChild(backdrop);

    const shell = targetDoc.createElement('div');
    shell.className = 'am-shell';
    shell.setAttribute('data-view', 'mini');
    shell.style.setProperty('--am-safe-vh', `${maxViewportHeight}px`);

    function resetShellCenter() {
        shell.style.left = '';
        shell.style.right = '';
        shell.style.marginLeft = '';
        shell.style.marginRight = '';
    }

    function getTargetShellBounds(mode = STATE.view) {
        const vw = targetWin.innerWidth || targetDoc.documentElement.clientWidth || 360;
        const vh = targetWin.innerHeight || targetDoc.documentElement.clientHeight || 640;
        if (mode === 'app') {
            const w = Math.min(vw - 16, Math.max(296, Math.min(420, vw * 0.92)));
            const h = Math.min(vh - 24, Math.max(460, Math.min(700, maxViewportHeight * 0.86)));
            return { vw, vh, w, h };
        }
        if (mode === 'island') {
            const w = Math.min(vw - 16, Math.max(280, Math.min(388, vw * 0.92)));
            return { vw, vh, w, h: 196 };
        }
        const w = Math.min(vw - 16, Math.max(192, Math.min(224, vw * 0.56)));
        return { vw, vh, w, h: 44 };
    }

    function clampShellPosition(mode = STATE.view) {
        const { vw, vh, w, h } = getTargetShellBounds(mode);
        if (shell.style.top) {
            const curTop = parseFloat(shell.style.top);
            if (isFinite(curTop)) {
                const maxTop = Math.max(6, vh - h - 6);
                shell.style.top = `${Math.round(Math.max(6, Math.min(maxTop, curTop)))}px`;
            }
        }
        if (shell.style.left) {
            const curLeft = parseFloat(shell.style.left);
            if (isFinite(curLeft)) {
                const maxLeft = Math.max(8, vw - w - 8);
                if (maxLeft <= 12) {
                    resetShellCenter();
                } else {
                    shell.style.left = `${Math.round(Math.max(8, Math.min(maxLeft, curLeft)))}px`;
                    shell.style.right = 'auto';
                    shell.style.marginLeft = '0';
                    shell.style.marginRight = '0';
                }
            }
        }
    }

    targetWin.__amLastW = targetWin.innerWidth || 0;
    addGlobalListener(targetWin, 'resize', () => {
        const curW = targetWin.innerWidth || 0;
        const curH = targetWin.innerHeight || 0;
        if (curW > 820) {
            maxViewportHeight = Math.max(curH, 480);
            targetWin.__amLastW = curW;
            shell.style.setProperty('--am-safe-vh', `${maxViewportHeight}px`);
        } else if (curH > maxViewportHeight || Math.abs(curW - (targetWin.__amLastW || curW)) > 60) {
            maxViewportHeight = Math.max(curH, 560);
            targetWin.__amLastW = curW;
            shell.style.setProperty('--am-safe-vh', `${maxViewportHeight}px`);
        }
        clampShellPosition(STATE.view);
    });

    try {
        const savedPos = JSON.parse(targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.POS) || 'null');
        if (savedPos && typeof savedPos.top === 'number') {
            shell.style.top = `${Math.round(savedPos.top)}px`;
            clampShellPosition('mini');
        }
    } catch (e) {}
    shell.classList.toggle('force-hide', !STATE.visible);

    shell.innerHTML = `
        <div class="am-ambient-bg" id="am-ambient-bg"></div>
        <div class="am-custom-bg-layer" id="am-custom-bg-layer">
            <img class="am-custom-bg-img" id="am-custom-bg-img" alt="">
        </div>
        <div class="am-bg-overlay-layer" id="am-bg-overlay-layer"></div>

        <div class="am-toast" id="am-toast"></div>

        <!-- 状态 1：迷你灵动岛胶囊 -->
        <div class="am-view-layer am-view-mini" id="am-view-mini">
            <div class="am-mini-cover" id="am-mini-cover">
                <img id="am-mini-img" alt="">
                <span class="am-mini-fallback">${ICONS.appleMusic}</span>
            </div>
            <div class="am-mini-text">
                <span class="am-mini-status" id="am-mini-status">正在播放</span>
                <span class="am-mini-title" id="am-mini-title">Apple Music</span>
            </div>
            <div class="am-mini-right">
                <div class="am-waveform" title="音频律动">
                    <span></span><span></span><span></span><span></span><span></span>
                </div>
                <button class="am-mini-play-btn" id="am-mini-play" title="播放/暂停">${ICONS.play}</button>
            </div>
        </div>

        <!-- 状态 2：展开灵动岛卡片 -->
        <div class="am-view-layer am-view-island" id="am-view-island">
            <div class="am-island-top">
                <div class="am-island-cover" id="am-island-cover" title="点击进入 Apple Music 完整页面">
                    <img id="am-island-img" alt="">
                    <span class="am-island-fallback">${ICONS.appleMusic}</span>
                </div>
                <div class="am-island-meta" id="am-island-meta" title="点击进入 Apple Music 完整页面">
                    <div class="am-island-title-row" id="am-island-title">未选择曲目</div>
                    <div class="am-island-lyric-row" id="am-island-lyric">点击右侧展开按钮打开曲库与歌词</div>
                </div>
                <div class="am-island-top-right">
                    <div class="am-waveform">
                        <span></span><span></span><span></span><span></span><span></span>
                    </div>
                    <button class="am-ctrl-btn is-primary-icon" id="am-island-collapse" title="收起为迷你灵动岛" style="width:28px;height:28px;">${ICONS.collapseIsland}</button>
                </div>
            </div>

            <div class="am-progress-row">
                <span class="am-time-label" id="am-island-cur">0:00</span>
                <div class="am-prog-track-wrap" id="am-island-prog">
                    <div class="am-prog-track">
                        <div class="am-prog-fill" id="am-island-fill"></div>
                    </div>
                </div>
                <span class="am-time-label is-right" id="am-island-rem">-0:00</span>
            </div>

            <div class="am-island-controls">
                <button class="am-ctrl-btn is-primary-icon" id="am-island-fav" title="收藏歌曲至网易云APP歌单或本地歌单">${ICONS.starOutline}</button>
                <button class="am-ctrl-btn is-primary-icon" id="am-island-prev" title="上一首">${ICONS.prev}</button>
                <button class="am-ctrl-btn is-play" id="am-island-play" title="播放/暂停">${ICONS.play}</button>
                <button class="am-ctrl-btn is-primary-icon" id="am-island-next" title="下一首">${ICONS.next}</button>
                <button class="am-ctrl-btn is-primary-icon" id="am-island-expand" title="放大为 Apple Music 完整界面">${ICONS.expandApp}</button>
            </div>
        </div>

        <!-- 状态 3：放大版 Apple Music APP 界面 -->
        <div class="am-view-layer am-view-app" id="am-view-app" data-tab="cover">
            <!-- 顶部固定收起横线（高度充足、清晰可见，点击收起页面） -->
            <div class="am-app-topbar" id="am-app-topbar-close" title="点击收起至顶部灵动岛">
                <div class="am-app-pill-handle" id="am-app-pill-close"></div>
            </div>

            <!-- 歌词/曲库/账号/换源/收藏模式下的顶部迷你歌曲信息栏 -->
            <div class="am-app-mini-header">
                <div class="am-app-mini-cover" id="am-app-mini-cover" title="点击切换回大封面">
                    <img id="am-app-mini-img" alt="">
                    <span class="am-mini-hdr-fallback">${ICONS.appleMusic}</span>
                </div>
                <div class="am-app-mini-info" id="am-app-mini-info">
                    <div class="am-app-mini-title" id="am-app-mini-title">未选择曲目</div>
                    <div class="am-app-mini-artist am-artist-link" id="am-app-mini-artist" title="点击查看歌手全部歌曲">Apple Music</div>
                </div>
                <button class="am-app-circle-btn" id="am-app-mini-fav" title="收藏至网易云APP歌单或本地歌单">${ICONS.starOutline}</button>
                <button class="am-app-circle-btn" id="am-app-mini-more" title="在歌词页面与歌单功能页之间快速来回切换">${ICONS.dots}</button>
            </div>

            <!-- 中央主舞台 -->
            <div class="am-app-stage">
                <!-- 1. 大封面主页 -->
                <div class="am-stage-pane am-pane-cover">
                    <div class="am-big-artwork-wrap">
                        <div class="am-big-artwork" id="am-big-artwork">
                            <img id="am-big-img" alt="">
                            <span class="am-big-fallback" style="transform:scale(2.2);">${ICONS.appleMusic}</span>
                        </div>
                    </div>
                    <div class="am-cover-title-bar">
                        <div class="am-cover-title-text">
                            <div class="am-cover-song" id="am-app-song">未选择曲目</div>
                            <div class="am-cover-artist am-artist-link" id="am-app-artist" title="点击查看歌手全部歌曲">Apple Music</div>
                        </div>
                        <div class="am-cover-actions">
                            <button class="am-app-circle-btn" id="am-app-fav" title="收藏至网易云APP歌单或本地歌单">${ICONS.starOutline}</button>
                            <button class="am-app-circle-btn" id="am-app-more" title="打开歌单与搜歌页">${ICONS.dots}</button>
                        </div>
                    </div>
                </div>

                <!-- 2. 普通清爽双语滚动歌词页（已移除不兼容网易云歌词的动效） -->
                <div class="am-stage-pane am-pane-lyrics" id="am-pane-lyrics">
                    <div class="am-lyrics-scroll" id="am-lyrics-scroll">
                        <div class="am-lyrics-empty">暂无歌词 · 点击任意歌词行可跳转播放</div>
                    </div>
                </div>

                <!-- 3. 歌单、搜歌与云端日推页（顶部Tab仅保留三个，账号登录已独立至底部第4个图标按钮） -->
                <div class="am-stage-pane am-pane-library">
                    <div class="am-lib-nav">
                        <button class="am-lib-nav-btn is-active" data-subtab="playlists">我的歌单</button>
                        <button class="am-lib-nav-btn" data-subtab="search">全网搜歌</button>
                        <button class="am-lib-nav-btn" data-subtab="cloud">云端与日推</button>
                    </div>

                    <div class="am-lib-body" id="am-lib-body">
                        <!-- 子页 A：自建歌单与本地播放列表（默认折叠关闭） -->
                        <div class="am-subpane is-active" id="am-sub-playlists">
                            <div class="am-toolbar-row">
                                <input type="text" class="am-input" id="am-new-pl-input" placeholder="新建自建歌单名称...">
                                <button class="am-pill-btn is-ghost" id="am-new-pl-btn">${ICONS.folderPlus}<span>新建</span></button>
                            </div>
                            <div class="am-toolbar-row">
                                <input type="text" class="am-input" id="am-direct-url-input" placeholder="粘贴音频直链、网易云ID或B站BV号/链接...">
                                <button class="am-pill-btn is-ghost" id="am-direct-url-btn">${ICONS.plus}<span>添加</span></button>
                            </div>
                            <div id="am-playlist-groups" style="display:flex;flex-direction:column;margin-top:2px;"></div>
                        </div>

                        <!-- 子页 B：全网搜歌 -->
                        <div class="am-subpane" id="am-sub-search">
                            <div class="am-toolbar-row">
                                <input type="text" class="am-input" id="am-search-input" placeholder="搜索歌名、歌手或 B站视频/BV号...">
                                <button class="am-pill-btn is-ghost" id="am-search-btn">${ICONS.search}</button>
                            </div>
                            <div class="am-toolbar-row am-toolbar-hint" style="justify-content:space-between;font-size:11.5px;color:var(--am-ui-muted, rgba(255,255,255,0.62));border-bottom:1px solid var(--am-ui-border-soft, rgba(255,255,255,0.09));padding-bottom:5px;gap:6px;">
                                <div class="am-src-switch" id="am-src-switch" style="gap:7px;">
                                    <button type="button" class="am-src-btn ${STATE.searchSource === 'netease' ? 'is-active' : ''}" data-src="netease" title="默认网易云曲库">网易云</button>
                                    <button type="button" class="am-src-btn ${STATE.searchSource === 'qq' ? 'is-active' : ''}" data-src="qq" title="公开 QQ 音乐接口">QQ</button>
                                    <button type="button" class="am-src-btn ${STATE.searchSource === 'bilibili' ? 'is-active' : ''}" data-src="bilibili" title="搜B站视频/音频（锁定B站纯音频播放）">B站</button>
                                    <button type="button" class="am-src-btn ${STATE.searchSource === 'all' ? 'is-active' : ''}" data-src="all" title="全网多源聚合搜索">聚合</button>
                                </div>
                                <div class="am-custom-select-wrap" id="am-group-select-wrap" title="搜索结果添加至该本地歌单">
                                    <button type="button" class="am-custom-select-trigger" id="am-group-select-trigger">
                                        <span id="am-group-select-label">默认歌单</span>
                                        ${ICONS.chevronDown}
                                    </button>
                                    <div class="am-custom-select-menu" id="am-group-select-menu"></div>
                                </div>
                            </div>
                            <div id="am-search-results" style="display:flex;flex-direction:column;">
                                <div style="text-align:center;padding:36px 10px;color:var(--am-ui-subtle, rgba(255,255,255,0.45));font-size:12px;">支持网易云 / QQ / B站视频转音频 / 聚合检索</div>
                            </div>
                        </div>

                        <!-- 子页 C：网易云账户歌单 & 每日推荐（默认全部折叠关闭，点击展开收听） -->
                        <div class="am-subpane" id="am-sub-cloud">
                            <div class="am-toolbar-row" style="justify-content:space-between;border-bottom:1px solid var(--am-ui-border-soft, rgba(255,255,255,0.09));padding-bottom:6px;">
                                <div class="am-src-switch" id="am-cloud-mode-switch">
                                    <button type="button" class="am-src-btn is-active" data-cmode="user">我的云歌单</button>
                                    <button type="button" class="am-src-btn" data-cmode="daily">每日推荐</button>
                                    <button type="button" class="am-src-btn" data-cmode="artists">收藏歌手</button>
                                </div>
                                <button class="am-pill-btn is-ghost" id="am-cloud-refresh-btn" style="height:26px;">${ICONS.refresh}<span>刷新</span></button>
                            </div>
                            <div class="am-toolbar-row" id="am-uid-row">
                                <input type="text" class="am-input" id="am-uid-input" placeholder="输入任意网易云 UID 展开公开歌单...">
                                <button class="am-pill-btn is-ghost" id="am-uid-fetch-btn">读取</button>
                            </div>
                            <div id="am-cloud-list" style="display:flex;flex-direction:column;"></div>
                        </div>
                    </div>
                </div>

                <!-- 4. 独立个人主页与网易云扫码登录页（由底部第 4 个按钮直接进入，内含外观与背景设置与数据导入导出入口） -->
                <div class="am-stage-pane am-pane-account">
                    <input type="file" id="am-backup-file-input" accept=".json,application/json" style="display:none;">
                    <div class="am-lib-body" id="am-account-box"></div>
                </div>

                <!-- 4-B. 外观与背景自定义设置页（支持默认毛玻璃 / 上传图片调参 / 纯色背景 / 歌词与文字配色） -->
                <div class="am-stage-pane am-pane-theme">
                    <div class="am-toolbar-row" style="justify-content:space-between;border-bottom:1px solid var(--am-ui-border, rgba(255,255,255,0.14));padding-bottom:8px;">
                        <span class="am-pane-header-title am-text-strong" style="font-size:13px;font-weight:700;">外观与背景设置</span>
                        <div style="display:inline-flex;gap:6px;">
                            <button class="am-pill-btn is-ghost" id="am-theme-reset-btn" style="height:24px;">恢复默认</button>
                            <button class="am-pill-btn is-ghost" id="am-theme-close-btn" style="height:24px;">${ICONS.close}</button>
                        </div>
                    </div>
                    <div class="am-lib-body" id="am-theme-body">
                        <!-- 背景模式切换 -->
                        <div class="am-theme-section">
                            <div class="am-theme-row">
                                <span class="am-theme-label">背景模式</span>
                                <div class="am-src-switch" id="am-bg-mode-switch">
                                    <button type="button" class="am-src-btn" data-bgmode="ambient">默认毛玻璃</button>
                                    <button type="button" class="am-src-btn" data-bgmode="image">自定义图片</button>
                                    <button type="button" class="am-src-btn" data-bgmode="solid">纯色背景</button>
                                </div>
                            </div>
                        </div>

                        <!-- 自定义图片上传与直链区 -->
                        <div class="am-theme-section" id="am-theme-image-panel" style="display:none;">
                            <div class="am-toolbar-row">
                                <input type="file" id="am-bg-file-input" accept="image/*" style="display:none;">
                                <button type="button" class="am-pill-btn" id="am-bg-upload-btn" style="flex:1;height:32px;">${ICONS.uploadImg}<span>从本地相册上传图片</span></button>
                                <button type="button" class="am-pill-btn is-ghost" id="am-bg-clear-img-btn" style="height:32px;">清除</button>
                            </div>
                            <div class="am-toolbar-row">
                                <input type="text" class="am-input" id="am-bg-url-input" placeholder="或粘贴网络图片直链 URL...">
                                <button type="button" class="am-pill-btn is-ghost" id="am-bg-url-apply-btn">应用</button>
                            </div>
                            <div class="am-theme-row">
                                <span class="am-theme-label">图片大小</span>
                                <input type="range" class="am-theme-slider" id="am-sl-scale" min="60" max="250" step="1">
                                <span class="am-theme-val" id="am-val-scale">100%</span>
                            </div>
                            <div class="am-theme-row">
                                <span class="am-theme-label">左右位置</span>
                                <input type="range" class="am-theme-slider" id="am-sl-posx" min="0" max="100" step="1">
                                <span class="am-theme-val" id="am-val-posx">50%</span>
                            </div>
                            <div class="am-theme-row">
                                <span class="am-theme-label">上下位置</span>
                                <input type="range" class="am-theme-slider" id="am-sl-posy" min="0" max="100" step="1">
                                <span class="am-theme-val" id="am-val-posy">50%</span>
                            </div>
                            <div class="am-theme-row">
                                <span class="am-theme-label">边缘羽化</span>
                                <input type="range" class="am-theme-slider" id="am-sl-feather" min="0" max="100" step="1">
                                <span class="am-theme-val" id="am-val-feather">0%</span>
                            </div>
                        </div>

                        <!-- 纯色背景选择区（精简 4 个低饱和预设 + 调色盘，单行清爽排版） -->
                        <div class="am-theme-section" id="am-theme-solid-panel" style="display:none;">
                            <div class="am-theme-row">
                                <span class="am-theme-label">纯色背景</span>
                                <div class="am-color-dots" id="am-solid-dots">
                                    <span class="am-color-dot" data-color="#F4F1EA" style="background:#F4F1EA;" title="燕麦奶白"></span>
                                    <span class="am-color-dot" data-color="#E6D9DC" style="background:#E6D9DC;" title="低饱和雾粉"></span>
                                    <span class="am-color-dot" data-color="#D8E2DC" style="background:#D8E2DC;" title="低饱和雾绿"></span>
                                    <span class="am-color-dot" data-color="#26282E" style="background:#26282E;" title="深空灰黑"></span>
                                    <button type="button" class="am-palette-trigger-btn" id="am-solid-palette-btn" title="调色盘：自定义纯色或输入色号">${ICONS.palette}</button>
                                </div>
                            </div>
                        </div>

                        <!-- 通用视觉参数（明亮程度 / 磨砂度 / 透明度 + 独立背景遮罩颜色与浓度） -->
                        <div class="am-theme-section">
                            <div class="am-theme-row">
                                <span class="am-theme-label">明亮程度</span>
                                <input type="range" class="am-theme-slider" id="am-sl-brightness" min="20" max="180" step="1">
                                <span class="am-theme-val" id="am-val-brightness">100%</span>
                            </div>
                            <div class="am-theme-row">
                                <span class="am-theme-label">磨砂模糊</span>
                                <input type="range" class="am-theme-slider" id="am-sl-blur" min="0" max="50" step="1">
                                <span class="am-theme-val" id="am-val-blur">38px</span>
                            </div>
                            <div class="am-theme-row">
                                <span class="am-theme-label">背景透明</span>
                                <input type="range" class="am-theme-slider" id="am-sl-opacity" min="10" max="100" step="1">
                                <span class="am-theme-val" id="am-val-opacity">76%</span>
                            </div>
                            <div class="am-theme-row">
                                <span class="am-theme-label">遮罩浓度</span>
                                <input type="range" class="am-theme-slider" id="am-sl-overlay-op" min="0" max="85" step="1">
                                <span class="am-theme-val" id="am-val-overlay-op">18%</span>
                            </div>
                            <div class="am-theme-row">
                                <span class="am-theme-label">遮罩颜色</span>
                                <div class="am-color-dots" id="am-overlay-dots">
                                    <span class="am-color-dot" data-ocolor="#1E1E22" style="background:#1E1E22;" title="柔黑遮罩"></span>
                                    <span class="am-color-dot" data-ocolor="#F4F1EA" style="background:#F4F1EA;" title="奶白柔雾"></span>
                                    <span class="am-color-dot" data-ocolor="#7A767B" style="background:#7A767B;" title="烟灰遮罩"></span>
                                    <span class="am-color-dot" data-ocolor="#E8DDD6" style="background:#E8DDD6;" title="暖杏柔雾"></span>
                                    <button type="button" class="am-palette-trigger-btn" id="am-overlay-palette-btn" title="调色盘：自定义遮罩颜色或输入色号">${ICONS.palette}</button>
                                </div>
                            </div>
                        </div>

                        <!-- 界面 UI 配色与歌词颜色（均支持 4 个低饱和备选色 + 自由调色盘） -->
                        <div class="am-theme-section">
                            <div class="am-theme-row">
                                <span class="am-theme-label">界面配色</span>
                                <div class="am-color-dots" id="am-ui-dots">
                                    <span class="am-color-dot" data-ucolor="#F7F7F9" style="background:#F7F7F9;" title="柔白"></span>
                                    <span class="am-color-dot" data-ucolor="#2C2C30" style="background:#2C2C30;" title="炭灰黑"></span>
                                    <span class="am-color-dot" data-ucolor="#D9B8C4" style="background:#D9B8C4;" title="低饱和灰粉"></span>
                                    <span class="am-color-dot" data-ucolor="#B5C7D3" style="background:#B5C7D3;" title="低饱和雾蓝"></span>
                                    <button type="button" class="am-palette-trigger-btn" id="am-ui-palette-btn" title="调色盘：自定义界面文字、图标与进度条颜色">${ICONS.palette}</button>
                                </div>
                            </div>
                            <div class="am-theme-row">
                                <span class="am-theme-label">悬浮歌词</span>
                                <div class="am-src-switch" id="am-float-lrc-switch">
                                    <button type="button" class="am-src-btn" data-flrc="off">关闭(灵动岛)</button>
                                    <button type="button" class="am-src-btn" data-flrc="on">开启(替代灵动岛)</button>
                                </div>
                            </div>
                            <div class="am-theme-row">
                                <span class="am-theme-label">歌词颜色</span>
                                <div class="am-color-dots" id="am-lyric-dots">
                                    <span class="am-color-dot" data-lcolor="#F7F7F9" style="background:#F7F7F9;" title="柔白"></span>
                                    <span class="am-color-dot" data-lcolor="#2C2C30" style="background:#2C2C30;" title="炭灰黑"></span>
                                    <span class="am-color-dot" data-lcolor="#E0C2CC" style="background:#E0C2CC;" title="低饱和浅雾粉"></span>
                                    <span class="am-color-dot" data-lcolor="#C4D4CA" style="background:#C4D4CA;" title="低饱和浅雾绿"></span>
                                    <button type="button" class="am-palette-trigger-btn" id="am-lyric-palette-btn" title="调色盘：自定义歌词颜色或输入色号">${ICONS.palette}</button>
                                </div>
                            </div>
                            <div class="am-lyric-preview-box">
                                <div class="am-lyric-preview-active">正在高亮播放的歌词预览</div>
                                <div class="am-lyric-preview-trans">双语中文翻译实时预览效果</div>
                                <div class="am-lyric-preview-idle">未播放到的普通歌词效果</div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- 5. 当前歌曲多渠道音源手动切换页 -->
                <div class="am-stage-pane am-pane-sources">
                    <div class="am-toolbar-row" style="justify-content:space-between;border-bottom:1px solid var(--am-ui-border, rgba(255,255,255,0.14));padding-bottom:8px;">
                        <span class="am-pane-header-title am-text-strong" style="font-size:13px;font-weight:700;">切换当前歌曲音源渠道</span>
                        <div style="display:inline-flex;gap:6px;">
                            <button class="am-pill-btn is-ghost" id="am-source-refresh-btn" style="height:24px;">${ICONS.refresh}<span>重搜</span></button>
                            <button class="am-pill-btn is-ghost" id="am-source-close-btn" style="height:24px;">${ICONS.close}</button>
                        </div>
                    </div>
                    <div class="am-lib-body" id="am-source-candidates-body"></div>
                </div>

                <!-- 6. 星标收藏按钮触发：收藏歌曲至网易云 APP 云端歌单或本地歌单 -->
                <div class="am-stage-pane am-pane-collect">
                    <div class="am-toolbar-row" style="justify-content:space-between;border-bottom:1px solid var(--am-ui-border, rgba(255,255,255,0.14));padding-bottom:8px;">
                        <span class="am-pane-header-title am-text-strong" style="font-size:13px;font-weight:700;" id="am-collect-title">收藏歌曲至歌单</span>
                        <button class="am-pill-btn is-ghost" id="am-collect-close-btn" style="height:24px;">${ICONS.close}</button>
                    </div>
                    <div class="am-lib-body" id="am-collect-body"></div>
                </div>

                <!-- 7. 极简歌手全部歌曲页（无头像、无背景，支持热门/最新排序与一键收藏歌手至网易云 APP） -->
                <div class="am-stage-pane am-pane-artist">
                    <div class="am-toolbar-row" style="justify-content:space-between;border-bottom:1px solid var(--am-ui-border, rgba(255,255,255,0.14));padding-bottom:8px;">
                        <span class="am-pane-header-title am-text-strong" style="font-size:13.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1;" id="am-artist-page-title">歌手歌曲</span>
                        <div style="display:inline-flex;align-items:center;gap:6px;flex-shrink:0;">
                            <div class="am-src-switch" id="am-artist-order-switch" style="gap:6px;">
                                <button type="button" class="am-src-btn is-active" data-aorder="hot">热门</button>
                                <button type="button" class="am-src-btn" data-aorder="time">最新</button>
                            </div>
                            <button type="button" class="am-pill-btn is-ghost" id="am-artist-sub-btn" style="height:24px;font-size:11.5px;" title="收藏或取消收藏该歌手（与网易云 APP 互通）">${ICONS.starOutline}<span>收藏</span></button>
                            <button type="button" class="am-pill-btn is-ghost" id="am-artist-close-btn" style="height:24px;">${ICONS.close}</button>
                        </div>
                    </div>
                    <div class="am-lib-body" id="am-artist-songs-body"></div>
                </div>
            </div>

            <!-- 底部 Apple Music 控制面板（在歌单/账号/换源/收藏页面时自动隐藏下半部分进度条与播放按钮，仅留最底下四个切换按钮） -->
            <div class="am-app-footer" id="am-app-footer">
                <div class="am-app-playback-controls" id="am-app-playback-controls">
                    <div class="am-progress-row">
                        <span class="am-time-label" id="am-app-cur">0:00</span>
                        <div class="am-prog-track-wrap" id="am-app-prog">
                            <div class="am-prog-track">
                                <div class="am-prog-fill" id="am-app-fill"></div>
                            </div>
                        </div>
                        <span class="am-time-label is-right" id="am-app-rem">-0:00</span>
                    </div>

                    <div class="am-app-transport">
                        <button class="am-ctrl-btn is-accent" id="am-app-mode" title="点击切换：顺序播放 / 随机播放 / 单曲循环">${ICONS.repeat}</button>
                        <button class="am-ctrl-btn is-primary-icon" id="am-app-prev" title="上一首">${ICONS.prev}</button>
                        <button class="am-ctrl-btn is-play" id="am-app-play" title="播放/暂停">${ICONS.play}</button>
                        <button class="am-ctrl-btn is-primary-icon" id="am-app-next" title="下一首">${ICONS.next}</button>
                        <button class="am-ctrl-btn" id="am-app-source-btn" title="切换当前歌曲音源渠道（网易云 / 其他平台版本）">${ICONS.sourceSwitch}</button>
                    </div>
                </div>

                <!-- 底部四个切换按钮一排：1. 大封面主页 | 2. 歌词页面 | 3. 歌单与搜歌页面 | 4. 个人登录主页 -->
                <div class="am-app-bottom-tabs">
                    <button class="am-bottom-tab-btn is-active" id="am-tab-cover-btn" title="专辑大封面主页">${ICONS.airplay}</button>
                    <button class="am-bottom-tab-btn" id="am-tab-lyrics-btn" title="双语歌词页面">${ICONS.lyricsBubble}</button>
                    <button class="am-bottom-tab-btn" id="am-tab-queue-btn" title="歌单与搜歌页面">${ICONS.listQueue}</button>
                    <button class="am-bottom-tab-btn" id="am-tab-profile-btn" title="个人主页与账号登录">${ICONS.user}</button>
                </div>
            </div>
        </div>
    `;
    shadow.appendChild(shell);

    // 创建独立悬浮歌词（平时纯文字无背景无边框；单击弹出控制面板调播放、字号与颜色）
    const floatLyricsEl = targetDoc.createElement('div');
    floatLyricsEl.className = 'am-float-lyrics';
    floatLyricsEl.id = 'am-float-lyrics';
    floatLyricsEl.innerHTML = `
        <div class="am-float-top-bar">
            <button type="button" class="am-float-corner-btn" id="am-fl-open-app" title="展开完整播放器">${ICONS.expandApp}</button>
            <div class="am-float-lrc-wrap" id="am-float-lrc-wrap" title="单击展开控制栏 · 按住上下拖动">
                <div class="am-float-lrc-main" id="am-float-lrc-main">Apple Music</div>
                <div class="am-float-lrc-trans" id="am-float-lrc-trans"></div>
            </div>
            <button type="button" class="am-float-corner-btn" id="am-fl-close-float" title="关闭悬浮歌词，切回灵动岛">${ICONS.close}</button>
        </div>
        <div class="am-float-controls" id="am-float-controls">
            <div class="am-float-transport">
                <button type="button" class="am-float-ctrl-btn" id="am-fl-prev" title="上一首">${ICONS.prev}</button>
                <button type="button" class="am-float-ctrl-btn is-play" id="am-fl-play" title="播放/暂停">${ICONS.play}</button>
                <button type="button" class="am-float-ctrl-btn" id="am-fl-next" title="下一首">${ICONS.next}</button>
            </div>
            <div class="am-float-style-row">
                <div class="am-color-dots" id="am-fl-color-dots">
                    <span class="am-color-dot" data-flcolor="#F7F7F9" style="background:#F7F7F9;" title="柔白"></span>
                    <span class="am-color-dot" data-flcolor="#2C2C30" style="background:#2C2C30;" title="炭灰黑"></span>
                    <span class="am-color-dot" data-flcolor="#E0C2CC" style="background:#E0C2CC;" title="低饱和浅雾粉"></span>
                    <span class="am-color-dot" data-flcolor="#B5C7D3" style="background:#B5C7D3;" title="低饱和雾蓝"></span>
                    <button type="button" class="am-palette-trigger-btn" id="am-fl-palette-btn" title="调色盘：自定义悬浮歌词颜色或输入色号">${ICONS.palette}</button>
                </div>
                <div class="am-float-size-btns">
                    <button type="button" class="am-float-size-btn" id="am-fl-size-dec" title="缩小歌词字号">T-</button>
                    <button type="button" class="am-float-size-btn" id="am-fl-size-inc" title="放大歌词字号">T+</button>
                </div>
            </div>
        </div>
    `;
    try {
        const savedFloatPos = JSON.parse(targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.FLOAT_LRC_POS) || 'null');
        if (savedFloatPos && typeof savedFloatPos.top === 'number') {
            floatLyricsEl.style.top = Math.max(12, Math.min(targetWin.innerHeight - 64, savedFloatPos.top)) + 'px';
        }
    } catch (e) {}
    shadow.appendChild(floatLyricsEl);

    // 将自制毛玻璃调色盘弹窗挂载到 shadow 顶层，确保在外观设置页和悬浮歌词控制栏中都能正常弹出
    const colorModalWrap = targetDoc.createElement('div');
    colorModalWrap.className = 'am-color-modal';
    colorModalWrap.id = 'am-color-modal';
    colorModalWrap.innerHTML = `
        <div class="am-color-modal-card">
            <div class="am-color-modal-hdr">
                <span class="am-color-modal-title" id="am-cp-title">${ICONS.palette}<span>自定义颜色</span></span>
                <button type="button" class="am-pill-btn is-ghost" id="am-cp-close-btn" style="height:24px;">${ICONS.close}</button>
            </div>
            <div id="am-cp-float-tabs" style="display:none;align-items:center;justify-content:center;gap:16px;padding-bottom:4px;border-bottom:1px solid var(--am-ui-border-soft, rgba(255,255,255,0.12));">
                <button type="button" class="am-src-btn is-active" data-cptarget="text">歌词颜色</button>
                <button type="button" class="am-src-btn" data-cptarget="shadow">阴影颜色</button>
            </div>
            <div class="am-cp-sv-box" id="am-cp-sv-box">
                <div class="am-cp-sv-white"></div>
                <div class="am-cp-sv-black"></div>
                <div class="am-cp-sv-cursor" id="am-cp-sv-cursor"></div>
            </div>
            <div class="am-cp-hue-row">
                <div class="am-cp-preview-swatch" id="am-cp-swatch"></div>
                <input type="range" class="am-cp-hue-slider" id="am-cp-hue" min="0" max="360" step="1" value="0">
            </div>
            <div id="am-cp-shadow-extra" style="display:none;flex-direction:column;gap:8px;padding-top:4px;border-top:1px solid var(--am-ui-border-soft, rgba(255,255,255,0.12));">
                <div class="am-theme-row">
                    <span class="am-theme-label">阴影浓度</span>
                    <input type="range" class="am-theme-slider" id="am-cp-shadow-op" min="0" max="100" step="1" value="18">
                    <span class="am-theme-val" id="am-cp-shadow-op-val">18%</span>
                </div>
                <div class="am-theme-row">
                    <span class="am-theme-label">阴影柔和</span>
                    <input type="range" class="am-theme-slider" id="am-cp-shadow-blur" min="0" max="14" step="1" value="3">
                    <span class="am-theme-val" id="am-cp-shadow-blur-val">3px</span>
                </div>
            </div>
            <div class="am-toolbar-row">
                <input type="text" class="am-input" id="am-cp-code-input" placeholder="输入 #RRGGBB 或 rgb(r,g,b)..." autocomplete="off" spellcheck="false">
                <button type="button" class="am-pill-btn" id="am-cp-apply-btn" style="height:34px;padding:0 14px;">确定</button>
            </div>
        </div>
    `;
    shadow.appendChild(colorModalWrap);

    const elFloatLrcMain = floatLyricsEl.querySelector('#am-float-lrc-main');
    const elFloatLrcTrans = floatLyricsEl.querySelector('#am-float-lrc-trans');
    const btnFloatPlay = floatLyricsEl.querySelector('#am-fl-play');

    // 8. 获取关键 DOM 引用（支持从整个 shadow 内查找顶层弹窗与悬浮歌词元素）
    const $ = (sel) => shadow.querySelector(sel);
    const elAmbient = $('#am-ambient-bg');
    const elCustomBgLayer = $('#am-custom-bg-layer');
    const elCustomBgImg = $('#am-custom-bg-img');
    const elBgOverlay = $('#am-bg-overlay-layer');
    const elToast = $('#am-toast');

    const elMiniCover = $('#am-mini-cover');
    const elMiniImg = $('#am-mini-img');
    const elMiniStatus = $('#am-mini-status');
    const elMiniTitle = $('#am-mini-title');
    const btnMiniPlay = $('#am-mini-play');

    const elIslandCover = $('#am-island-cover');
    const elIslandImg = $('#am-island-img');
    const elIslandTitle = $('#am-island-title');
    const elIslandLyric = $('#am-island-lyric');
    const elIslandCur = $('#am-island-cur');
    const elIslandRem = $('#am-island-rem');
    const elIslandProg = $('#am-island-prog');
    const elIslandFill = $('#am-island-fill');
    const btnIslandFav = $('#am-island-fav');
    const btnIslandPrev = $('#am-island-prev');
    const btnIslandPlay = $('#am-island-play');
    const btnIslandNext = $('#am-island-next');
    const btnIslandExpand = $('#am-island-expand');
    const btnIslandCollapse = $('#am-island-collapse');

    const elViewApp = $('#am-view-app');
    const elAppMiniCover = $('#am-app-mini-cover');
    const elAppMiniImg = $('#am-app-mini-img');
    const elAppMiniTitle = $('#am-app-mini-title');
    const elAppMiniArtist = $('#am-app-mini-artist');
    const btnAppMiniFav = $('#am-app-mini-fav');
    const btnAppMiniMore = $('#am-app-mini-more');

    const elBigArtwork = $('#am-big-artwork');
    const elBigImg = $('#am-big-img');
    const elAppSong = $('#am-app-song');
    const elAppArtist = $('#am-app-artist');
    const btnAppFav = $('#am-app-fav');
    const btnAppMore = $('#am-app-more');

    const elLyricsScroll = $('#am-lyrics-scroll');
    const elLibBody = $('#am-lib-body');
    const elAppCur = $('#am-app-cur');
    const elAppRem = $('#am-app-rem');
    const elAppProg = $('#am-app-prog');
    const elAppFill = $('#am-app-fill');
    const btnAppMode = $('#am-app-mode');
    const btnAppPrev = $('#am-app-prev');
    const btnAppPlay = $('#am-app-play');
    const btnAppNext = $('#am-app-next');
    const btnAppSource = $('#am-app-source-btn');

    const btnTabCover = $('#am-tab-cover-btn');
    const btnTabLyrics = $('#am-tab-lyrics-btn');
    const btnTabQueue = $('#am-tab-queue-btn');
    const btnTabProfile = $('#am-tab-profile-btn');

    const elGroupSelectWrap = $('#am-group-select-wrap');
    const elGroupSelectTrigger = $('#am-group-select-trigger');
    const elGroupSelectLabel = $('#am-group-select-label');
    const elGroupSelectMenu = $('#am-group-select-menu');

    // 输入框聚焦防挤压监听
    shell.querySelectorAll('input').forEach((inp) => {
        inp.addEventListener('focus', () => {
            if (targetWin.innerWidth <= 820) {
                shell.classList.add('is-input-focused');
            }
        });
        inp.addEventListener('blur', () => {
            setTimeout(() => {
                const activeEl = shadow.activeElement;
                if (!activeEl || activeEl.tagName !== 'INPUT') {
                    shell.classList.remove('is-input-focused');
                }
            }, 160);
        });
        inp.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
                inp.blur();
            }
        });
    });

    let toastTimer = null;
    function showToast(msg, duration = 2600) {
        if (!elToast) return;
        elToast.textContent = msg;
        elToast.classList.add('is-on');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => elToast.classList.remove('is-on'), duration);
    }

    function formatTime(sec) {
        if (!isFinite(sec) || sec < 0) return '0:00';
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        return `${m}:${String(s).padStart(2, '0')}`;
    }

    function resetProgressUI() {
        STATE.lastCurTimeStr = '0:00';
        STATE.lastRemTimeStr = '-0:00';
        STATE.lastPctStr = '0.00%';
        elIslandFill.style.width = '0%';
        elAppFill.style.width = '0%';
        elIslandCur.textContent = '0:00';
        elAppCur.textContent = '0:00';
        elIslandRem.textContent = '-0:00';
        elAppRem.textContent = '-0:00';
    }

    // 9. 三态视图与内部 Tab 切换逻辑（底部4个按钮状态联动）
    function updateBottomTabActiveStates() {
        const tab = STATE.appTab;
        btnTabCover.classList.toggle('is-active', tab === 'cover');
        btnTabLyrics.classList.toggle('is-active', tab === 'lyrics');
        btnTabQueue.classList.toggle('is-active', tab === 'library');
        btnTabProfile.classList.toggle('is-active', tab === 'account' || tab === 'theme');
        btnAppSource.classList.toggle('is-accent', tab === 'sources');
        btnAppMiniMore.classList.toggle('is-active', tab === 'library');
    }

    function resetContainerScroll() {
        try {
            if (shell.scrollTop !== 0) shell.scrollTop = 0;
            if (elViewApp && elViewApp.scrollTop !== 0) elViewApp.scrollTop = 0;
            const stage = $('.am-app-stage');
            if (stage && stage.scrollTop !== 0) stage.scrollTop = 0;
        } catch (e) {}
    }
    shell.addEventListener('scroll', resetContainerScroll, { passive: true });
    elViewApp.addEventListener('scroll', resetContainerScroll, { passive: true });

    function syncFloatingLyricsVisibility() {
        const useFloat = Boolean(STATE.theme && STATE.theme.floatingLyrics);
        const showFloatNow = Boolean(STATE.visible && useFloat && STATE.view === 'mini');
        if (floatLyricsEl) {
            floatLyricsEl.classList.toggle('is-visible', showFloatNow);
            floatLyricsEl.classList.toggle('force-hide', !STATE.visible);
            if (!showFloatNow) floatLyricsEl.classList.remove('is-panel-open');
        }
        // 开启悬浮歌词且处于收起态时，隐藏原灵动岛；关闭悬浮歌词时，正常显示灵动岛
        shell.classList.toggle('is-hidden-for-float', Boolean(useFloat && STATE.view === 'mini'));
    }

    function updateFloatingLyricsText(mainText, transText = '') {
        if (elFloatLrcMain) elFloatLrcMain.textContent = mainText || 'Apple Music';
        if (elFloatLrcTrans) elFloatLrcTrans.textContent = transText || '';
    }

    function setViewMode(mode) {
        resetContainerScroll();
        STATE.view = mode;
        shell.setAttribute('data-view', mode);
        if (mode === 'mini') {
            resetShellCenter();
        }
        clampShellPosition(mode);
        if (mode !== 'app') {
            shell.classList.remove('is-input-focused');
            if (STATE.qrTimer) clearInterval(STATE.qrTimer);
        }
        backdrop.classList.toggle('is-active', mode !== 'mini');
        syncFloatingLyricsVisibility();
        if (mode !== 'mini') {
            syncProgressUIFromAudio(true);
        }
        if (mode === 'app' && STATE.appTab === 'lyrics') {
            setTimeout(() => scrollToActiveLyric(true), 120);
        }
    }

    function setAppTab(tab) {
        resetContainerScroll();
        if (tab !== 'sources' && tab !== 'collect' && tab !== 'theme' && tab !== 'artist') {
            STATE.prevAppTab = tab;
        }
        STATE.appTab = tab;
        shell.classList.remove('is-input-focused');
        elViewApp.setAttribute('data-tab', tab);
        updateBottomTabActiveStates();

        if (tab !== 'account' && STATE.qrTimer) {
            clearInterval(STATE.qrTimer);
        }

        if (tab === 'cover' || tab === 'lyrics') {
            syncProgressUIFromAudio(true);
        }
        if (tab === 'lyrics') {
            setTimeout(() => scrollToActiveLyric(true), 80);
        } else if (tab === 'library') {
            renderPlaylistGroups();
        } else if (tab === 'account') {
            initAccountModule();
        } else if (tab === 'theme') {
            syncThemeControlsUI();
        } else if (tab === 'sources') {
            openSourceSwitcherForCurrentSong();
        }
    }

    function setLibSubTab(subtab) {
        STATE.libSubTab = subtab;
        shell.querySelectorAll('.am-lib-nav-btn').forEach((btn) => {
            btn.classList.toggle('is-active', btn.getAttribute('data-subtab') === subtab);
        });
        $('#am-sub-playlists').classList.toggle('is-active', subtab === 'playlists');
        $('#am-sub-search').classList.toggle('is-active', subtab === 'search');
        $('#am-sub-cloud').classList.toggle('is-active', subtab === 'cloud');
        updateBottomTabActiveStates();

        if (subtab === 'cloud') {
            if (STATE.cloudMode === 'daily') {
                loadDailyRecommendations();
            } else if (STATE.cloudMode === 'artists') {
                loadSubscribedArtistsList();
            } else if (!$('#am-cloud-list').children.length) {
                loadCloudPlaylists(STATE.userInfo?.userId);
            }
        }
    }

    shell.querySelectorAll('.am-lib-nav-btn').forEach((btn) => {
        btn.addEventListener('click', () => setLibSubTab(btn.getAttribute('data-subtab')));
    });

    // 10. 网络请求与超时控制工具
    const sleepMs = (ms) => new Promise((res) => setTimeout(res, ms));

    function fetchWithTimeout(url, options = {}, timeoutMs = 4500) {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('TIMEOUT')), timeoutMs);
            targetWin.fetch(url, options).then(
                (res) => {
                    clearTimeout(timer);
                    resolve(res);
                },
                (err) => {
                    clearTimeout(timer);
                    reject(err);
                }
            );
        });
    }

    function normalizeMediaUrl(u) {
        let s = String(u || '').trim();
        if (s.startsWith('//')) s = 'https:' + s;
        if (!/^https?:\/\//i.test(s)) return '';
        if (s.startsWith('http://') && (targetWin.location?.protocol === 'https:' || /qqmusic\.qq\.com|gtimg\.cn|y\.qq\.com|126\.net|hdslb\.com|bilivideo\.com/i.test(s))) {
            return 'https://' + s.slice(7);
        }
        return s;
    }

    function stripHtmlTags(str) {
        return String(str || '')
            .replace(/<[^>]+>/g, '')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .replace(/&nbsp;/g, ' ')
            .trim();
    }

    function fetchJsonp(url, timeoutMs = 5500) {
        return new Promise((resolve) => {
            const cbName = `__amBiliJp_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
            let finished = false;
            const script = targetDoc.createElement('script');
            const sep = url.includes('?') ? '&' : '?';
            const fullUrl = `${url}${sep}jsonp=jsonp&callback=${cbName}`;

            const cleanup = () => {
                clearTimeout(timer);
                try { delete targetWin[cbName]; } catch (e) { targetWin[cbName] = undefined; }
                try { if (script.parentNode) script.parentNode.removeChild(script); } catch (e) {}
            };

            const timer = setTimeout(() => {
                if (finished) return;
                finished = true;
                cleanup();
                resolve(null);
            }, timeoutMs);

            targetWin[cbName] = (payload) => {
                if (finished) return;
                finished = true;
                cleanup();
                resolve(payload || null);
            };

            script.src = fullUrl;
            script.async = true;
            script.referrerPolicy = 'no-referrer';
            script.onerror = () => {
                if (finished) return;
                finished = true;
                cleanup();
                resolve(null);
            };
            (targetDoc.head || targetDoc.documentElement).appendChild(script);
        });
    }

    function md5Hex(str) {
        const utf8 = unescape(encodeURIComponent(str));
        const len = utf8.length;
        const words = [];
        for (let i = 0; i < len; i++) {
            words[i >> 2] |= (utf8.charCodeAt(i) & 0xff) << ((i % 4) * 8);
        }
        words[len >> 2] |= 0x80 << ((len % 4) * 8);
        words[(((len + 8) >> 6) + 1) * 16 - 2] = len * 8;
        let a = 0x67452301, b = 0xefcdab89, c = 0x98badcfe, d = 0x10325476;
        const s = [
            7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,
            5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,
            4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,
            6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21
        ];
        const k = [];
        for (let i = 0; i < 64; i++) k[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296);
        for (let i = 0; i < words.length; i += 16) {
            let aa = a, bb = b, cc = c, dd = d;
            for (let j = 0; j < 64; j++) {
                let f, g;
                if (j < 16) { f = (b & c) | (~b & d); g = j; }
                else if (j < 32) { f = (d & b) | (~d & c); g = (5 * j + 1) % 16; }
                else if (j < 48) { f = b ^ c ^ d; g = (3 * j + 5) % 16; }
                else { f = c ^ (b | ~d); g = (7 * j) % 16; }
                const tmp = d;
                d = c;
                c = b;
                const sum = (a + f + k[j] + (words[i + g] || 0)) >>> 0;
                b = (b + ((sum << s[j]) | (sum >>> (32 - s[j])))) >>> 0;
                a = tmp;
            }
            a = (a + aa) >>> 0; b = (b + bb) >>> 0; c = (c + cc) >>> 0; d = (d + dd) >>> 0;
        }
        const toHex = (n) => [0, 8, 16, 24].map((sh) => ((n >>> sh) & 0xff).toString(16).padStart(2, '0')).join('');
        return toHex(a) + toHex(b) + toHex(c) + toHex(d);
    }

    const BILI_WBI_MIXIN = [
        46,47,18,2,53,8,23,32,15,50,10,31,58,3,45,35,27,43,5,49,33,9,42,19,29,28,14,39,12,38,41,13,
        37,48,7,16,24,55,40,61,26,17,0,1,60,51,30,4,22,25,54,21,56,59,6,63,57,62,11,36,20,34,44,52
    ];
    let biliWbiKeyCache = null;

    async function getBiliMixinKey() {
        if (biliWbiKeyCache && (Date.now() - biliWbiKeyCache.ts) < 30 * 60 * 1000) {
            return biliWbiKeyCache.key;
        }
        const navRes = await bilibiliApiFetch(CONFIG.BILI_NAV_API, 5000);
        const imgUrl = navRes?.data?.wbi_img?.img_url || '';
        const subUrl = navRes?.data?.wbi_img?.sub_url || '';
        const imgKey = imgUrl.split('/').pop().split('.')[0] || '';
        const subKey = subUrl.split('/').pop().split('.')[0] || '';
        if (!imgKey || !subKey) return '';
        const raw = imgKey + subKey;
        const mixinKey = BILI_WBI_MIXIN.map((idx) => raw[idx] || '').join('').slice(0, 32);
        biliWbiKeyCache = { key: mixinKey, ts: Date.now() };
        return mixinKey;
    }

    async function buildBiliWbiQuery(paramsObj) {
        const mixinKey = await getBiliMixinKey();
        const params = { ...paramsObj, wts: Math.round(Date.now() / 1000) };
        const keys = Object.keys(params).sort();
        const query = keys
            .map((k) => {
                const v = String(params[k] ?? '').replace(/[!'()*]/g, '');
                return `${encodeURIComponent(k)}=${encodeURIComponent(v)}`;
            })
            .join('&');
        if (!mixinKey) return query;
        const wRid = md5Hex(query + mixinKey);
        return `${query}&w_rid=${wRid}`;
    }

    async function bilibiliApiFetch(url, timeoutMs = 5500) {
        try {
            const jp = await fetchJsonp(url, timeoutMs);
            if (jp && jp.code === 0 && jp.data) return jp;
        } catch (e) {}

        const candidates = [
            () => fetchWithTimeout(url, { credentials: 'include' }, timeoutMs),
            () => fetchWithTimeout(url, { credentials: 'omit' }, timeoutMs),
            ...CONFIG.CORS_PROXIES.map((buildProxy) => () => fetchWithTimeout(buildProxy(url), {}, timeoutMs))
        ];
        for (const reqFn of candidates) {
            try {
                const r = await reqFn();
                if (!r || !r.ok) continue;
                const text = await r.text();
                if (!text || !text.trim()) continue;
                const j = JSON.parse(text);
                if (j && j.code === 0 && j.data) return j;
            } catch (e) {}
        }
        return null;
    }

    async function searchBilibiliViaWbi(kw, limit = 15) {
        try {
            const qs = await buildBiliWbiQuery({
                search_type: 'video',
                keyword: kw,
                page: 1,
                page_size: limit
            });
            const res = await bilibiliApiFetch(`${CONFIG.BILI_WBI_SEARCH_API}?${qs}`, 5500);
            const list = res?.data?.result || [];
            if (!Array.isArray(list) || !list.length) return [];
            return list.slice(0, limit).map((x) => {
                const bvid = String(x?.bvid || '').trim();
                if (!bvid) return null;
                return {
                    title: stripHtmlTags(x.title || '未知B站视频'),
                    artist: stripHtmlTags(x.author || 'B站UP主'),
                    id: bvid,
                    bvid,
                    aid: String(x.aid || ''),
                    cid: '',
                    biliPage: 1,
                    source: 'bilibili',
                    apiType: 'bilibili',
                    cover: normalizeMediaUrl(x.pic || ''),
                    durationText: String(x.duration || '').trim(),
                    badge: 'B站音频'
                };
            }).filter(Boolean);
        } catch (e) {
            return [];
        }
    }

    async function searchBilibiliViaAppApi(kw, limit = 15) {
        try {
            const params = new URLSearchParams({
                keyword: kw,
                pn: '1',
                ps: String(limit),
                platform: 'ios',
                build: '10000'
            });
            const res = await bilibiliApiFetch(`${CONFIG.BILI_APP_SEARCH_API}?${params.toString()}`, 5500);
            const rawList = res?.data?.items?.archive || res?.data?.item || [];
            if (!Array.isArray(rawList) || !rawList.length) return [];
            return rawList
                .filter((x) => x && typeof x === 'object' && (!x.goto || x.goto === 'av'))
                .slice(0, limit)
                .map((x) => {
                    const bvidMatch = String(x.bvid || x.uri || x.link || '').match(/BV[0-9A-Za-z]{10}/i);
                    const bvid = bvidMatch ? bvidMatch[0] : '';
                    const aid = String(x.param || x.aid || '').replace(/\D/g, '');
                    if (!bvid && !aid) return null;
                    return {
                        title: stripHtmlTags(x.title || '未知B站视频'),
                        artist: stripHtmlTags(x.author || 'B站UP主'),
                        id: bvid || `av${aid}`,
                        bvid,
                        aid,
                        cid: '',
                        biliPage: 1,
                        source: 'bilibili',
                        apiType: 'bilibili',
                        cover: normalizeMediaUrl(x.cover || x.pic || ''),
                        durationText: String(x.duration || '').trim(),
                        badge: 'B站音频'
                    };
                })
                .filter(Boolean);
        } catch (e) {
            return [];
        }
    }

    async function searchBilibiliAudioZone(kw, limit = 10) {
        try {
            const u = `${CONFIG.BILI_AUDIO_SEARCH_API}?page=1&pagesize=${limit}&search_type=music&keyword=${encodeURIComponent(kw)}`;
            const res = await bilibiliApiFetch(u, 5500);
            const list = res?.data?.result || [];
            if (!Array.isArray(list) || !list.length) return [];
            return list.slice(0, limit).map((x) => {
                const sid = String(x.id || '').trim();
                if (!sid) return null;
                return {
                    title: stripHtmlTags(x.title || '未知B站音频'),
                    artist: stripHtmlTags(x.author || x.up_name || 'B站UP主'),
                    id: `au${sid}`,
                    auSid: sid,
                    bvid: '',
                    aid: '',
                    cid: '',
                    source: 'bilibili',
                    apiType: 'bilibili',
                    cover: normalizeMediaUrl(x.cover || ''),
                    durationText: x.duration ? formatTime(x.duration) : '',
                    badge: 'B站音频区'
                };
            }).filter(Boolean);
        } catch (e) {
            return [];
        }
    }

    async function searchBilibiliViaRssHub(kw, limit = 15) {
        const encKw = encodeURIComponent(kw);
        for (const base of CONFIG.BILI_RSSHUB_BASES) {
            try {
                const jsonUrl = `${base}/bilibili/vsearch/${encKw}/totalrank/1?format=json`;
                const feed = await fetchJSON(jsonUrl, 4500);
                if (feed && Array.isArray(feed.items) && feed.items.length) {
                    const mapped = feed.items.slice(0, limit).map((it) => {
                        const rawLink = String(it.url || it.id || '');
                        const bvM = rawLink.match(/BV[0-9A-Za-z]{10}/i);
                        const avM = !bvM && rawLink.match(/av(\d{4,})/i);
                        if (!bvM && !avM) return null;
                        const bvid = bvM ? bvM[0] : '';
                        const aid = avM ? avM[1] : '';
                        const authorName = (Array.isArray(it.authors) && it.authors[0]?.name) || it.author?.name || 'B站UP主';
                        const imgMatch = String(it.content_html || '').match(/<img[^>]+src=["']([^"']+)["']/i);
                        const cover = normalizeMediaUrl(it.image || (imgMatch ? imgMatch[1] : ''));
                        return {
                            title: stripHtmlTags(it.title || '未知B站视频'),
                            artist: stripHtmlTags(authorName),
                            id: bvid || `av${aid}`,
                            bvid,
                            aid,
                            cid: '',
                            biliPage: 1,
                            source: 'bilibili',
                            apiType: 'bilibili',
                            cover,
                            durationText: '',
                            badge: 'B站音频'
                        };
                    }).filter(Boolean);
                    if (mapped.length) return mapped;
                }
            } catch (e) {}
        }
        return [];
    }

    async function searchBilibiliVia52Vmy(kw, limit = 10) {
        try {
            const listUrl = `${CONFIG.BILI_52VMY_SEARCH_API}?msg=${encodeURIComponent(kw)}`;
            const j = await fetchJSON(listUrl, 4500);
            if (!j) return [];
            const rawArr = Array.isArray(j) ? j : (Array.isArray(j.data) ? j.data : (j.title ? [j] : []));
            return rawArr.slice(0, limit).map((item, idx) => {
                if (!item || typeof item !== 'object') return null;
                const title = stripHtmlTags(item.title || item.name || '');
                if (!title) return null;
                const bvidMatch = String(item.bvid || item.bv || item.link || item.url || '').match(/BV[0-9A-Za-z]{10}/i);
                const bvid = bvidMatch ? bvidMatch[0] : '';
                const directUrl = normalizeMediaUrl(item.url || item.video_url || item.audio_url || '');
                const nVal = item.n || (idx + 1);
                return {
                    title,
                    artist: stripHtmlTags(item.user || item.author || item.up || 'B站UP主'),
                    id: bvid || `vmy_${encodeURIComponent(kw).slice(0, 24)}_${nVal}`,
                    bvid,
                    aid: '',
                    cid: '',
                    vmyMsg: kw,
                    vmyN: nVal,
                    directPlayUrl: directUrl,
                    source: 'bilibili',
                    apiType: 'bilibili',
                    cover: normalizeMediaUrl(item.img_url || item.pic || item.cover || ''),
                    durationText: String(item.duration || '').trim(),
                    badge: 'B站音频'
                };
            }).filter(Boolean);
        } catch (e) {
            return [];
        }
    }

    function collectBilibiliDashAudioUrls(playData) {
        const dash = playData?.dash;
        const urls = [];
        const pushUrl = (u) => {
            const norm = normalizeMediaUrl(u);
            if (norm && !urls.includes(norm)) urls.push(norm);
        };
        const normalizeTracks = (raw) => {
            if (!raw) return [];
            const arr = Array.isArray(raw) ? raw : [raw];
            return arr
                .filter((a) => a && typeof a === 'object' && (a.baseUrl || a.base_url || a.backupUrl || a.backup_url))
                .sort((a, b) => ((b.bandwidth || 0) - (a.bandwidth || 0)) || ((b.filesize || 0) - (a.filesize || 0)));
        };
        const stdTracks = normalizeTracks(dash?.audio);
        const flacTracks = normalizeTracks(dash?.flac?.audio);
        const dolbyTracks = normalizeTracks(dash?.dolby?.audio);
        const ordered = [...stdTracks, ...flacTracks, ...dolbyTracks];
        for (const t of ordered) {
            pushUrl(t.baseUrl || t.base_url);
            const backups = t.backupUrl || t.backup_url;
            if (Array.isArray(backups)) {
                backups.forEach(pushUrl);
            } else if (typeof backups === 'string') {
                pushUrl(backups);
            }
        }
        if (Array.isArray(playData?.durl)) {
            playData.durl.forEach((d) => {
                pushUrl(d?.url);
                if (Array.isArray(d?.backup_url)) d.backup_url.forEach(pushUrl);
            });
        }
        return urls;
    }

    async function searchBilibiliAudio(kw, limit = 15) {
        const cleanKw = String(kw || '').trim();
        if (!cleanKw) return [];

        const bvMatch = cleanKw.match(/BV[0-9A-Za-z]{10}/i);
        const avMatch = !bvMatch && cleanKw.match(/(?:^|\/|\b)av(\d{4,})/i);
        if (bvMatch || avMatch) {
            const qParam = bvMatch ? `bvid=${encodeURIComponent(bvMatch[0])}` : `aid=${encodeURIComponent(avMatch[1])}`;
            const viewRes = await bilibiliApiFetch(`${CONFIG.BILI_VIEW_API}?${qParam}`, 6000);
            const d = viewRes?.data;
            if (d) {
                const realBvid = d.bvid || (bvMatch ? bvMatch[0] : '');
                const realAid = String(d.aid || (avMatch ? avMatch[1] : ''));
                const rootTitle = stripHtmlTags(d.title || realBvid || `av${realAid}`);
                const author = stripHtmlTags(d.owner?.name || 'B站UP主');
                const cover = normalizeMediaUrl(d.pic || '');
                const pages = Array.isArray(d.pages) && d.pages.length ? d.pages : [{ cid: d.cid, part: rootTitle, duration: d.duration, page: 1 }];
                return pages.slice(0, limit).map((p, idx) => {
                    const partTitle = stripHtmlTags(p.part || '');
                    const title = pages.length > 1 && partTitle && partTitle !== rootTitle ? `${rootTitle} - ${partTitle}` : rootTitle;
                    const cidStr = String(p.cid || d.cid || '');
                    return {
                        title,
                        artist: author,
                        id: cidStr ? `${realBvid || ('av' + realAid)}_${cidStr}` : (realBvid || `av${realAid}`),
                        bvid: realBvid,
                        aid: realAid,
                        cid: cidStr,
                        biliPage: p.page || (idx + 1),
                        source: 'bilibili',
                        apiType: 'bilibili',
                        cover,
                        durationText: p.duration ? formatTime(p.duration) : '',
                        badge: 'B站音频'
                    };
                });
            }
        }

        const [wbiRes, appRes, audioZoneRes, rssRes, vmyRes] = await Promise.allSettled([
            searchBilibiliViaWbi(cleanKw, limit),
            searchBilibiliViaAppApi(cleanKw, limit),
            searchBilibiliAudioZone(cleanKw, Math.min(limit, 8)),
            searchBilibiliViaRssHub(cleanKw, limit),
            searchBilibiliVia52Vmy(cleanKw, Math.min(limit, 8))
        ]);

        const out = [];
        const seen = new Set();
        const pushUnique = (items) => {
            if (!Array.isArray(items)) return;
            for (const item of items) {
                if (!item) continue;
                const key = item.bvid || item.auSid || item.aid || item.id || item.title;
                if (key && !seen.has(key)) {
                    seen.add(key);
                    out.push(item);
                }
            }
        };

        if (wbiRes.status === 'fulfilled') pushUnique(wbiRes.value);
        if (appRes.status === 'fulfilled') pushUnique(appRes.value);
        if (rssRes.status === 'fulfilled') pushUnique(rssRes.value);
        if (audioZoneRes.status === 'fulfilled') pushUnique(audioZoneRes.value);
        if (vmyRes.status === 'fulfilled') pushUnique(vmyRes.value);

        return out.slice(0, limit);
    }

    async function fetchBilibiliAudioDetail(song) {
        let bvid = String(song?.bvid || (String(song?.id || '').match(/BV[0-9A-Za-z]{10}/i)?.[0]) || '').trim();
        const aid = String(song?.aid || (String(song?.id || '').match(/^av(\d+)/i)?.[1]) || '').trim();
        const auSid = String(song?.auSid || (String(song?.id || '').match(/^au(\d+)/i)?.[1]) || '').trim();
        let cid = String(song?.cid || '').trim();
        const pageNum = Math.max(1, parseInt(song?.biliPage || '1', 10) || 1);
        let cover = song?.cover || '';
        let title = song?.title || '';
        let artist = song?.artist || '';

        const cacheKey = auSid ? `au:${auSid}` : (bvid ? `${bvid}:${cid || 'p' + pageNum}` : (aid ? `av${aid}:${cid || 'p' + pageNum}` : String(song?.id || '')));
        const cached = cacheKey ? biliDetailCache.get(cacheKey) : null;
        if (cached && cached.src && (Date.now() - cached.ts) < 20 * 60 * 1000) {
            return cached;
        }

        const sources = [];
        const pushUrl = (u) => {
            const norm = normalizeMediaUrl(u);
            if (norm && !sources.includes(norm)) sources.push(norm);
        };

        if (auSid) {
            const auRes = await bilibiliApiFetch(`${CONFIG.BILI_AUDIO_URL_API}?sid=${encodeURIComponent(auSid)}&privilege=2&quality=2`, 6000);
            const cdns = auRes?.data?.cdns || [];
            if (Array.isArray(cdns)) cdns.forEach(pushUrl);
            if (sources.length) {
                const resObj = { src: sources[0], sources, cid: '', bvid: '', cover, title, artist, ts: Date.now() };
                biliDetailCache.set(cacheKey, resObj);
                return resObj;
            }
            return null;
        }

        if (!bvid && !aid && song?.vmyMsg) {
            if (song.directPlayUrl) pushUrl(song.directPlayUrl);
            try {
                const one = await fetchJSON(`${CONFIG.BILI_52VMY_SEARCH_API}?msg=${encodeURIComponent(song.vmyMsg)}&n=${song.vmyN || 1}`, 5500);
                if (one?.url) pushUrl(one.url);
                if (!cover && one?.img_url) cover = normalizeMediaUrl(one.img_url);
            } catch (e) {}
            if (sources.length) {
                const resObj = { src: sources[0], sources, cid: '', bvid: '', cover, title, artist, ts: Date.now() };
                if (cacheKey) biliDetailCache.set(cacheKey, resObj);
                return resObj;
            }
            return null;
        }

        if (!bvid && !aid) return null;

        if (!cid || !bvid) {
            try {
                const qParam = bvid ? `bvid=${encodeURIComponent(bvid)}` : `aid=${encodeURIComponent(aid)}`;
                const viewRes = await bilibiliApiFetch(`${CONFIG.BILI_VIEW_API}?${qParam}`, 5500);
                const vd = viewRes?.data;
                if (vd) {
                    if (!bvid && vd.bvid) bvid = vd.bvid;
                    const pages = Array.isArray(vd.pages) ? vd.pages : [];
                    const targetPage = pages[pageNum - 1] || pages[0];
                    if (!cid) cid = String(targetPage?.cid || vd.cid || '').trim();
                    if (!cover && vd.pic) cover = normalizeMediaUrl(vd.pic);
                    if (!title && vd.title) title = stripHtmlTags(vd.title);
                    if (!artist && vd.owner?.name) artist = stripHtmlTags(vd.owner.name);
                }
            } catch (e) {}
        }

        const officialFlow = (async () => {
            if (!cid || (!bvid && !aid)) return [];
            const idParam = bvid ? `bvid=${encodeURIComponent(bvid)}` : `avid=${encodeURIComponent(aid)}`;
            const [h5Res, dashRes] = await Promise.allSettled([
                bilibiliApiFetch(`${CONFIG.BILI_PLAYURL_API}?${idParam}&cid=${encodeURIComponent(cid)}&qn=16&fnval=1&platform=html5&high_quality=1`, 5500),
                bilibiliApiFetch(`${CONFIG.BILI_PLAYURL_API}?fnval=16&${idParam}&cid=${encodeURIComponent(cid)}`, 5500)
            ]);
            const outUrls = [];
            if (h5Res.status === 'fulfilled' && h5Res.value?.data) {
                collectBilibiliDashAudioUrls(h5Res.value.data).forEach((u) => outUrls.push(u));
            }
            if (dashRes.status === 'fulfilled' && dashRes.value?.data) {
                collectBilibiliDashAudioUrls(dashRes.value.data).forEach((u) => outUrls.push(u));
            }
            return outUrls;
        })();

        const bparseFlow = (async () => {
            if (!bvid && !aid) return [];
            const qId = bvid ? `bv=${encodeURIComponent(bvid)}` : `av=${encodeURIComponent(aid)}`;
            const outUrls = [];
            try {
                const [dashRes, mp4Res] = await Promise.allSettled([
                    fetchJSON(`${CONFIG.BILI_BPARSE_API}?${qId}&p=${pageNum}&format=dash&otype=json`, 5500),
                    fetchJSON(`${CONFIG.BILI_BPARSE_API}?${qId}&p=${pageNum}&format=mp4&otype=json`, 5500)
                ]);
                if (dashRes.status === 'fulfilled' && dashRes.value) {
                    const dv = dashRes.value;
                    if (typeof dv.audio === 'string') outUrls.push(dv.audio);
                    if (Array.isArray(dv.audio)) dv.audio.forEach((a) => outUrls.push(typeof a === 'string' ? a : (a?.url || a?.baseUrl || a?.base_url)));
                    if (dv.url) outUrls.push(dv.url);
                    if (dv.data?.dash) collectBilibiliDashAudioUrls(dv.data).forEach((u) => outUrls.push(u));
                }
                if (mp4Res.status === 'fulfilled' && mp4Res.value) {
                    const mv = mp4Res.value;
                    if (mv.url) outUrls.push(mv.url);
                    if (mv.data?.url) outUrls.push(mv.data.url);
                }
            } catch (e) {}
            return outUrls;
        })();

        const mir6Flow = (async () => {
            if (!bvid) return [];
            const outUrls = [];
            try {
                const mRes = await fetchJSON(`${CONFIG.BILI_MIR6_API}?url=${encodeURIComponent('https://www.bilibili.com/video/' + bvid)}&type=json`, 5500);
                if (mRes) {
                    if (!cover && (mRes.imgurl || mRes.pic)) cover = normalizeMediaUrl(mRes.imgurl || mRes.pic);
                    if (Array.isArray(mRes.data)) {
                        const target = mRes.data[pageNum - 1] || mRes.data[0];
                        if (target?.audio_url) outUrls.push(target.audio_url);
                        if (target?.video_url) outUrls.push(target.video_url);
                        if (target?.url) outUrls.push(target.url);
                    } else if (mRes.url) {
                        outUrls.push(mRes.url);
                    }
                }
            } catch (e) {}
            return outUrls;
        })();

        const [offList, bpList, m6List] = await Promise.allSettled([officialFlow, bparseFlow, mir6Flow]);
        if (offList.status === 'fulfilled') offList.value.forEach(pushUrl);
        if (bpList.status === 'fulfilled') bpList.value.forEach(pushUrl);
        if (m6List.status === 'fulfilled') m6List.value.forEach(pushUrl);
        if (song?.directPlayUrl) pushUrl(song.directPlayUrl);

        if (!sources.length) return null;

        const resObj = {
            src: sources[0],
            sources,
            cid,
            bvid,
            cover,
            title,
            artist,
            ts: Date.now()
        };
        if (cacheKey) biliDetailCache.set(cacheKey, resObj);
        if (bvid && cid) biliDetailCache.set(`${bvid}:${cid}`, resObj);
        return resObj;
    }

    function collectQQPlayUrls(d) {
        if (!d || typeof d !== 'object') return [];
        const rawList = [
            d.song_play_url_hq,
            d.song_play_url_standard,
            d.song_play_url,
            d.song_play_url_fq,
            d.song_play_url_sq,
            d.song_play_url_pq,
            d.music_url,
            d.play_url,
            d.music,
            d.url
        ];
        const out = [];
        for (const item of rawList) {
            const norm = normalizeMediaUrl(item);
            if (norm && !out.includes(norm)) out.push(norm);
        }
        return out;
    }

    function buildQQOfficialCover(albumMid) {
        const m = String(albumMid || '').trim();
        return m ? `https://y.gtimg.cn/music/photo_new/T002R800x800M000${m}.jpg` : '';
    }

    async function fetchQQLyricFallback(mid, lyricId) {
        const idForLrc = String(lyricId || mid || '').trim();
        if (!idForLrc) return '';
        // 1. VKeys QQ 歌词接口
        try {
            const j = await fetchJSON(`${CONFIG.QQ_FALLBACK_APIS.VKEYS_LYRIC}?mid=${encodeURIComponent(mid || idForLrc)}`, 3500);
            const lrc = String(j?.data?.lrc || j?.data?.lyric || '').trim();
            if (lrc && lrc !== 'NULL' && lrc.includes('[')) return lrc;
        } catch (e) {}
        // 2. GD Studio QQ 歌词接口
        try {
            const j = await fetchJSON(`${CONFIG.API_GD}?types=lyric&source=tencent&id=${encodeURIComponent(idForLrc)}`, 3500);
            const lrc = String(j?.lyric || j?.tlyric || '').trim();
            if (lrc && lrc.includes('[')) return lrc;
        } catch (e) {}
        // 3. Meting Tencent 歌词接口
        const metingList = [CONFIG.QQ_FALLBACK_APIS.MIKUS_METING, ...(CONFIG.METING_APIS || [])];
        for (const base of metingList.slice(0, 3)) {
            try {
                const sep = base.includes('?') ? '&' : '?';
                const r = await fetchWithTimeout(`${base}${sep}server=tencent&type=lrc&id=${encodeURIComponent(mid || idForLrc)}`, {}, 3000);
                if (!r.ok) continue;
                const txt = (await r.text() || '').trim();
                if (txt && txt.includes('[') && !txt.startsWith('<')) return txt;
            } catch (e) {}
        }
        return '';
    }

    async function searchQQMusicOpenApi(kw, limit = 15) {
        const cleanKw = String(kw || '').trim();
        if (!cleanKw) return [];

        // 1. 原有 QQ 公开接口（保留优先，快速超时避免失效时卡顿）
        try {
            const baseUrl = `${CONFIG.QQ_OPEN_API}?msg=${encodeURIComponent(cleanKw)}&type=json`;
            const r = await fetchWithTimeout(baseUrl, {}, 3500);
            if (r.ok) {
                const text = await r.text();
                if (text && text.trim()) {
                    const j = JSON.parse(text);
                    const arr = Array.isArray(j) ? j : (j && Array.isArray(j.data) ? j.data : []);
                    const mapped = arr
                        .slice(0, limit)
                        .map((x) => {
                            if (!x || typeof x !== 'object') return null;
                            const mid = String(x.song_mid || x.mid || x.songmid || '').trim();
                            if (!mid) return null;
                            const title = String(x.song_title || x.title || x.name || '未知曲目').trim();
                            const artist = Array.isArray(x.singer_name)
                                ? x.singer_name.join(' / ')
                                : String(x.singer_name || x.singer || x.artist || '未知歌手').trim();
                            return {
                                title,
                                artist,
                                id: mid,
                                qqMid: mid,
                                qqKey: cleanKw,
                                source: 'qq_open',
                                apiType: 'qq_open',
                                cover: normalizeMediaUrl(x.album_pic || x.singer_pic || x.pic || buildQQOfficialCover(x.album_mid || x.albummid)),
                                badge: 'QQ音源'
                            };
                        })
                        .filter(Boolean);
                    if (mapped.length > 0) return mapped;
                }
            }
        } catch (e) {}

        // 2. GD Studio QQ 音乐曲库（source=tencent）
        try {
            const gdList = await fetchJSON(`${CONFIG.API_GD}?types=search&source=tencent&count=${Math.min(20, limit)}&name=${encodeURIComponent(cleanKw)}`, 4500);
            if (Array.isArray(gdList) && gdList.length > 0) {
                const mapped = gdList
                    .slice(0, limit)
                    .map((x) => {
                        if (!x || typeof x !== 'object') return null;
                        const mid = String(x.id || x.mid || '').trim();
                        if (!mid) return null;
                        const artist = Array.isArray(x.artist)
                            ? x.artist.join(' / ')
                            : String(x.artist || '未知歌手').trim();
                        return {
                            title: String(x.name || '未知曲目').trim(),
                            artist,
                            album: String(x.album || '').trim(),
                            id: mid,
                            qqMid: mid,
                            qqPicId: String(x.pic_id || '').trim(),
                            qqLyricId: String(x.lyric_id || mid).trim(),
                            qqKey: cleanKw,
                            source: 'qq_open',
                            apiType: 'qq_open',
                            cover: normalizeMediaUrl(x.pic || buildQQOfficialCover(x.pic_id)),
                            badge: 'QQ音源'
                        };
                    })
                    .filter(Boolean);
                if (mapped.length > 0) return mapped;
            }
        } catch (e) {}

        // 3. VKeys QQ 音乐搜索接口（musicdl 同源）
        try {
            const vk = await fetchJSON(`${CONFIG.API_VKEYS}/tencent?word=${encodeURIComponent(cleanKw)}&num=${Math.min(20, limit)}`, 4500);
            const arr = Array.isArray(vk?.data) ? vk.data : [];
            if (arr.length > 0) {
                const mapped = arr
                    .slice(0, limit)
                    .map((x) => {
                        if (!x || typeof x !== 'object') return null;
                        const mid = String(x.mid || x.songmid || x.id || '').trim();
                        if (!mid) return null;
                        return {
                            title: String(x.song || x.title || x.name || '未知曲目').trim(),
                            artist: String(x.singer || x.artist || '未知歌手').trim(),
                            album: String(x.album || '').trim(),
                            id: mid,
                            qqMid: mid,
                            vkId: x.id != null ? String(x.id) : '',
                            qqKey: cleanKw,
                            source: 'qq_open',
                            apiType: 'qq_open',
                            cover: normalizeMediaUrl(x.cover || x.pic || ''),
                            badge: 'QQ音源'
                        };
                    })
                    .filter(Boolean);
                if (mapped.length > 0) return mapped;
            }
        } catch (e) {}

        // 4. QQ 音乐官方搜索接口 + CORS 代理兜底
        try {
            const qqSearchUrl = `https://c.y.qq.com/soso/fcgi-bin/client_search_cp?p=1&n=${Math.min(20, limit)}&w=${encodeURIComponent(cleanKw)}&format=json`;
            for (const buildProxy of (CONFIG.CORS_PROXIES || [])) {
                try {
                    const j = await fetchJSON(buildProxy(qqSearchUrl), 4500);
                    const list = j?.data?.song?.list;
                    if (Array.isArray(list) && list.length > 0) {
                        const mapped = list
                            .slice(0, limit)
                            .map((x) => {
                                const mid = String(x.songmid || x.mid || '').trim();
                                if (!mid) return null;
                                const artist = Array.isArray(x.singer)
                                    ? x.singer.map((s) => s && s.name).filter(Boolean).join(' / ')
                                    : '未知歌手';
                                return {
                                    title: String(x.songname || x.name || '未知曲目').trim(),
                                    artist: artist || '未知歌手',
                                    album: String(x.albumname || '').trim(),
                                    id: mid,
                                    qqMid: mid,
                                    qqKey: cleanKw,
                                    source: 'qq_open',
                                    apiType: 'qq_open',
                                    cover: buildQQOfficialCover(x.albummid),
                                    badge: 'QQ音源'
                                };
                            })
                            .filter(Boolean);
                        if (mapped.length > 0) return mapped;
                    }
                } catch (e) {}
            }
        } catch (e) {}

        return [];
    }

    async function fetchQQTrackOpenApiDetail(song) {
        const mid = String(song.qqMid || song.id || '').trim();
        if (!mid) return null;
        if (qqDetailCache.has(mid)) {
            return qqDetailCache.get(mid);
        }
        const fallbackKey = [song.title, song.artist].filter(Boolean).join(' ').trim();
        const primaryMsg = String(song.qqKey || fallbackKey || mid).trim();
        const finalizeAndCache = async (sources, cover, lyric) => {
            const validSources = (sources || []).map((u) => normalizeMediaUrl(u)).filter(Boolean);
            const playUrl = validSources[0] || '';
            if (!playUrl) return null;
            let finalCover = normalizeMediaUrl(cover || song.cover || '');
            if (!finalCover && song.qqPicId) {
                try {
                    const pj = await fetchJSON(`${CONFIG.API_GD}?types=pic&source=tencent&id=${encodeURIComponent(song.qqPicId)}&size=500`, 3000);
                    if (pj && pj.url) finalCover = normalizeMediaUrl(pj.url);
                } catch (e) {}
            }
            let finalLyric = String(lyric || '').trim();
            if (!finalLyric) {
                finalLyric = await fetchQQLyricFallback(mid, song.qqLyricId || mid);
            }
            const resObj = { src: playUrl, sources: [...new Set(validSources)], cover: finalCover, lyric: finalLyric };
            qqDetailCache.set(mid, resObj);
            return resObj;
        };

        // 1. 原有 QQ 公开接口（保留优先，快速超时）
        try {
            const u = `${CONFIG.QQ_OPEN_API}?msg=${encodeURIComponent(primaryMsg)}&type=json&mid=${encodeURIComponent(mid)}`;
            const r = await fetchWithTimeout(u, {}, 3500);
            if (r.ok) {
                const text = await r.text();
                if (text && text.trim()) {
                    const j = JSON.parse(text);
                    const d = (j && typeof j.data === 'object' && !Array.isArray(j.data)) ? j.data : j;
                    const sources = collectQQPlayUrls(d);
                    if (sources.length > 0) {
                        return await finalizeAndCache(
                            sources,
                            d.album_pic || d.singer_pic || d.pic || '',
                            d.song_lyric || d.lyric || d.lrc || ''
                        );
                    }
                }
            }
        } catch (e) {}

        // 2. musicdl L1：VKeys QQ 音源接口（link 接口 + v2 接口）
        for (const q of [8, 6, 4]) {
            try {
                const j = await fetchJSON(`${CONFIG.QQ_FALLBACK_APIS.VKEYS_LINK}?mid=${encodeURIComponent(mid)}&quality=${q}`, 4000);
                const u = normalizeMediaUrl(j?.data?.url || j?.url || '');
                if (u) {
                    return await finalizeAndCache([u], j?.data?.cover || '', '');
                }
            } catch (e) {}
        }
        try {
            const v2Query = song.vkId ? `id=${encodeURIComponent(song.vkId)}` : `mid=${encodeURIComponent(mid)}`;
            const j = await fetchJSON(`${CONFIG.API_VKEYS}/tencent?${v2Query}`, 4000);
            const u = normalizeMediaUrl(j?.data?.url || '');
            if (u) {
                return await finalizeAndCache([u], j?.data?.cover || '', '');
            }
        } catch (e) {}

        // 3. GD Studio QQ 音源接口（source=tencent）
        for (const br of [320, 128]) {
            try {
                const j = await fetchJSON(`${CONFIG.API_GD}?types=url&source=tencent&id=${encodeURIComponent(mid)}&br=${br}`, 4200);
                const u = normalizeMediaUrl(j?.url || '');
                if (u) {
                    return await finalizeAndCache([u], '', '');
                }
            } catch (e) {}
        }

        // 4. musicdl L2/L3 第三方 QQ 音乐解析池（HK0CC / Chksz / Xunhuisi / Yutangxiaowu / LPZ）
        const thirdPartyResolvers = [
            async () => {
                const j = await fetchJSON(`${CONFIG.QQ_FALLBACK_APIS.HK0CC}?mid=${encodeURIComponent(mid)}`, 4000);
                const d = (j && typeof j.data === 'object' && !Array.isArray(j.data)) ? j.data : j;
                const urls = collectQQPlayUrls(d);
                return urls.length ? { urls, cover: d?.album_pic || '', lyric: d?.song_lyric || '' } : null;
            },
            async () => {
                const j = await fetchJSON(`${CONFIG.QQ_FALLBACK_APIS.CHKSZ}?mid=${encodeURIComponent(mid)}&size=320`, 4000);
                const u = normalizeMediaUrl(j?.url || j?.data?.url || '');
                return u ? { urls: [u], cover: j?.cover || '', lyric: j?.lyric || '' } : null;
            },
            async () => {
                const j = await fetchJSON(`${CONFIG.QQ_FALLBACK_APIS.XUNHUISI}?mid=${encodeURIComponent(mid)}&type=json`, 4000);
                const u = normalizeMediaUrl(j?.music_url || j?.url || '');
                return u ? { urls: [u], cover: j?.cover || '', lyric: j?.lyric || '' } : null;
            },
            async () => {
                const j = await fetchJSON(`${CONFIG.QQ_FALLBACK_APIS.YUTANG}?songmid=${encodeURIComponent(mid)}`, 4000);
                const u = normalizeMediaUrl(j?.url || '');
                return u ? { urls: [u], cover: '', lyric: j?.lyric || '' } : null;
            },
            async () => {
                const j = await fetchJSON(`${CONFIG.QQ_FALLBACK_APIS.LPZ}?songmid=${encodeURIComponent(mid)}&type=json&br=1`, 4000);
                const u = normalizeMediaUrl(j?.data?.music_url || j?.music_url || '');
                const rawLrc = String(j?.data?.lyric || '').replace(/\\n/g, '\n');
                return u ? { urls: [u], cover: j?.data?.cover || '', lyric: rawLrc } : null;
            }
        ];

        for (const fn of thirdPartyResolvers) {
            try {
                const hit = await fn();
                if (hit && hit.urls && hit.urls.length) {
                    return await finalizeAndCache(hit.urls, hit.cover, hit.lyric);
                }
            } catch (e) {}
        }

        // 5. musicdl Mikus + Meting Tencent 兜底直链
        const metingCandidates = [CONFIG.QQ_FALLBACK_APIS.MIKUS_METING, ...(CONFIG.METING_APIS || [])];
        const fallbackUrls = metingCandidates.map((base) => {
            const sep = base.includes('?') ? '&' : '?';
            return `${base}${sep}server=tencent&type=url&id=${encodeURIComponent(mid)}`;
        });
        if (fallbackUrls.length > 0) {
            return await finalizeAndCache(fallbackUrls, '', '');
        }
        return null;
    }

    async function fetchJSON(url, timeoutMs = 4500) {
        try {
            const r = await fetchWithTimeout(url, {}, timeoutMs);
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return await r.json();
        } catch (e) {
            return null;
        }
    }

    function normalizeNeteaseApiBase(raw) {
        let s = String(raw || '').trim();
        if (!s) return '';
        if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
        s = s.replace(/\/+$/, '');
        if (/my-lovat-beta\.vercel\.app/i.test(s)) return '';
        return s;
    }

    function getCustomNeteaseApiBase() {
        try {
            const saved = targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.API_BASE) || '';
            const norm = normalizeNeteaseApiBase(saved);
            if (saved && !norm) targetWin.localStorage.removeItem(CONFIG.STORAGE_KEYS.API_BASE);
            return norm;
        } catch (e) {
            return '';
        }
    }

    function setCustomNeteaseApiBase(raw) {
        const norm = normalizeNeteaseApiBase(raw);
        try {
            if (norm) targetWin.localStorage.setItem(CONFIG.STORAGE_KEYS.API_BASE, norm);
            else targetWin.localStorage.removeItem(CONFIG.STORAGE_KEYS.API_BASE);
        } catch (e) {}
        return norm;
    }

    function getNeteaseApiBases() {
        const custom = getCustomNeteaseApiBase();
        const defaults = Array.isArray(CONFIG.API_BASES) ? CONFIG.API_BASES : [CONFIG.API_BASE];
        return [...new Set([custom, ...defaults].map(normalizeNeteaseApiBase).filter(Boolean))];
    }

    async function neteaseApiFetch(endpoint, useTimestamp = true, timeoutMs = 6000) {
        const bases = getNeteaseApiBases();
        const isQrEp = /^\/login\/qr\//.test(endpoint);
        const hasCookie = !isQrEp && Boolean(STATE.userCookie);
        let lastErr = new Error('NO_NETEASE_API');

        for (const base of bases) {
            let url = base + endpoint;
            if (useTimestamp) {
                url += (url.includes('?') ? '&' : '?') + 'timestamp=' + Date.now();
            }
            if (!/[?&]realIP=/i.test(url)) {
                url += (url.includes('?') ? '&' : '?') + 'realIP=' + encodeURIComponent(CONFIG.NETEASE_REAL_IP || '116.25.146.177');
            }
            if (isQrEp && !/[?&]noCookie=/i.test(url)) {
                url += (url.includes('?') ? '&' : '?') + 'noCookie=true';
            }

            try {
                const opts = hasCookie
                    ? {
                        method: 'POST',
                        credentials: 'omit',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
                        body: 'cookie=' + encodeURIComponent(STATE.userCookie)
                    }
                    : { method: 'GET', credentials: 'omit' };
                const r = await fetchWithTimeout(url, opts, timeoutMs);
                if (!r.ok) throw new Error('Direct HTTP ' + r.status);
                const j = await r.json();
                if (j && typeof j === 'object') return j;
            } catch (err) {
                lastErr = err;
                if (!hasCookie) {
                    try {
                        const proxy = `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`;
                        const pr = await fetchWithTimeout(proxy, { credentials: 'omit' }, timeoutMs);
                        if (pr.ok) {
                            const pj = await pr.json();
                            if (pj && typeof pj === 'object') return pj;
                        }
                    } catch (e) {}
                }
            }
        }
        throw lastErr;
    }

    async function searchNeteaseMultiFallback(kw, limit = 12) {
        const cleanKw = String(kw || '').trim();
        if (!cleanKw) return [];
        const out = [];
        // 1. VKeys 网易云
        try {
            const vk = await fetchJSON(`${CONFIG.API_VKEYS}/netease?word=${encodeURIComponent(cleanKw)}&num=${limit}`, 4500);
            const arr = Array.isArray(vk) ? vk : (Array.isArray(vk?.data) ? vk.data : []);
            arr.slice(0, limit).forEach((x) => {
                const sid = String(x?.id || x?.song_id || '').trim();
                if (!sid) return;
                out.push({
                    title: String(x.song || x.name || x.title || '未知曲目').trim(),
                    artist: Array.isArray(x.singer) ? x.singer.join(' / ') : String(x.singer || x.artist || '未知歌手').trim(),
                    artistId: '',
                    artists: [],
                    id: sid,
                    origNeteaseId: sid,
                    source: 'netease',
                    apiType: 'netease',
                    cover: normalizeMediaUrl(x.cover || x.pic || ''),
                    badge: '网易云'
                });
            });
            if (out.length) return out;
        } catch (e) {}
        // 2. GD Studio 多域名
        for (const gdBase of (CONFIG.GD_APIS || [CONFIG.API_GD])) {
            try {
                const gd = await fetchJSON(`${gdBase}?types=search&count=${limit}&source=netease&name=${encodeURIComponent(cleanKw)}`, 4500);
                if (Array.isArray(gd) && gd.length) {
                    gd.slice(0, limit).forEach((it) => {
                        const sid = String(it?.id || '').trim();
                        if (!sid) return;
                        out.push({
                            title: String(it.name || '未知曲目').trim(),
                            artist: Array.isArray(it.artist) ? it.artist.join(' / ') : String(it.artist || '未知歌手').trim(),
                            artistId: '',
                            artists: [],
                            id: sid,
                            origNeteaseId: sid,
                            source: 'netease',
                            apiType: 'netease',
                            cover: normalizeMediaUrl(it.pic || ''),
                            badge: '网易云'
                        });
                    });
                    if (out.length) return out;
                }
            } catch (e) {}
        }
        // 3. Meting 公共节点
        for (const api of (CONFIG.METING_APIS || [])) {
            try {
                const r = await fetchWithTimeout(`${api}${api.includes('?') ? '&' : '?'}server=netease&type=search&id=${encodeURIComponent(cleanKw)}`, { credentials: 'omit' }, 4200);
                if (!r.ok) continue;
                const arr = await r.json();
                if (Array.isArray(arr) && arr.length) {
                    arr.slice(0, limit).forEach((x) => {
                        const rawU = String(x?.url || '');
                        const sid = String(x?.id || x?.song_id || (rawU.match(/[?&]id=(\d+)/) || [])[1] || '').trim();
                        if (!sid) return;
                        out.push({
                            title: String(x.name || x.title || '未知曲目').trim(),
                            artist: [].concat(x.artist || x.author || []).join(' / ') || '未知歌手',
                            artistId: '',
                            artists: [],
                            id: sid,
                            origNeteaseId: sid,
                            source: 'netease',
                            apiType: 'netease',
                            cover: normalizeMediaUrl(x.pic || ''),
                            badge: '网易云'
                        });
                    });
                    if (out.length) return out;
                }
            } catch (e) {}
        }
        return out;
    }

    // 11. 双语 LRC 歌词解析 & 普通清爽整行高亮滚动渲染（完美兼容网易云歌词）
    function parseSingleLrcMap(raw) {
        const lines = String(raw || '').split(/\r?\n/);
        const items = [];
        const timeReg = /\[(\d{1,3}):(\d{1,2})(?:\.(\d{1,3}))?\]/g;
        for (const line of lines) {
            const text = line.replace(/\[\d{1,3}:\d{1,2}(?:\.\d{1,3})?\]/g, '').trim();
            if (!text || /^\/\/$/.test(text)) continue;
            let m;
            timeReg.lastIndex = 0;
            while ((m = timeReg.exec(line)) !== null) {
                const min = parseInt(m[1], 10);
                const sec = parseInt(m[2], 10);
                const ms = m[3] ? parseInt(m[3].padEnd(3, '0'), 10) : 0;
                items.push({ time: min * 60 + sec + ms / 1000, text });
            }
        }
        items.sort((a, b) => a.time - b.time);
        return items;
    }

    function parseBilingualLrc(rawOrig, rawTrans) {
        const origList = parseSingleLrcMap(rawOrig);
        if (!origList.length) return [];

        const transList = parseSingleLrcMap(rawTrans);

        if (transList.length > 0) {
            return origList.map((o) => {
                let bestTrans = '';
                let minDiff = 0.65;
                for (const t of transList) {
                    const diff = Math.abs(t.time - o.time);
                    if (diff < minDiff) {
                        minDiff = diff;
                        bestTrans = t.text;
                    }
                }
                if (bestTrans && bestTrans !== o.text) {
                    return { time: o.time, text: o.text, trans: bestTrans };
                }
                return { time: o.time, text: o.text, trans: '' };
            });
        }

        const merged = [];
        for (const item of origList) {
            const last = merged[merged.length - 1];
            if (last && Math.abs(last.time - item.time) < 0.08 && !last.trans && last.text !== item.text) {
                last.trans = item.text;
            } else if (item.text.includes(' / ') && /[\u4e00-\u9fa5]/.test(item.text)) {
                const parts = item.text.split(' / ');
                if (parts.length === 2 && !/[\u4e00-\u9fa5]/.test(parts[0])) {
                    merged.push({ time: item.time, text: parts[0].trim(), trans: parts[1].trim() });
                } else {
                    merged.push({ time: item.time, text: item.text, trans: '' });
                }
            } else {
                merged.push({ time: item.time, text: item.text, trans: '' });
            }
        }
        return merged;
    }

    async function fetchTrackCoverAndLyrics(song, token) {
        STATE.lyrics = [];
        STATE.currentLyricIdx = -1;
        renderLyricsDOM();

        if (!song) return;

        if (song.source === 'bilibili' || song.apiType === 'bilibili') {
            return;
        }

        let rawLrc = song.lrcTextRaw || '';
        let rawTransLrc = '';

        if ((song.apiType === 'qq_open' || song.source === 'qq_open') && !rawLrc) {
            try {
                const qqDetail = await fetchQQTrackOpenApiDetail(song);
                if (token === STATE.loadToken && qqDetail) {
                    if (qqDetail.cover && !song.cover) {
                        song.cover = qqDetail.cover;
                        updateCoverImages(song.cover);
                    }
                    if (qqDetail.lyric) {
                        rawLrc = qqDetail.lyric;
                        song.lrcTextRaw = qqDetail.lyric;
                    }
                }
            } catch (e) {}
        }

        if (!song.cover && song.id && (song.source === 'netease' || !song.source)) {
            try {
                const detail = await neteaseApiFetch(`/song/detail?ids=${song.id}`, false);
                if (token === STATE.loadToken && detail?.songs?.[0]?.al?.picUrl) {
                    song.cover = detail.songs[0].al.picUrl;
                    saveState();
                    updateCoverImages(song.cover);
                }
            } catch (e) {}
        }

        if (song.id && (song.source === 'netease' || !song.source)) {
            try {
                const lrcData = await neteaseApiFetch(`/lyric?id=${song.id}`, false);
                if (!rawLrc && lrcData?.lrc?.lyric) {
                    rawLrc = lrcData.lrc.lyric;
                }
                if (lrcData?.tlyric?.lyric) {
                    rawTransLrc = lrcData.tlyric.lyric;
                }
            } catch (e) {}
        }

        if ((!rawLrc || !rawTransLrc) && song.title) {
            try {
                const kw = `${song.title} ${song.artist || ''}`.trim();
                const searchRes = await neteaseApiFetch(`/cloudsearch?keywords=${encodeURIComponent(kw)}&limit=2`, false);
                const matchedId = searchRes?.result?.songs?.[0]?.id;
                if (matchedId) {
                    if (!song.cover && searchRes.result.songs[0].al?.picUrl) {
                        song.cover = searchRes.result.songs[0].al.picUrl;
                        updateCoverImages(song.cover);
                    }
                    const lrcData = await neteaseApiFetch(`/lyric?id=${matchedId}`, false);
                    if (!rawLrc && lrcData?.lrc?.lyric) rawLrc = lrcData.lrc.lyric;
                    if (!rawTransLrc && lrcData?.tlyric?.lyric) rawTransLrc = lrcData.tlyric.lyric;
                }
            } catch (e) {}
        }

        if (!rawLrc && song.id && song.source !== 'qq_open') {
            for (const api of CONFIG.METING_APIS) {
                try {
                    const u = `${api}?server=${song.source || 'netease'}&type=lrc&id=${song.id}`;
                    const r = await fetchWithTimeout(u, {}, 3500);
                    if (r.ok) {
                        const txt = await r.text();
                        if (txt && txt.includes('[')) {
                            rawLrc = txt;
                            break;
                        }
                    }
                } catch (e) {}
            }
        }

        if (token !== STATE.loadToken) return;
        STATE.lyrics = parseBilingualLrc(rawLrc, rawTransLrc);
        renderLyricsDOM();
        syncLyricsByTime(audio.currentTime || 0, true);
    }

    function renderLyricsDOM() {
        if (!elLyricsScroll) return;
        elLyricsScroll.innerHTML = '';
        STATE.lyricNodes = [];
        STATE.lastActiveLyricNode = null;

        const song = getCurrentPlayingSong();
        if (!STATE.lyrics.length) {
            const isBiliCur = song && (song.source === 'bilibili' || song.apiType === 'bilibili');
            elLyricsScroll.innerHTML = `<div class="am-lyrics-empty">${
                isBiliCur
                    ? 'B站纯音频 · 不自动匹配歌词'
                    : (STATE.isResolvingTrack ? '正在加载歌词...' : (song ? '纯音乐 / 暂无滚动歌词' : '尚未播放曲目'))
            }</div>`;
            if (!STATE.isResolvingTrack) {
                elIslandLyric.textContent = song ? (song.artist || 'Apple Music') : '点击展开曲库选歌';
                updateFloatingLyricsText(song ? `${song.title} — ${song.artist || '未知歌手'}` : 'Apple Music', '');
            }
            return;
        }
        const frag = targetDoc.createDocumentFragment();
        STATE.lyrics.forEach((item, idx) => {
            const div = targetDoc.createElement('div');
            div.className = 'am-lyric-item';
            div.dataset.idx = String(idx);

            const origSpan = targetDoc.createElement('div');
            origSpan.textContent = item.text;
            div.appendChild(origSpan);

            if (item.trans) {
                const transDiv = targetDoc.createElement('div');
                transDiv.className = 'am-lyric-trans';
                transDiv.textContent = item.trans;
                div.appendChild(transDiv);
            }

            div.addEventListener('click', (e) => {
                e.stopPropagation();
                if (audio.getAttribute('src') && !STATE.isResolvingTrack) {
                    audio.currentTime = item.time;
                    if (audio.paused) audio.play().catch(() => {});
                }
                STATE.userScrollingLyrics = false;
                elLyricsScroll.classList.remove('is-user-scrolling');
                syncLyricsByTime(item.time, true);
            });
            STATE.lyricNodes.push(div);
            frag.appendChild(div);
        });
        elLyricsScroll.appendChild(frag);
    }

    function syncLyricsByTime(currentTime, forceScroll = false) {
        if (STATE.isResolvingTrack) return;
        const song = getCurrentPlayingSong();
        if (!STATE.lyrics.length) {
            if (song) {
                elIslandLyric.textContent = song.artist || 'Apple Music';
                updateFloatingLyricsText(`${song.title} — ${song.artist || '未知歌手'}`, '');
            }
            return;
        }
        let activeIdx = -1;
        for (let i = 0; i < STATE.lyrics.length; i++) {
            if (STATE.lyrics[i].time <= currentTime + 0.18) {
                activeIdx = i;
            } else {
                break;
            }
        }
        if (activeIdx < 0) activeIdx = 0;

        if (activeIdx !== STATE.currentLyricIdx || forceScroll) {
            STATE.currentLyricIdx = activeIdx;
            const curItem = STATE.lyrics[activeIdx];
            if (curItem) {
                elIslandLyric.textContent = curItem.trans
                    ? `${curItem.text} · ${curItem.trans}`
                    : curItem.text;
                updateFloatingLyricsText(curItem.text, curItem.trans || '');
            }
            const nextNode = STATE.lyricNodes[activeIdx] || null;
            if (STATE.lastActiveLyricNode && STATE.lastActiveLyricNode !== nextNode) {
                STATE.lastActiveLyricNode.classList.remove('is-active');
            }
            if (nextNode) {
                nextNode.classList.add('is-active');
            }
            STATE.lastActiveLyricNode = nextNode;
            if (!STATE.userScrollingLyrics || forceScroll) {
                scrollToActiveLyric(false);
            }
        }
    }

    function scrollToActiveLyric(instant = false) {
        if (STATE.view !== 'app' || STATE.appTab !== 'lyrics') return;
        const activeEl = elLyricsScroll.querySelector('.am-lyric-item.is-active');
        if (!activeEl) return;
        const containerH = elLyricsScroll.clientHeight;
        const targetTop = activeEl.offsetTop - containerH * 0.36 + activeEl.clientHeight / 2;
        elLyricsScroll.scrollTo({
            top: Math.max(0, targetTop),
            behavior: instant ? 'auto' : 'smooth'
        });
    }

    function onUserLyricScrollInteract() {
        STATE.userScrollingLyrics = true;
        elLyricsScroll.classList.add('is-user-scrolling');
        clearTimeout(STATE.userScrollTimer);
        STATE.userScrollTimer = setTimeout(() => {
            STATE.userScrollingLyrics = false;
            elLyricsScroll.classList.remove('is-user-scrolling');
            scrollToActiveLyric(false);
        }, 3200);
    }
    elLyricsScroll.addEventListener('wheel', onUserLyricScrollInteract, { passive: true });
    elLyricsScroll.addEventListener('touchstart', onUserLyricScrollInteract, { passive: true });
    elLyricsScroll.addEventListener('touchmove', onUserLyricScrollInteract, { passive: true });
    elLyricsScroll.addEventListener('pointerdown', onUserLyricScrollInteract);

    // 12. 封面与界面信息同步
    function updateCoverImages(coverUrl) {
        const cleanUrl = normalizeMediaUrl(coverUrl);
        const pairs = [
            [elMiniCover, elMiniImg],
            [elIslandCover, elIslandImg],
            [elAppMiniCover, elAppMiniImg],
            [elBigArtwork, elBigImg]
        ];
        pairs.forEach(([wrap, img]) => {
            if (cleanUrl) {
                if (img.getAttribute('src') !== cleanUrl) {
                    img.src = cleanUrl;
                }
                img.onload = () => wrap.classList.add('has-img');
                img.onerror = () => wrap.classList.remove('has-img');
                wrap.classList.add('has-img');
            } else {
                img.removeAttribute('src');
                wrap.classList.remove('has-img');
            }
        });
        if (cleanUrl) {
            elAmbient.style.backgroundImage = `url("${cleanUrl}")`;
        } else {
            elAmbient.style.backgroundImage = 'none';
        }
    }

    function getSongKey(song) {
        if (!song) return '';
        return `${song.source || 'local'}:${song.id || song.src || song.title}`;
    }

    function updatePlayerUI() {
        const song = getCurrentPlayingSong();
        const hasValidSrc = !!audio.getAttribute('src') && !STATE.isResolvingTrack;
        const isPlaying = !audio.paused && hasValidSrc;

        shell.classList.toggle('is-playing', isPlaying);

        const playIcon = isPlaying ? ICONS.pause : ICONS.play;
        btnMiniPlay.innerHTML = playIcon;
        btnIslandPlay.innerHTML = playIcon;
        btnAppPlay.innerHTML = playIcon;
        if (btnFloatPlay) btnFloatPlay.innerHTML = playIcon;

        if (STATE.isResolvingTrack) {
            elMiniStatus.textContent = '正在加载...';
        } else {
            elMiniStatus.textContent = isPlaying ? '正在播放' : '已暂停';
        }
        elMiniTitle.textContent = song ? song.title : 'Apple Music';

        elIslandTitle.textContent = song ? `${song.title} — ${song.artist || '未知歌手'}` : '未选择曲目';
        elAppSong.textContent = song ? song.title : '未选择曲目';
        elAppArtist.textContent = song ? (song.artist || '未知歌手') : 'Apple Music';
        elAppMiniTitle.textContent = song ? song.title : '未选择曲目';
        elAppMiniArtist.textContent = song ? (song.artist || '未知歌手') : 'Apple Music';

        updateCoverImages(song ? song.cover : '');

        const isFav = song && STATE.favorites.has(getSongKey(song));
        const favSvg = isFav ? ICONS.starFilled : ICONS.starOutline;
        btnIslandFav.innerHTML = favSvg;
        btnAppFav.innerHTML = favSvg;
        btnAppMiniFav.innerHTML = favSvg;

        if (STATE.playMode === 'shuffle') {
            btnAppMode.innerHTML = ICONS.shuffle;
            btnAppMode.title = '当前：随机播放（点击切换为单曲循环）';
        } else if (STATE.playMode === 'one') {
            btnAppMode.innerHTML = ICONS.repeatOne;
            btnAppMode.title = '当前：单曲循环（点击切换为顺序播放）';
        } else {
            btnAppMode.innerHTML = ICONS.repeat;
            btnAppMode.title = '当前：顺序播放（点击切换为随机播放）';
        }
        // 切歌解析期间保持 MediaSession 为 playing，防止安卓/ColorOS 误判「未在播放」并瞬间冻结浏览器进程
        syncSystemMediaSession(song, isPlaying || (STATE.isResolvingTrack && !STATE.userPaused));
    }

    // 注册系统 MediaSession（锁屏/通知栏切歌 + 告诉手机系统这是活跃音乐播放器，防止后台被冻结暂停）
    function syncSystemMediaSession(song, isPlaying) {
        try {
            const ms = targetWin.navigator && targetWin.navigator.mediaSession;
            if (!ms) return;
            ms.playbackState = isPlaying ? 'playing' : 'paused';
            if (song && typeof targetWin.MediaMetadata === 'function') {
                const artUrl = normalizeMediaUrl(song.cover || '');
                ms.metadata = new targetWin.MediaMetadata({
                    title: song.title || 'Apple Music',
                    artist: song.artist || '未知歌手',
                    album: song.playlistName || '灵动岛音乐播放器',
                    artwork: artUrl ? [{ src: artUrl, sizes: '512x512', type: 'image/jpeg' }] : []
                });
            }
        } catch (e) {}
    }

    (function initMediaSessionHandlers() {
        try {
            const ms = targetWin.navigator && targetWin.navigator.mediaSession;
            if (!ms || typeof ms.setActionHandler !== 'function') return;
            const safeBind = (action, fn) => {
                try { ms.setActionHandler(action, fn); } catch (e) {}
            };
            safeBind('play', () => {
                STATE.userPaused = false;
                if (audio.paused) togglePlay();
            });
            safeBind('pause', () => {
                STATE.userPaused = true;
                if (!audio.paused) audio.pause();
            });
            safeBind('previoustrack', () => playPrev());
            safeBind('nexttrack', () => playNext(false));
            safeBind('seekto', (details) => {
                if (details && typeof details.seekTime === 'number' && isFinite(audio.duration)) {
                    audio.currentTime = Math.max(0, Math.min(audio.duration, details.seekTime));
                    syncLyricsByTime(audio.currentTime, true);
                }
            });
        } catch (e) {}
    })();

    // 13. 播放引擎：支持本地歌单按序播放 & 日推/云端歌单直接在线展开按序播放
    function getActivePlayingGroupIndices() {
        if (!STATE.playlist.length) return [];
        const curSong = STATE.playlist[STATE.currentIndex];
        const targetGroup = STATE.playingGroup || (curSong && curSong.playlistName) || '默认歌单';
        const groupIndices = [];
        STATE.playlist.forEach((s, idx) => {
            if ((s.playlistName || '默认歌单') === targetGroup) {
                groupIndices.push(idx);
            }
        });
        if (!groupIndices.length) {
            return STATE.playlist.map((_, idx) => idx);
        }
        return groupIndices;
    }

    async function tryResolveFromNeteaseWithTimeout(song, token, customTimeoutMs = CONFIG.NETEASE_TIMEOUT_MS, allowMetingFallback = false) {
        if (!song.id) return null;
        const startTime = Date.now();
        for (const level of ['exhigh', 'standard']) {
            if (token !== STATE.loadToken) return null;
            const elapsed = Date.now() - startTime;
            const remain = Math.max(1500, customTimeoutMs - elapsed);
            try {
                const res = await neteaseApiFetch(`/song/url/v1?id=${song.id}&level=${level}`, true, remain);
                const item = res?.data?.[0];
                if (item && item.url) {
                    if (item.freeTrialInfo && !allowMetingFallback) {
                        return null;
                    }
                    return normalizeMediaUrl(item.url);
                }
            } catch (e) {
                if (Date.now() - startTime >= customTimeoutMs) break;
            }
        }
        // VKeys 网易云直链兜底
        if (token === STATE.loadToken) {
            try {
                const vk = await fetchJSON(`${CONFIG.API_VKEYS}/netease?id=${encodeURIComponent(song.id)}`, 3800);
                const u = normalizeMediaUrl(vk?.data?.url || vk?.url || '');
                if (u) return u;
            } catch (e) {}
        }
        // GD Studio 新旧多域名网易云直链兜底
        for (const gdBase of (CONFIG.GD_APIS || [CONFIG.API_GD])) {
            if (token !== STATE.loadToken) return null;
            try {
                const gd = await fetchJSON(`${gdBase}?types=url&id=${encodeURIComponent(song.id)}&source=netease&br=320`, 3800);
                const u = normalizeMediaUrl(gd?.url || '');
                if (u) return u;
            } catch (e) {}
        }
        if (allowMetingFallback) {
            for (const api of CONFIG.METING_APIS) {
                if (token !== STATE.loadToken) return null;
                try {
                    const r = await fetchWithTimeout(`${api}?server=netease&type=song&id=${song.id}`, { credentials: 'omit' }, 4000);
                    if (r.ok) {
                        const arr = await r.json();
                        if (Array.isArray(arr) && arr[0]?.url) {
                            return normalizeMediaUrl(arr[0].url);
                        }
                    }
                } catch (e) {}
            }
            return `https://music.163.com/song/media/outer/url?id=${song.id}.mp3`;
        }
        return null;
    }

    async function tryResolveFromFallbackSources(song, token) {
        const kw = `${song.title} ${song.artist || ''}`.trim();
        if (!kw) return null;

        try {
            const qqMatches = await searchQQMusicOpenApi(kw, 3);
            if (qqMatches.length > 0 && token === STATE.loadToken) {
                const qqInfo = await fetchQQTrackOpenApiDetail(qqMatches[0]);
                if (qqInfo && qqInfo.src) {
                    return {
                        url: qqInfo.src,
                        backups: qqInfo.sources || [qqInfo.src],
                        cover: qqInfo.cover || '',
                        sourceName: 'QQ音乐渠道'
                    };
                }
            }
        } catch (e) {}

        for (const gdBase of (CONFIG.GD_APIS || [CONFIG.API_GD])) {
            try {
                const gdList = await fetchJSON(`${gdBase}?types=search&count=3&source=netease&name=${encodeURIComponent(kw)}`, 3800);
                if (Array.isArray(gdList) && gdList[0]?.id && token === STATE.loadToken) {
                    const gdUrlData = await fetchJSON(`${gdBase}?types=url&id=${gdList[0].id}&source=netease`, 3800);
                    if (gdUrlData && gdUrlData.url) {
                        return {
                            url: normalizeMediaUrl(gdUrlData.url),
                            backups: [],
                            cover: '',
                            sourceName: 'GD音源渠道'
                        };
                    }
                }
            } catch (e) {}
        }

        try {
            const vkSearch = await fetchJSON(`${CONFIG.API_VKEYS}/tencent?word=${encodeURIComponent(kw)}`, 3800);
            const firstVk = vkSearch?.data?.[0];
            if (firstVk && firstVk.id && token === STATE.loadToken) {
                const vkUrlData = await fetchJSON(`${CONFIG.API_VKEYS}/tencent?id=${firstVk.id}`, 3800);
                if (vkUrlData?.data?.url) {
                    return {
                        url: normalizeMediaUrl(vkUrlData.data.url),
                        backups: [],
                        cover: firstVk.cover || '',
                        sourceName: 'Vkeys腾讯渠道'
                    };
                }
            }
        } catch (e) {}

        return null;
    }

    function handleTrackLoadFailure(failedSong) {
        STATE.isResolvingTrack = false;
        if (failedSong) {
            failedSong.src = null;
        }
        STATE.consecutiveFailures = (STATE.consecutiveFailures || 0) + 1;
        updatePlayerUI();

        const queueLen = STATE.isPlayingOnlineQueue && STATE.onlineQueue
            ? STATE.onlineQueue.tracks.length
            : getActivePlayingGroupIndices().length;

        if (queueLen > 1 && STATE.consecutiveFailures < queueLen) {
            showToast(`「${failedSong ? failedSong.title : '当前歌曲'}」加载失败，自动播放下一首`);
            const nextToken = STATE.loadToken;
            setTimeout(() => {
                if (nextToken === STATE.loadToken) {
                    playNext(true);
                }
            }, 1200);
        } else {
            STATE.consecutiveFailures = 0;
            elIslandLyric.textContent = '音源加载失败，可点击右下角音源切换按钮手动换源';
            showToast(`「${failedSong ? failedSong.title : '当前歌曲'}」暂无可用音源，可点击右下按钮手动选源`);
        }
    }

    async function loadSongObject(song, autoPlay = false, options = {}) {
        if (!song) {
            updatePlayerUI();
            return;
        }
        const forceCurrentSource = Boolean(options.forceCurrentSource);
        const token = ++STATE.loadToken;

        STATE.isResolvingTrack = true;
        if (autoPlay) {
            STATE.userPaused = false;
            STATE.bgRecoveryRetries = 0;
            // 切歌瞬间保持极微静音保活流运行，阻止安卓/ColorOS 回收音频焦点与冻结渲染进程
            startBgKeepAlive();
        }
        clearTimeout(STATE.bgRecoveryTimer);
        clearTimeout(STATE.deferredMetaTimer);
        try {
            if (!autoPlay) {
                audio.pause();
                audio.currentTime = 0;
                stopBgKeepAlive(0);
            }
        } catch (e) {}

        const isHiddenNow = targetDoc.visibilityState === 'hidden';
        const isBiliTrack = (song.apiType === 'bilibili' || song.source === 'bilibili');
        resetProgressUI();
        updatePlayerUI();
        elIslandLyric.textContent = forceCurrentSource
            ? '正在按所选渠道加载音源，请稍候...'
            : (isBiliTrack ? '正在从 B站提取纯音频流...' : '正在从网易云加载音源...');

        if (!isHiddenNow) {
            renderPlaylistGroups();
            refreshCloudPlayingIndicators();
            if (STATE.appTab === 'artist') renderArtistSongsDOM();
            fetchTrackCoverAndLyrics(song, token);
        } else {
            STATE.lyrics = [];
            STATE.currentLyricIdx = -1;
        }

        let resolvedUrl = null;
        let candidateUrls = [];
        let usedFallbackNotice = false;

        const isBiliExpired = isBiliTrack && (!song.srcFetchedAt || (Date.now() - song.srcFetchedAt) > 20 * 60 * 1000);
        if (song.src && /^https?:\/\//i.test(song.src) && !isBiliExpired) {
            resolvedUrl = song.src;
            candidateUrls = Array.isArray(song.backupUrls) && song.backupUrls.length ? song.backupUrls : [song.src];
        } else {
            try {
                if (isBiliTrack && (song.bvid || song.aid || song.auSid || song.vmyMsg || song.id)) {
                    const biliDetail = await fetchBilibiliAudioDetail(song);
                    if (biliDetail && biliDetail.src) {
                        resolvedUrl = biliDetail.src;
                        candidateUrls = biliDetail.sources || [biliDetail.src];
                        if (biliDetail.bvid) song.bvid = biliDetail.bvid;
                        song.cid = biliDetail.cid || song.cid || '';
                        song.srcFetchedAt = Date.now();
                        if (biliDetail.cover && !song.cover) {
                            song.cover = biliDetail.cover;
                            updateCoverImages(song.cover);
                        }
                    }
                } else if ((song.apiType === 'qq_open' || song.source === 'qq_open') && (song.qqMid || song.id)) {
                    const qqDetail = await fetchQQTrackOpenApiDetail(song);
                    if (qqDetail && qqDetail.src) {
                        resolvedUrl = qqDetail.src;
                        candidateUrls = qqDetail.sources || [qqDetail.src];
                        if (qqDetail.cover && !song.cover) {
                            song.cover = qqDetail.cover;
                            updateCoverImages(song.cover);
                        }
                    }
                } else if (song.apiType === 'gd' && song.id) {
                    const gdData = await fetchJSON(`${CONFIG.API_GD}?types=url&id=${song.id}&source=${song.source || 'netease'}`, 6000);
                    if (gdData && gdData.url) resolvedUrl = normalizeMediaUrl(gdData.url);
                } else if (song.apiType === 'vkeys' && song.id) {
                    const vkData = await fetchJSON(`${CONFIG.API_VKEYS}/tencent?id=${song.id}`, 6000);
                    if (vkData?.data?.url) resolvedUrl = normalizeMediaUrl(vkData.data.url);
                } else {
                    const netTimeout = forceCurrentSource ? 15000 : CONFIG.NETEASE_TIMEOUT_MS;
                    resolvedUrl = await tryResolveFromNeteaseWithTimeout(song, token, netTimeout, forceCurrentSource);

                    if (!resolvedUrl && !forceCurrentSource && token === STATE.loadToken) {
                        elIslandLyric.textContent = '网易云响应超时或受限，正在从备用接口匹配...';
                        const fb = await tryResolveFromFallbackSources(song, token);
                        if (fb && fb.url) {
                            resolvedUrl = fb.url;
                            candidateUrls = fb.backups || [];
                            if (!song.cover && fb.cover) {
                                song.cover = fb.cover;
                                updateCoverImages(song.cover);
                            }
                            usedFallbackNotice = true;
                        }
                    }
                }
            } catch (err) {
                console.warn('[AppleMusicIsland] 解析音源异常:', err);
            }
        }

        if (token !== STATE.loadToken) return;

        if (!resolvedUrl) {
            if (forceCurrentSource) {
                STATE.isResolvingTrack = false;
                updatePlayerUI();
                elIslandLyric.textContent = '所选渠道暂无有效音频流，请在换源列表尝试其他条目';
                showToast('该渠道版本无法播放，请选择列表中的其他渠道版本');
                return;
            }
            handleTrackLoadFailure(song);
            return;
        }

        if (usedFallbackNotice) {
            showToast('已从其他接口抓取音源（若版本不对可点右下角按钮手动换源）', 3600);
        }

        song.src = resolvedUrl;
        if (candidateUrls.length) song.backupUrls = candidateUrls;
        try {
            if (prewarmAudio && prewarmAudio.getAttribute('src')) {
                prewarmAudio.pause();
                prewarmAudio.removeAttribute('src');
                prewarmAudio.load();
            }
        } catch (e) {}
        resetProgressUI();
        audio.src = resolvedUrl;

        if (!autoPlay) {
            STATE.isResolvingTrack = false;
            audio.load();
            syncLyricsByTime(0, true);
            updatePlayerUI();
            return;
        }

        const waitTimeoutMs = forceCurrentSource ? 14000 : (isHiddenNow ? 11000 : 7500);

        await new Promise((resolve) => {
            let settled = false;
            let backupIdx = 0;
            const timeoutId = setTimeout(async () => {
                if (settled) return;
                if (!forceCurrentSource && !isBiliTrack && !usedFallbackNotice && token === STATE.loadToken) {
                    const fb = await tryResolveFromFallbackSources(song, token);
                    if (fb && fb.url && token === STATE.loadToken && !settled) {
                        usedFallbackNotice = true;
                        song.src = fb.url;
                        audio.src = fb.url;
                        audio.load();
                        audio.play().catch(() => {});
                        showToast('原音源缓冲超时，已从其他接口抓取（可点右下角按钮手动重选）', 3600);
                        return;
                    }
                }
                settled = true;
                cleanup();
                if (token === STATE.loadToken) {
                    if (forceCurrentSource) {
                        STATE.isResolvingTrack = false;
                        updatePlayerUI();
                        showToast('所选音源缓冲超时，请尝试列表中的其他渠道');
                    } else {
                        handleTrackLoadFailure(song);
                    }
                }
                resolve();
            }, waitTimeoutMs);

            const finishStart = () => {
                if (settled) return;
                settled = true;
                cleanup();
                if (token !== STATE.loadToken) {
                    resolve();
                    return;
                }
                STATE.isResolvingTrack = false;
                STATE.consecutiveFailures = 0;
                resetProgressUI();
                syncLyricsByTime(0, true);
                if (audio.paused) {
                    audio.play().catch(() => {
                        showToast('请点击播放按钮开始播放');
                    });
                }
                updatePlayerUI();
                if (targetDoc.visibilityState !== 'hidden') {
                    renderPlaylistGroups();
                    refreshCloudPlayingIndicators();
                    stopBgKeepAlive(1500);
                } else {
                    // 后台继续让保活流衔接 4 秒，确保系统媒体服务稳定挂靠在新歌上
                    stopBgKeepAlive(4000);
                    clearTimeout(STATE.deferredMetaTimer);
                    STATE.deferredMetaTimer = setTimeout(() => {
                        if (token === STATE.loadToken) {
                            fetchTrackCoverAndLyrics(song, token);
                        }
                    }, 3000);
                }
                resolve();
            };

            const onError = async () => {
                if (settled) return;
                const backups = song.backupUrls || [];
                if (backupIdx + 1 < backups.length && token === STATE.loadToken) {
                    backupIdx++;
                    audio.src = backups[backupIdx];
                    audio.load();
                    audio.play().catch(() => {});
                    return;
                }
                if (!forceCurrentSource && !isBiliTrack && !usedFallbackNotice && token === STATE.loadToken) {
                    usedFallbackNotice = true;
                    const fb = await tryResolveFromFallbackSources(song, token);
                    if (fb && fb.url && token === STATE.loadToken && !settled) {
                        song.src = fb.url;
                        audio.src = fb.url;
                        audio.load();
                        audio.play().catch(() => {});
                        showToast('网易云音源受限，已从其他接口抓取（可点右下角按钮手动重选）', 3600);
                        return;
                    }
                }
                settled = true;
                cleanup();
                if (token === STATE.loadToken) {
                    if (forceCurrentSource) {
                        STATE.isResolvingTrack = false;
                        updatePlayerUI();
                        showToast('该渠道音频流不可用，请在列表尝试其他版本');
                    } else {
                        handleTrackLoadFailure(song);
                    }
                }
                resolve();
            };

            function cleanup() {
                clearTimeout(timeoutId);
                audio.removeEventListener('playing', finishStart);
                audio.removeEventListener('canplay', finishStart);
                audio.removeEventListener('error', onError);
            }

            audio.addEventListener('playing', finishStart, { once: true });
            audio.addEventListener('canplay', finishStart, { once: true });
            audio.addEventListener('error', onError);
            // 立即发起 load + play，零空窗保持浏览器媒体播放态，彻底防止 ColorOS 冻结渲染进程
            audio.load();
            audio.play().catch(() => {});
        });
    }

    async function loadTrack(index, autoPlay = false, options = {}) {
        if (!STATE.playlist.length) {
            updatePlayerUI();
            return;
        }
        STATE.isPlayingOnlineQueue = false;
        STATE.currentIndex = (index + STATE.playlist.length) % STATE.playlist.length;
        const song = STATE.playlist[STATE.currentIndex];
        if (song && song.playlistName) {
            STATE.playingGroup = song.playlistName;
        }
        saveState();
        await loadSongObject(song, autoPlay, options);
    }

    async function playOnlinePlaylistTrack(queueId, queueName, tracks, trackIdx) {
        if (!Array.isArray(tracks) || !tracks.length) return;
        const safeIdx = (trackIdx + tracks.length) % tracks.length;
        STATE.isPlayingOnlineQueue = true;
        STATE.onlineQueue = {
            id: queueId,
            name: queueName,
            tracks,
            currentIndex: safeIdx
        };
        STATE.consecutiveFailures = 0;
        await loadSongObject(tracks[safeIdx], true);
    }

    // 14. 当前歌曲多渠道音源手动切换面板
    async function openSourceSwitcherForCurrentSong() {
        const body = $('#am-source-candidates-body');
        if (!body) return;
        const song = getCurrentPlayingSong();
        if (!song) {
            body.innerHTML = `<div style="text-align:center;padding:36px 12px;color:var(--am-ui-subtle, rgba(255,255,255,0.45));font-size:12px;">当前尚未选择任何播放曲目</div>`;
            return;
        }

        const sToken = ++STATE.sourceSearchToken;
        const kw = `${song.title} ${song.artist || ''}`.trim();

        body.innerHTML = `
            <div class="am-source-sec-hdr">
                <span>默认渠道 · 网易云音乐</span>
                <span style="font-weight:500;font-size:10.5px;">锁定原版不自动跳其他平台</span>
            </div>
            <div id="am-src-netease-list">
                <div style="padding:14px 4px;font-size:12px;color:var(--am-ui-muted, rgba(255,255,255,0.56));">正在检索网易云版本...</div>
            </div>
            <div class="am-source-sec-hdr" style="margin-top:8px;">
                <span>其他渠道抓取 · QQ / B站音频 / GD / Vkeys</span>
                <span style="font-weight:500;font-size:10.5px;">点击即可切换音源</span>
            </div>
            <div id="am-src-other-list">
                <div style="padding:14px 4px;font-size:12px;color:var(--am-ui-muted, rgba(255,255,255,0.56));">正在跨渠道抓取「${song.title}」的其他版本...</div>
            </div>
        `;

        const neteaseCandidates = [];
        const otherCandidates = [];

        const origNetId = song.origNeteaseId || ((song.source === 'netease' || !song.source) && song.id ? String(song.id) : '');
        if (origNetId) {
            neteaseCandidates.push({
                title: song.title,
                artist: song.artist || '未知歌手',
                album: '当前歌曲绑定的网易云原版（耐心等待，不跳其他渠道）',
                id: origNetId,
                source: 'netease',
                apiType: 'netease',
                cover: song.cover || '',
                badge: '网易云原版'
            });
        }

        await Promise.allSettled([
            (async () => {
                try {
                    const res = await neteaseApiFetch(`/cloudsearch?keywords=${encodeURIComponent(kw)}&limit=6`, false);
                    const songs = res?.result?.songs || [];
                    songs.forEach((s) => {
                        const sid = String(s.id);
                        if (!neteaseCandidates.some((x) => x.id === sid)) {
                            neteaseCandidates.push({
                                title: s.name,
                                artist: (s.ar || []).map((a) => a.name).join(' / ') || '未知歌手',
                                album: s.al?.name ? `《${s.al.name}》` : '网易云曲库',
                                id: sid,
                                source: 'netease',
                                apiType: 'netease',
                                cover: s.al?.picUrl || '',
                                badge: '网易云'
                            });
                        }
                    });
                } catch (e) {}
            })(),
            (async () => {
                try {
                    const qqList = await searchQQMusicOpenApi(kw, 6);
                    qqList.forEach((item) => {
                        otherCandidates.push({
                            ...item,
                            album: 'QQ音乐渠道（支持VIP曲目）',
                            badge: 'QQ音源'
                        });
                    });
                } catch (e) {}
            })(),
            (async () => {
                try {
                    const biliList = await searchBilibiliAudio(kw, 5);
                    biliList.forEach((item) => {
                        otherCandidates.push({
                            ...item,
                            album: item.durationText ? `B站视频转纯音频 · 时长 ${item.durationText}` : 'B站视频转纯音频',
                            badge: item.badge || 'B站音频'
                        });
                    });
                } catch (e) {}
            })(),
            (async () => {
                try {
                    const gdRes = await fetchJSON(`${CONFIG.API_GD}?types=search&count=5&source=netease&name=${encodeURIComponent(kw)}`, 4500);
                    if (Array.isArray(gdRes)) {
                        gdRes.forEach((item) => {
                            otherCandidates.push({
                                title: item.name,
                                artist: Array.isArray(item.artist) ? item.artist.join(' / ') : (item.artist || '未知歌手'),
                                album: item.album ? `《${item.album}》` : 'GD音乐台渠道',
                                id: String(item.id),
                                source: 'netease',
                                apiType: 'gd',
                                cover: '',
                                badge: 'GD渠道'
                            });
                        });
                    }
                } catch (e) {}
            })(),
            (async () => {
                try {
                    const vkRes = await fetchJSON(`${CONFIG.API_VKEYS}/tencent?word=${encodeURIComponent(kw)}`, 4500);
                    if (vkRes && Array.isArray(vkRes.data)) {
                        vkRes.data.slice(0, 5).forEach((item) => {
                            otherCandidates.push({
                                title: item.song,
                                artist: item.singer || '未知歌手',
                                album: item.album ? `《${item.album}》` : 'Vkeys腾讯渠道',
                                id: String(item.id),
                                source: 'tencent',
                                apiType: 'vkeys',
                                cover: item.cover || '',
                                badge: 'Vkeys渠道'
                            });
                        });
                    }
                } catch (e) {}
            })()
        ]);

        if (sToken !== STATE.sourceSearchToken) return;

        const netBox = $('#am-src-netease-list');
        const otherBox = $('#am-src-other-list');
        if (!netBox || !otherBox) return;

        if (!neteaseCandidates.length) {
            netBox.innerHTML = `<div style="padding:12px 4px;font-size:11.5px;color:var(--am-ui-subtle, rgba(255,255,255,0.45));">未检索到网易云同名曲目</div>`;
        } else {
            netBox.innerHTML = neteaseCandidates.map((c, i) => `
                <div class="am-song-row am-cand-net-row" data-cidx="${i}">
                    <div class="am-song-row-info">
                        <div class="am-song-row-title">[${c.badge}] ${c.title} — ${c.artist}</div>
                        <div class="am-song-row-sub">${c.album}</div>
                    </div>
                    <button class="am-pill-btn is-ghost" style="height:24px;font-size:11px;">选用</button>
                </div>
            `).join('');

            netBox.querySelectorAll('.am-cand-net-row').forEach((row) => {
                row.addEventListener('click', () => {
                    const c = neteaseCandidates[parseInt(row.getAttribute('data-cidx'), 10)];
                    if (!c) return;
                    applyChosenSourceToCurrentSong(c, true);
                });
            });
        }

        if (!otherCandidates.length) {
            otherBox.innerHTML = `<div style="padding:12px 4px;font-size:11.5px;color:var(--am-ui-subtle, rgba(255,255,255,0.45));">暂未从其他渠道检索到候选版本</div>`;
        } else {
            otherBox.innerHTML = otherCandidates.map((c, i) => `
                <div class="am-song-row am-cand-other-row" data-cidx="${i}">
                    <div class="am-song-row-info">
                        <div class="am-song-row-title">[${c.badge}] ${c.title} — ${c.artist}</div>
                        <div class="am-song-row-sub">${c.album}</div>
                    </div>
                    <button class="am-pill-btn is-ghost" style="height:24px;font-size:11px;">切换</button>
                </div>
            `).join('');

            otherBox.querySelectorAll('.am-cand-other-row').forEach((row) => {
                row.addEventListener('click', () => {
                    const c = otherCandidates[parseInt(row.getAttribute('data-cidx'), 10)];
                    if (!c) return;
                    applyChosenSourceToCurrentSong(c, true);
                });
            });
        }
    }

    function applyChosenSourceToCurrentSong(cand, lockSource = true) {
        const song = getCurrentPlayingSong();
        if (!song || !cand) return;

        if (cand.source === 'netease' && cand.id) {
            song.origNeteaseId = String(cand.id);
        } else if (cand.source && cand.source !== 'netease') {
            song.origNeteaseId = '';
        }

        if (cand.title) song.title = String(cand.title).trim();
        if (cand.artist) {
            song.artist = String(cand.artist).trim();
            song.artists = Array.isArray(cand.artists) && cand.artists.length
                ? cand.artists
                : song.artist.split(/\s*\/\s*/).filter(Boolean).map((n) => ({ id: '', name: n }));
            song.artistId = cand.artistId ? String(cand.artistId) : '';
        }
        if (cand.album) song.album = String(cand.album).trim();

        song.id = cand.id;
        song.qqMid = cand.qqMid || '';
        song.qqKey = cand.qqKey || '';
        song.qqPicId = cand.qqPicId || '';
        song.qqLyricId = cand.qqLyricId || '';
        song.vkId = cand.vkId || '';
        song.bvid = cand.bvid || '';
        song.aid = cand.aid || '';
        song.auSid = cand.auSid || '';
        song.cid = cand.cid || '';
        song.biliPage = cand.biliPage || 1;
        song.vmyMsg = cand.vmyMsg || '';
        song.vmyN = cand.vmyN || 0;
        song.directPlayUrl = cand.directPlayUrl || '';
        song.srcFetchedAt = 0;
        song.source = cand.source;
        song.apiType = cand.apiType;
        song.src = null;
        song.backupUrls = [];
        song.lrcTextRaw = '';
        STATE.lyrics = [];
        STATE.currentLyricIdx = -1;
        if (cand.cover) song.cover = cand.cover;

        saveState();
        updatePlayerUI();
        renderPlaylistGroups();
        refreshCloudPlayingIndicators();
        showToast(`已切换为 [${cand.badge}] ${song.title} - ${song.artist}`);
        setAppTab(STATE.prevAppTab || 'cover');
        loadSongObject(song, true, { forceCurrentSource: lockSource });
    }

    $('#am-source-refresh-btn').addEventListener('click', () => openSourceSwitcherForCurrentSong());
    $('#am-source-close-btn').addEventListener('click', () => setAppTab(STATE.prevAppTab || 'cover'));

    // 15. 收藏歌曲到网易云 APP 云端歌单（双向数据互通，仅显示纯歌单名称无头图，点击即收藏）
    async function openCollectSongPicker(targetSong) {
        const song = targetSong || getCurrentPlayingSong();
        if (!song) {
            showToast('当前没有可收藏的歌曲');
            return;
        }
        STATE.pendingCollectSong = song;

        if (STATE.view !== 'app') {
            setViewMode('app');
        }
        setAppTab('collect');

        const titleEl = $('#am-collect-title');
        const body = $('#am-collect-body');
        if (titleEl) {
            titleEl.textContent = `收藏「${song.title}」至歌单`;
        }
        if (!body) return;

        syncOrderedCustomGroups();
        const localGroupsHtml = STATE.customGroups.map((gName) => {
            const count = STATE.playlist.filter((s) => (s.playlistName || '默认歌单') === gName).length;
            return `
                <div class="am-song-row am-collect-local-row" data-gname="${gName}">
                    <div class="am-song-row-info">
                        <div class="am-song-row-title">${gName}</div>
                    </div>
                    <span class="am-group-count">${count} 首 · 点击加入</span>
                </div>
            `;
        }).join('');

        body.innerHTML = `
            <div class="am-source-sec-hdr">
                <span>网易云 APP 云端歌单（与手机 APP 实时互通）</span>
            </div>
            <div id="am-collect-netease-list">
                ${
                    STATE.userCookie && STATE.userInfo?.userId
                        ? `<div style="padding:12px 4px;font-size:12px;color:var(--am-ui-muted, rgba(255,255,255,0.56));">正在读取你的网易云 APP 歌单名称...</div>`
                        : `<div style="padding:10px 4px;font-size:11.5px;color:var(--am-ui-subtle, rgba(255,255,255,0.48));">未登录网易云账号（点击底部第 4 个个人登录图标扫码后即可同步收藏进手机网易云 APP 歌单）</div>`
                }
            </div>
            <div class="am-source-sec-hdr" style="margin-top:8px;">
                <span>本地播放器歌单</span>
            </div>
            <div id="am-collect-local-list">
                ${localGroupsHtml}
            </div>
        `;

        body.querySelectorAll('.am-collect-local-row').forEach((row) => {
            row.addEventListener('click', () => {
                const gName = row.getAttribute('data-gname') || '默认歌单';
                const key = getSongKey(song);
                STATE.favorites.add(key);
                const alreadyIn = STATE.playlist.some(
                    (s) => (s.playlistName || '默认歌单') === gName && getSongKey(s) === key
                );
                if (!alreadyIn) {
                    STATE.playlist.push({
                        ...song,
                        playlistName: gName,
                        isCustom: true
                    });
                }
                saveState();
                updatePlayerUI();
                renderPlaylistGroups();
                setAppTab(STATE.prevAppTab || 'cover');
                showToast(alreadyIn ? `已在本地歌单「${gName}」中` : `已收藏至本地歌单「${gName}」`);
            });
        });

        if (STATE.userCookie && STATE.userInfo?.userId) {
            const netListEl = $('#am-collect-netease-list');
            try {
                if (!STATE.userCloudPlaylistsCache.length) {
                    const res = await neteaseApiFetch(`/user/playlist?uid=${STATE.userInfo.userId}`);
                    if (Array.isArray(res?.playlist)) {
                        STATE.userCloudPlaylistsCache = res.playlist;
                    }
                }
                const myCreatedPlaylists = STATE.userCloudPlaylistsCache.filter(
                    (p) => String(p.userId) === String(STATE.userInfo.userId) || p.specialType === 5
                );
                const displayLists = myCreatedPlaylists.length ? myCreatedPlaylists : STATE.userCloudPlaylistsCache;

                if (!displayLists.length) {
                    netListEl.innerHTML = `<div style="padding:10px 4px;font-size:11.5px;color:var(--am-ui-subtle, rgba(255,255,255,0.45));">未读取到你的网易云歌单</div>`;
                    return;
                }

                netListEl.innerHTML = displayLists.map((pl) => `
                    <div class="am-song-row am-collect-net-row" data-pid="${pl.id}" data-pname="${pl.name}" data-special="${pl.specialType || 0}">
                        <div class="am-song-row-info">
                            <div class="am-song-row-title">${pl.name}</div>
                        </div>
                        <span class="am-group-count">${pl.trackCount || 0} 首 · 点击收藏</span>
                    </div>
                `).join('');

                netListEl.querySelectorAll('.am-collect-net-row').forEach((row) => {
                    row.addEventListener('click', async () => {
                        const pid = row.getAttribute('data-pid');
                        const pname = row.getAttribute('data-pname');
                        const isLikeList = row.getAttribute('data-special') === '5';
                        await collectSongToNeteaseAppPlaylist(song, pid, pname, isLikeList);
                    });
                });
            } catch (e) {
                if (netListEl) {
                    netListEl.innerHTML = `<div style="padding:10px 4px;font-size:11.5px;color:var(--am-ui-subtle, rgba(255,255,255,0.45));">读取网易云歌单失败，请稍后重试</div>`;
                }
            }
        }
    }

    async function collectSongToNeteaseAppPlaylist(song, playlistId, playlistName, isLikeList = false) {
        if (!song || !playlistId) return;
        showToast(`正在同步收藏至网易云 APP「${playlistName}」...`);

        let neteaseId = song.origNeteaseId || ((song.source === 'netease' || !song.source) && song.id ? String(song.id) : '');

        if (!neteaseId || !/^\d+$/.test(neteaseId)) {
            try {
                const kw = `${song.title} ${song.artist || ''}`.trim();
                const sRes = await neteaseApiFetch(`/cloudsearch?keywords=${encodeURIComponent(kw)}&limit=1`, false);
                if (sRes?.result?.songs?.[0]?.id) {
                    neteaseId = String(sRes.result.songs[0].id);
                }
            } catch (e) {}
        }

        if (!neteaseId || !/^\d+$/.test(neteaseId)) {
            showToast('未能匹配到该曲目的网易云 ID，建议先收藏至下方本地歌单');
            return;
        }

        try {
            const res = await neteaseApiFetch(`/playlist/tracks?op=add&pid=${playlistId}&tracks=${neteaseId}`, true);
            const code = res?.body?.code || res?.code;
            if (isLikeList) {
                try { await neteaseApiFetch(`/like?id=${neteaseId}&like=true`, true); } catch (e) {}
            }

            if (code === 200 || res?.status === 200) {
                STATE.favorites.add(getSongKey(song));
                saveState();
                updatePlayerUI();
                const cachedPl = STATE.userCloudPlaylistsCache.find((p) => String(p.id) === String(playlistId));
                if (cachedPl) cachedPl.trackCount = (cachedPl.trackCount || 0) + 1;
                setAppTab(STATE.prevAppTab || 'cover');
                showToast(`已成功收藏至网易云 APP 歌单「${playlistName}」！`, 3000);
            } else if (code === 502) {
                setAppTab(STATE.prevAppTab || 'cover');
                showToast(`歌曲已在你的网易云歌单「${playlistName}」中`);
            } else {
                showToast(`收藏结果：${res?.body?.message || res?.message || '已发送同步请求'}`);
                setAppTab(STATE.prevAppTab || 'cover');
            }
        } catch (err) {
            showToast('同步至网易云 APP 失败，请确认账号登录状态有效');
        }
    }

    $('#am-collect-close-btn').addEventListener('click', () => setAppTab(STATE.prevAppTab || 'cover'));

    function togglePlay() {
        const song = getCurrentPlayingSong();
        if (!song && !STATE.playlist.length) {
            setViewMode('app');
            setAppTab('library');
            setLibSubTab('search');
            showToast('请先搜索或添加歌曲');
            return;
        }
        if (STATE.isResolvingTrack) {
            showToast('正在加载新歌音源，请稍候...');
            return;
        }
        if (audio.paused) {
            STATE.userPaused = false;
            STATE.bgRecoveryRetries = 0;
            if (!audio.getAttribute('src')) {
                if (STATE.isPlayingOnlineQueue && STATE.onlineQueue) {
                    loadSongObject(getCurrentPlayingSong(), true);
                } else {
                    loadTrack(STATE.currentIndex, true);
                }
            } else {
                audio.play().catch(() => loadSongObject(getCurrentPlayingSong(), true));
            }
        } else {
            STATE.userPaused = true;
            clearTimeout(STATE.bgRecoveryTimer);
            stopBgKeepAlive(0);
            audio.pause();
        }
    }

    function playNext(isAutoEnd = false) {
        if (!STATE.userPaused) startBgKeepAlive();
        if (isAutoEnd && STATE.playMode === 'one' && STATE.consecutiveFailures === 0) {
            audio.currentTime = 0;
            audio.play().catch(() => {});
            return;
        }

        if (STATE.isPlayingOnlineQueue && STATE.onlineQueue && STATE.onlineQueue.tracks.length > 0) {
            const tracks = STATE.onlineQueue.tracks;
            let nextIdx;
            if (STATE.playMode === 'shuffle' && tracks.length > 1) {
                if (STATE.prewarmedNextIndex !== null && STATE.prewarmedNextIndex >= 0 && STATE.prewarmedNextIndex < tracks.length && STATE.prewarmedNextIndex !== STATE.onlineQueue.currentIndex) {
                    nextIdx = STATE.prewarmedNextIndex;
                } else {
                    do {
                        nextIdx = Math.floor(Math.random() * tracks.length);
                    } while (nextIdx === STATE.onlineQueue.currentIndex);
                }
            } else {
                nextIdx = (STATE.onlineQueue.currentIndex + 1) % tracks.length;
            }
            STATE.prewarmedNextIndex = null;
            STATE.onlineQueue.currentIndex = nextIdx;
            loadSongObject(tracks[nextIdx], true);
            return;
        }

        if (!STATE.playlist.length) return;
        const groupQueue = getActivePlayingGroupIndices();
        if (!groupQueue.length) return;

        const posInGroup = groupQueue.indexOf(STATE.currentIndex);
        let nextGlobalIdx;

        if (STATE.playMode === 'shuffle' && groupQueue.length > 1) {
            if (STATE.prewarmedNextIndex !== null && groupQueue.includes(STATE.prewarmedNextIndex) && STATE.prewarmedNextIndex !== STATE.currentIndex) {
                nextGlobalIdx = STATE.prewarmedNextIndex;
            } else {
                let randPos;
                do {
                    randPos = Math.floor(Math.random() * groupQueue.length);
                } while (groupQueue[randPos] === STATE.currentIndex);
                nextGlobalIdx = groupQueue[randPos];
            }
        } else {
            const nextPos = posInGroup >= 0 ? (posInGroup + 1) % groupQueue.length : 0;
            nextGlobalIdx = groupQueue[nextPos];
        }
        STATE.prewarmedNextIndex = null;
        loadTrack(nextGlobalIdx, true);
    }

    function playPrev() {
        if (!STATE.isResolvingTrack && audio.currentTime > 4) {
            audio.currentTime = 0;
            return;
        }

        if (STATE.isPlayingOnlineQueue && STATE.onlineQueue && STATE.onlineQueue.tracks.length > 0) {
            const tracks = STATE.onlineQueue.tracks;
            let prevIdx;
            if (STATE.playMode === 'shuffle' && tracks.length > 1) {
                do {
                    prevIdx = Math.floor(Math.random() * tracks.length);
                } while (prevIdx === STATE.onlineQueue.currentIndex);
            } else {
                prevIdx = (STATE.onlineQueue.currentIndex - 1 + tracks.length) % tracks.length;
            }
            STATE.onlineQueue.currentIndex = prevIdx;
            loadSongObject(tracks[prevIdx], true);
            return;
        }

        if (!STATE.playlist.length) return;
        const groupQueue = getActivePlayingGroupIndices();
        if (!groupQueue.length) return;

        const posInGroup = groupQueue.indexOf(STATE.currentIndex);
        let prevGlobalIdx;

        if (STATE.playMode === 'shuffle' && groupQueue.length > 1) {
            let randPos;
            do {
                randPos = Math.floor(Math.random() * groupQueue.length);
            } while (groupQueue[randPos] === STATE.currentIndex);
            prevGlobalIdx = groupQueue[randPos];
        } else {
            const prevPos = posInGroup >= 0
                ? (posInGroup - 1 + groupQueue.length) % groupQueue.length
                : 0;
            prevGlobalIdx = groupQueue[prevPos];
        }
        loadTrack(prevGlobalIdx, true);
    }

    // Audio 事件绑定（含后台断流/意外暂停自动恢复，绝不干扰用户手动暂停）
    function scheduleBackgroundRecovery(reason) {
        if (STATE.userPaused || STATE.isResolvingTrack || audio.ended || !audio.getAttribute('src')) return;
        if (STATE.bgRecoveryRetries >= 2) return;
        clearTimeout(STATE.bgRecoveryTimer);
        STATE.bgRecoveryTimer = setTimeout(() => {
            if (STATE.userPaused || STATE.isResolvingTrack || audio.ended || !audio.paused) return;
            STATE.bgRecoveryRetries += 1;
            audio.play().catch(() => {
                // 若原链接在后台过期失效，尝试为当前曲目重新拉取音源续播
                const song = getCurrentPlayingSong();
                if (song && !STATE.userPaused && STATE.bgRecoveryRetries >= 2) {
                    const resumeAt = audio.currentTime || 0;
                    song.src = null;
                    loadSongObject(song, true).then(() => {
                        if (resumeAt > 3 && isFinite(audio.duration) && resumeAt < audio.duration - 2) {
                            try { audio.currentTime = resumeAt; } catch (e) {}
                        }
                    });
                }
            });
        }, reason === 'stalled' ? 1800 : 1200);
    }

    audio.addEventListener('play', () => {
        if (!STATE.isResolvingTrack) {
            STATE.userPaused = false;
            STATE.consecutiveFailures = 0;
            STATE.bgRecoveryRetries = 0;
            clearTimeout(STATE.bgRecoveryTimer);
            updatePlayerUI();
        }
    });
    audio.addEventListener('playing', () => {
        STATE.bgRecoveryRetries = 0;
        clearTimeout(STATE.bgRecoveryTimer);
    });
    audio.addEventListener('pause', () => {
        updatePlayerUI();
        if (!STATE.userPaused && !STATE.isResolvingTrack && !audio.ended && targetDoc.visibilityState === 'hidden') {
            scheduleBackgroundRecovery('bg-pause');
        }
    });
    audio.addEventListener('stalled', () => {
        if (!STATE.userPaused && !STATE.isResolvingTrack && !audio.ended && audio.paused) {
            scheduleBackgroundRecovery('stalled');
        }
    });
    audio.addEventListener('ended', () => {
        clearTimeout(STATE.bgRecoveryTimer);
        if (!STATE.isResolvingTrack) playNext(true);
    });
    function syncProgressUIFromAudio(force = false) {
        if (STATE.isDraggingProgress || STATE.isResolvingTrack || !audio.getAttribute('src')) return;
        const cur = audio.currentTime || 0;
        const dur = isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
        const pct = dur ? Math.min(100, (cur / dur) * 100) : 0;
        const pctStr = `${pct.toFixed(2)}%`;
        const curStr = formatTime(cur);
        const remStr = '-' + formatTime(Math.max(0, dur - cur));

        const showIsland = STATE.visible && STATE.view === 'island';
        const showAppProg = STATE.visible && STATE.view === 'app' && (STATE.appTab === 'cover' || STATE.appTab === 'lyrics');

        if (showIsland || force) {
            if (force || pctStr !== STATE.lastPctStr) elIslandFill.style.width = pctStr;
            if (force || curStr !== STATE.lastCurTimeStr) elIslandCur.textContent = curStr;
            if (force || remStr !== STATE.lastRemTimeStr) elIslandRem.textContent = remStr;
        }
        if (showAppProg || force) {
            if (force || pctStr !== STATE.lastPctStr) elAppFill.style.width = pctStr;
            if (force || curStr !== STATE.lastCurTimeStr) elAppCur.textContent = curStr;
            if (force || remStr !== STATE.lastRemTimeStr) elAppRem.textContent = remStr;
        }
        if (showIsland || showAppProg || force) {
            STATE.lastPctStr = pctStr;
            STATE.lastCurTimeStr = curStr;
            STATE.lastRemTimeStr = remStr;
        }
    }

    addGlobalListener(targetDoc, 'visibilitychange', () => {
        const isHidden = targetDoc.visibilityState === 'hidden';
        shell.classList.toggle('is-page-hidden', isHidden);
        if (!isHidden) {
            syncProgressUIFromAudio(true);
            syncLyricsByTime(audio.currentTime || 0, false);
            renderPlaylistGroups();
            refreshCloudPlayingIndicators();
            const curSongVis = getCurrentPlayingSong();
            if (curSongVis && !STATE.lyrics.length && curSongVis.source !== 'bilibili' && curSongVis.apiType !== 'bilibili') {
                fetchTrackCoverAndLyrics(curSongVis, STATE.loadToken);
            }
            if (!STATE.userPaused && !STATE.isResolvingTrack && audio.paused && !audio.ended && audio.getAttribute('src')) {
                audio.play().catch(() => {});
            }
        }
    });

    audio.addEventListener('timeupdate', () => {
        if (STATE.isDraggingProgress || STATE.isResolvingTrack || !audio.getAttribute('src')) return;
        const cur = audio.currentTime || 0;
        const dur = isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;

        // 歌曲剩余 <= 22秒时提前解析并用隐藏 audio 预缓冲下一首（顺序/随机模式均生效）
        if (dur > 25 && (dur - cur) <= 22 && STATE.playMode !== 'one' && STATE.prewarmedForToken !== STATE.loadToken) {
            STATE.prewarmedForToken = STATE.loadToken;
            prewarmNextTrackUrl();
        }
        // 歌曲剩余 <= 6秒时提前点亮静音保活流，无缝托底安卓/ColorOS 切歌瞬间，杜绝「未在播放」冻结进程
        if (dur > 10 && (dur - cur) <= 6 && !STATE.userPaused && targetDoc.visibilityState === 'hidden') {
            startBgKeepAlive();
        }

        // 页面切到后台或播放器整体隐藏时，跳过无意义的 DOM 刷新
        if (targetDoc.visibilityState === 'hidden' || !STATE.visible) return;

        syncProgressUIFromAudio(false);
        syncLyricsByTime(cur, false);
    });

    async function prewarmNextTrackUrl() {
        try {
            let nextSong = null;
            STATE.prewarmedNextIndex = null;
            if (STATE.isPlayingOnlineQueue && STATE.onlineQueue && STATE.onlineQueue.tracks.length > 1) {
                const tracks = STATE.onlineQueue.tracks;
                let nextIdx;
                if (STATE.playMode === 'shuffle') {
                    do {
                        nextIdx = Math.floor(Math.random() * tracks.length);
                    } while (nextIdx === STATE.onlineQueue.currentIndex);
                    STATE.prewarmedNextIndex = nextIdx;
                } else {
                    nextIdx = (STATE.onlineQueue.currentIndex + 1) % tracks.length;
                }
                nextSong = tracks[nextIdx];
            } else if (STATE.playlist.length > 1) {
                const groupQueue = getActivePlayingGroupIndices();
                const posInGroup = groupQueue.indexOf(STATE.currentIndex);
                if (groupQueue.length > 1 && posInGroup >= 0) {
                    if (STATE.playMode === 'shuffle') {
                        let randPos;
                        do {
                            randPos = Math.floor(Math.random() * groupQueue.length);
                        } while (groupQueue[randPos] === STATE.currentIndex);
                        STATE.prewarmedNextIndex = groupQueue[randPos];
                        nextSong = STATE.playlist[STATE.prewarmedNextIndex];
                    } else {
                        nextSong = STATE.playlist[groupQueue[(posInGroup + 1) % groupQueue.length]];
                    }
                }
            }
            if (!nextSong) return;

            const snapToken = STATE.loadToken;
            const isNextBili = (nextSong.apiType === 'bilibili' || nextSong.source === 'bilibili');
            const isNextBiliExpired = isNextBili && (!nextSong.srcFetchedAt || (Date.now() - nextSong.srcFetchedAt) > 20 * 60 * 1000);
            if (!nextSong.src || !/^https?:\/\//i.test(nextSong.src) || isNextBiliExpired) {
                if (isNextBili && (nextSong.bvid || nextSong.aid || nextSong.auSid || nextSong.vmyMsg || nextSong.id)) {
                    const biliDetail = await fetchBilibiliAudioDetail(nextSong);
                    if (biliDetail && biliDetail.src) {
                        nextSong.src = biliDetail.src;
                        nextSong.srcFetchedAt = Date.now();
                        if (biliDetail.bvid) nextSong.bvid = biliDetail.bvid;
                        if (biliDetail.cid) nextSong.cid = biliDetail.cid;
                        if (biliDetail.sources?.length) nextSong.backupUrls = biliDetail.sources;
                    }
                } else if ((nextSong.apiType === 'qq_open' || nextSong.source === 'qq_open') && (nextSong.qqMid || nextSong.id)) {
                    const qqDetail = await fetchQQTrackOpenApiDetail(nextSong);
                    if (qqDetail && qqDetail.src) {
                        nextSong.src = qqDetail.src;
                        if (qqDetail.sources?.length) nextSong.backupUrls = qqDetail.sources;
                    }
                } else if (nextSong.id && (nextSong.source === 'netease' || !nextSong.source)) {
                    const url = await tryResolveFromNeteaseWithTimeout(nextSong, snapToken, 4500, false);
                    if (url) nextSong.src = url;
                }
            }

            if (snapToken === STATE.loadToken && nextSong.src && /^https?:\/\//i.test(nextSong.src) && prewarmAudio) {
                if (prewarmAudio.getAttribute('src') !== nextSong.src) {
                    prewarmAudio.src = nextSong.src;
                    prewarmAudio.load();
                }
            }
        } catch (e) {}
    }

    // 进度条拖拽绑定
    function bindProgressSeek(trackWrap, fillEl) {
        const calcRatio = (clientX) => {
            const rect = trackWrap.getBoundingClientRect();
            if (!rect.width) return 0;
            return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        };
        trackWrap.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            if (STATE.isResolvingTrack || !audio.getAttribute('src')) return;
            STATE.isDraggingProgress = true;
            trackWrap.setPointerCapture(e.pointerId);
            const r = calcRatio(e.clientX);
            fillEl.style.width = `${(r * 100).toFixed(2)}%`;
        });
        trackWrap.addEventListener('pointermove', (e) => {
            if (!STATE.isDraggingProgress) return;
            const r = calcRatio(e.clientX);
            elIslandFill.style.width = `${(r * 100).toFixed(2)}%`;
            elAppFill.style.width = `${(r * 100).toFixed(2)}%`;
            if (isFinite(audio.duration)) {
                const previewT = r * audio.duration;
                elIslandCur.textContent = formatTime(previewT);
                elAppCur.textContent = formatTime(previewT);
            }
        });
        const finishSeek = (e) => {
            if (!STATE.isDraggingProgress) return;
            STATE.isDraggingProgress = false;
            const r = calcRatio(e.clientX);
            if (!STATE.isResolvingTrack && isFinite(audio.duration) && audio.duration > 0) {
                audio.currentTime = r * audio.duration;
                syncLyricsByTime(audio.currentTime, true);
            }
        };
        trackWrap.addEventListener('pointerup', finishSeek);
        trackWrap.addEventListener('pointercancel', () => {
            STATE.isDraggingProgress = false;
        });
    }
    bindProgressSeek(elIslandProg, elIslandFill);
    bindProgressSeek(elAppProg, elAppFill);

    // 16. 灵动岛三态（迷你胶囊 / 展开卡片 / 完整APP）上下左右自由拖拽 & 屏幕边界约束（回到迷你态自动居中）
    let dragStartX = 0;
    let dragStartY = 0;
    let initialLeft = 0;
    let initialTop = 58;
    let isDraggingShell = false;
    let hasMovedShell = false;
    let resetMovedTimer = null;

    function canStartShellDrag(target) {
        if (!target || typeof target.closest !== 'function') return false;
        if (target.closest('button, input, textarea, select, option, a, label, .am-prog-track-wrap, .am-custom-select-wrap, .am-color-modal, .am-artist-link')) {
            return false;
        }
        if (STATE.view === 'mini' || STATE.view === 'island') {
            return true;
        }
        if (target.closest('#am-lyrics-scroll, .am-lib-body, .am-lib-nav')) {
            return false;
        }
        return true;
    }

    shell.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        if (!canStartShellDrag(e.target)) return;
        clearTimeout(resetMovedTimer);
        isDraggingShell = true;
        hasMovedShell = false;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        const rect = shell.getBoundingClientRect();
        initialLeft = rect.left;
        initialTop = rect.top;
        shell.classList.add('is-dragging');
    });

    addGlobalListener(targetWin, 'pointermove', (e) => {
        if (!isDraggingShell) return;
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        if (!hasMovedShell && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) {
            hasMovedShell = true;
        }
        if (hasMovedShell) {
            const vw = targetWin.innerWidth || targetDoc.documentElement.clientWidth || 360;
            const vh = targetWin.innerHeight || targetDoc.documentElement.clientHeight || 640;
            const rect = shell.getBoundingClientRect();
            const maxTop = Math.max(6, vh - rect.height - 6);
            const nextTop = Math.max(6, Math.min(maxTop, initialTop + dy));
            shell.style.top = `${Math.round(nextTop)}px`;

            const maxLeft = Math.max(8, vw - rect.width - 8);
            if (maxLeft > 12 && (Math.abs(dx) > 8 || Boolean(shell.style.left))) {
                const nextLeft = Math.max(8, Math.min(maxLeft, initialLeft + dx));
                shell.style.left = `${Math.round(nextLeft)}px`;
                shell.style.right = 'auto';
                shell.style.marginLeft = '0';
                shell.style.marginRight = '0';
            }
        }
    });

    function finishShellDrag() {
        if (!isDraggingShell) return;
        isDraggingShell = false;
        shell.classList.remove('is-dragging');
        if (hasMovedShell) {
            try {
                targetWin.localStorage.setItem(
                    CONFIG.STORAGE_KEYS.POS,
                    JSON.stringify({ top: Math.round(shell.getBoundingClientRect().top) })
                );
            } catch (e) {}
            resetMovedTimer = setTimeout(() => {
                hasMovedShell = false;
            }, 80);
        }
    }

    addGlobalListener(targetWin, 'pointerup', finishShellDrag);
    addGlobalListener(targetWin, 'pointercancel', finishShellDrag);

    // 悬浮歌词条自由上下拖动 & 单击展开播放器
    let flDragStartY = 0;
    let flInitialTop = 62;
    let isDraggingFloat = false;
    let hasMovedFloat = false;

    floatLyricsEl.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button') || e.target.closest('.am-color-dot')) return;
        isDraggingFloat = true;
        hasMovedFloat = false;
        flDragStartY = e.clientY;
        flInitialTop = floatLyricsEl.getBoundingClientRect().top;
        floatLyricsEl.classList.add('is-dragging');
    });

    addGlobalListener(targetWin, 'pointermove', (e) => {
        if (!isDraggingFloat) return;
        const dy = e.clientY - flDragStartY;
        if (Math.abs(dy) > 5) {
            hasMovedFloat = true;
            const nextTop = Math.max(12, Math.min(targetWin.innerHeight - 64, flInitialTop + dy));
            floatLyricsEl.style.top = nextTop + 'px';
        }
    });

    addGlobalListener(targetWin, 'pointerup', () => {
        if (!isDraggingFloat) return;
        isDraggingFloat = false;
        floatLyricsEl.classList.remove('is-dragging');
        if (hasMovedFloat) {
            try {
                targetWin.localStorage.setItem(
                    CONFIG.STORAGE_KEYS.FLOAT_LRC_POS,
                    JSON.stringify({ top: floatLyricsEl.getBoundingClientRect().top })
                );
            } catch (e) {}
        }
    });

    // 单击纯净悬浮歌词文字，展开/收起毛玻璃控制栏
    $('#am-float-lrc-wrap').addEventListener('click', (e) => {
        e.stopPropagation();
        if (hasMovedFloat) {
            hasMovedFloat = false;
            return;
        }
        floatLyricsEl.classList.toggle('is-panel-open');
    });

    // 点击控制栏外部任意区域时，自动收起控制栏，恢复无背景纯净悬浮歌词
    addGlobalListener(targetDoc, 'pointerdown', (e) => {
        if (!floatLyricsEl.classList.contains('is-panel-open')) return;
        if (cpModal && cpModal.classList.contains('is-open')) return;
        const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
        if (path.includes(floatLyricsEl) || path.includes(colorModalWrap)) return;
        floatLyricsEl.classList.remove('is-panel-open');
    });

    // 悬浮歌词控制栏内部按钮
    $('#am-fl-open-app').addEventListener('click', (e) => {
        e.stopPropagation();
        floatLyricsEl.classList.remove('is-panel-open');
        setViewMode('app');
    });
    $('#am-fl-close-float').addEventListener('click', (e) => {
        e.stopPropagation();
        floatLyricsEl.classList.remove('is-panel-open');
        STATE.theme.floatingLyrics = false;
        saveThemeConfig();
        applyThemeAppearance();
        syncThemeControlsUI();
        showToast('已关闭悬浮歌词，恢复灵动岛显示');
    });
    $('#am-fl-prev').addEventListener('click', (e) => { e.stopPropagation(); playPrev(); });
    $('#am-fl-play').addEventListener('click', (e) => { e.stopPropagation(); togglePlay(); });
    $('#am-fl-next').addEventListener('click', (e) => { e.stopPropagation(); playNext(false); });

    $('#am-fl-size-dec').addEventListener('click', (e) => {
        e.stopPropagation();
        const nextSz = Math.max(12, Math.round(((Number(STATE.theme.floatLyricSize) || 16) - 1.5) * 10) / 10);
        STATE.theme.floatLyricSize = nextSz;
        saveThemeConfig();
        applyThemeAppearance();
    });
    $('#am-fl-size-inc').addEventListener('click', (e) => {
        e.stopPropagation();
        const nextSz = Math.min(26, Math.round(((Number(STATE.theme.floatLyricSize) || 16) + 1.5) * 10) / 10);
        STATE.theme.floatLyricSize = nextSz;
        saveThemeConfig();
        applyThemeAppearance();
    });

    floatLyricsEl.querySelectorAll('#am-fl-color-dots .am-color-dot').forEach((dot) => {
        dot.addEventListener('click', (e) => {
            e.stopPropagation();
            STATE.theme.floatLyricColor = dot.getAttribute('data-flcolor') || '#F7F7F9';
            saveThemeConfig();
            applyThemeAppearance();
        });
    });
    $('#am-fl-palette-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        const curCol = STATE.theme.floatLyricColor || STATE.theme.lyricColor || '#F7F7F9';
        openCustomColorModal('悬浮歌词颜色与阴影', curCol, (hex, finalSave) => {
            if (cpFloatTarget === 'shadow') {
                STATE.theme.floatLyricShadowColor = hex;
                if ((STATE.theme.floatLyricShadowOpacity ?? 0) === 0) {
                    STATE.theme.floatLyricShadowOpacity = 25;
                    if (cpShadowOpSl) cpShadowOpSl.value = '25';
                    if (cpShadowOpVal) cpShadowOpVal.textContent = '25%';
                }
            } else {
                STATE.theme.floatLyricColor = hex;
            }
            if (finalSave) saveThemeConfig();
            applyThemeAppearance();
        }, { floatLyricShadowMode: true });
    });

    $('#am-view-mini').addEventListener('click', (e) => {
        if (hasMovedShell) {
            hasMovedShell = false;
            return;
        }
        if (e.target.closest('#am-mini-play')) return;
        setViewMode('island');
    });

    btnMiniPlay.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePlay();
    });

    // 展开灵动岛内部按钮事件
    btnIslandPlay.addEventListener('click', (e) => { e.stopPropagation(); togglePlay(); });
    btnIslandPrev.addEventListener('click', (e) => { e.stopPropagation(); playPrev(); });
    btnIslandNext.addEventListener('click', (e) => { e.stopPropagation(); playNext(false); });
    btnIslandFav.addEventListener('click', (e) => { e.stopPropagation(); openCollectSongPicker(getCurrentPlayingSong()); });
    btnIslandCollapse.addEventListener('click', (e) => { e.stopPropagation(); setViewMode('mini'); });
    btnIslandExpand.addEventListener('click', (e) => {
        e.stopPropagation();
        setViewMode('app');
    });
    elIslandCover.addEventListener('click', () => {
        if (hasMovedShell) return;
        setViewMode('app');
        setAppTab('cover');
    });
    $('#am-island-meta').addEventListener('click', () => {
        if (hasMovedShell) return;
        setViewMode('app');
        setAppTab('cover');
    });

    // 放大版 Apple Music APP 内部按钮事件（顶部居中横条把手收起）
    $('#am-app-topbar-close').addEventListener('click', () => {
        if (hasMovedShell) return;
        setViewMode('island');
    });

    elAppMiniCover.addEventListener('click', () => {
        if (hasMovedShell) return;
        setAppTab('cover');
    });
    $('#am-app-mini-info').addEventListener('click', (e) => {
        if (hasMovedShell) return;
        if (e.target.closest('#am-app-mini-artist')) return;
        setAppTab('cover');
    });
    elAppMiniArtist.addEventListener('click', (e) => {
        e.stopPropagation();
        const song = getCurrentPlayingSong();
        if (song) openArtistPageForSong(song);
    });
    elAppArtist.addEventListener('click', (e) => {
        e.stopPropagation();
        const song = getCurrentPlayingSong();
        if (song) openArtistPageForSong(song);
    });

    btnAppPlay.addEventListener('click', togglePlay);
    btnAppPrev.addEventListener('click', playPrev);
    btnAppNext.addEventListener('click', () => playNext(false));
    btnAppFav.addEventListener('click', () => openCollectSongPicker(getCurrentPlayingSong()));
    btnAppMiniFav.addEventListener('click', () => openCollectSongPicker(getCurrentPlayingSong()));
    btnAppMore.addEventListener('click', () => setAppTab('library'));

    // 歌词页右上角 3 点按钮 (`#am-app-mini-more`) 双向切换：在歌词页点击进歌单功能页，再次点击直接切回歌词页面
    btnAppMiniMore.addEventListener('click', () => {
        if (STATE.appTab === 'lyrics') {
            setAppTab('library');
        } else {
            setAppTab('lyrics');
        }
    });

    // 最左侧三合一播放方式切换按钮
    btnAppMode.addEventListener('click', () => {
        const order = ['all', 'shuffle', 'one'];
        const curIdx = order.indexOf(STATE.playMode);
        STATE.playMode = order[(curIdx + 1) % order.length];
        saveState();
        updatePlayerUI();
        const curQueueName = STATE.isPlayingOnlineQueue && STATE.onlineQueue ? STATE.onlineQueue.name : STATE.playingGroup;
        if (STATE.playMode === 'shuffle') {
            showToast(`已切换为：随机播放（${curQueueName}）`);
        } else if (STATE.playMode === 'one') {
            showToast('已切换为：单曲循环（重复播放当前歌曲）');
        } else {
            showToast(`已切换为：按顺序播放（${curQueueName}）`);
        }
    });

    // 最右侧：打开/关闭当前歌曲的多渠道音源切换页
    btnAppSource.addEventListener('click', () => {
        if (STATE.appTab === 'sources') {
            setAppTab(STATE.prevAppTab || 'cover');
        } else {
            setAppTab('sources');
        }
    });

    // 底部 4 个切换按钮一排：1. 大封面主页 | 2. 歌词页 | 3. 歌单曲库页 | 4. 独立个人登录页
    btnTabCover.addEventListener('click', () => setAppTab('cover'));
    btnTabLyrics.addEventListener('click', () => setAppTab('lyrics'));
    btnTabQueue.addEventListener('click', () => setAppTab('library'));
    btnTabProfile.addEventListener('click', () => setAppTab('account'));

    backdrop.addEventListener('click', () => {
        if (STATE.view === 'app') {
            setViewMode('island');
        } else if (STATE.view === 'island') {
            setViewMode('mini');
        }
    });

    // 17. 本地歌单与歌曲自由调序、歌单名称旁极简纯图标定位当前播放歌曲
    function syncOrderedCustomGroups() {
        const seen = new Set();
        const ordered = [];
        STATE.customGroups.forEach((g) => {
            if (g && !seen.has(g)) {
                seen.add(g);
                ordered.push(g);
            }
        });
        STATE.playlist.forEach((s) => {
            const g = s.playlistName || '默认歌单';
            if (!seen.has(g)) {
                seen.add(g);
                ordered.push(g);
            }
        });
        if (!ordered.length) ordered.push('默认歌单');
        STATE.customGroups = ordered;
    }

    function updateTargetGroupSelect() {
        if (!elGroupSelectMenu || !elGroupSelectLabel) return;
        syncOrderedCustomGroups();
        const groups = STATE.customGroups;
        if (!groups.includes(STATE.activeTargetGroup)) {
            STATE.activeTargetGroup = groups[0] || '默认歌单';
        }
        elGroupSelectLabel.textContent = STATE.activeTargetGroup;
        elGroupSelectMenu.innerHTML = groups.map((g) => `
            <div class="am-custom-select-opt ${g === STATE.activeTargetGroup ? 'is-selected' : ''}" data-gname="${g}">
                <span>${g}</span>
                ${g === STATE.activeTargetGroup ? ICONS.check : ''}
            </div>
        `).join('');

        elGroupSelectMenu.querySelectorAll('.am-custom-select-opt').forEach((opt) => {
            opt.addEventListener('click', (e) => {
                e.stopPropagation();
                STATE.activeTargetGroup = opt.getAttribute('data-gname') || '默认歌单';
                STATE.groupSelectOpen = false;
                elGroupSelectWrap.classList.remove('is-open');
                updateTargetGroupSelect();
            });
        });
    }

    elGroupSelectTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        STATE.groupSelectOpen = !STATE.groupSelectOpen;
        elGroupSelectWrap.classList.toggle('is-open', STATE.groupSelectOpen);
    });

    shell.addEventListener('click', (e) => {
        if (STATE.groupSelectOpen && !e.target.closest('#am-group-select-wrap')) {
            STATE.groupSelectOpen = false;
            elGroupSelectWrap.classList.remove('is-open');
        }
    });

    function movePlaylistGroupOrder(gName, direction) {
        syncOrderedCustomGroups();
        const idx = STATE.customGroups.indexOf(gName);
        if (idx < 0) return;
        const targetIdx = idx + direction;
        if (targetIdx < 0 || targetIdx >= STATE.customGroups.length) return;
        const temp = STATE.customGroups[idx];
        STATE.customGroups[idx] = STATE.customGroups[targetIdx];
        STATE.customGroups[targetIdx] = temp;
        saveState();
        renderPlaylistGroups();
    }

    function moveSongInGroupOrder(globalIdx, direction) {
        const song = STATE.playlist[globalIdx];
        if (!song) return;
        const gName = song.playlistName || '默认歌单';
        const groupGlobalIndices = [];
        STATE.playlist.forEach((s, i) => {
            if ((s.playlistName || '默认歌单') === gName) {
                groupGlobalIndices.push(i);
            }
        });
        const posInGroup = groupGlobalIndices.indexOf(globalIdx);
        if (posInGroup < 0) return;
        const targetPosInGroup = posInGroup + direction;
        if (targetPosInGroup < 0 || targetPosInGroup >= groupGlobalIndices.length) return;

        const swapGlobalIdx = groupGlobalIndices[targetPosInGroup];
        const currentPlayingSongRef = STATE.playlist[STATE.currentIndex];

        const temp = STATE.playlist[globalIdx];
        STATE.playlist[globalIdx] = STATE.playlist[swapGlobalIdx];
        STATE.playlist[swapGlobalIdx] = temp;

        if (currentPlayingSongRef) {
            const newCurIdx = STATE.playlist.indexOf(currentPlayingSongRef);
            if (newCurIdx >= 0) STATE.currentIndex = newCurIdx;
        }
        saveState();
        renderPlaylistGroups();
    }

    // 快速定位并滚动高亮当前正在播放的歌曲（若歌单处于折叠状态则自动展开并定位）
    function scrollAndFlashActiveSongRow(scopeContainer) {
        const root = scopeContainer || elLibBody;
        if (!root || !elLibBody) return false;
        const curRow = root.querySelector('.am-song-row.is-current');
        if (!curRow) return false;
        const bodyRect = elLibBody.getBoundingClientRect();
        const rowRect = curRow.getBoundingClientRect();
        const targetTop = elLibBody.scrollTop + (rowRect.top - bodyRect.top) - (elLibBody.clientHeight / 2) + (rowRect.height / 2);
        elLibBody.scrollTo({
            top: Math.max(0, targetTop),
            behavior: 'smooth'
        });
        resetContainerScroll();
        curRow.classList.remove('is-locate-flash');
        void curRow.offsetWidth;
        curRow.classList.add('is-locate-flash');
        return true;
    }

    function locateCurrentSongInLocalGroup(gName) {
        if (STATE.collapsedGroups.has(gName)) {
            STATE.collapsedGroups.delete(gName);
            renderPlaylistGroups();
        }
        setTimeout(() => {
            const ok = scrollAndFlashActiveSongRow($('#am-sub-playlists'));
            if (!ok) {
                showToast('当前歌单中未找到正在播放的歌曲');
            }
        }, 60);
    }

    async function locateCurrentSongInOnlineGroup(qId, rawId, plName) {
        if (!STATE.expandedOnlinePlaylists.has(qId)) {
            STATE.expandedOnlinePlaylists.add(qId);
            const listBox = $('#am-cloud-list');
            const wrap = listBox?.querySelector(`#am-online-wrap-${qId}`);
            const arrow = listBox?.querySelector(`.am-online-pl-hdr[data-qid="${qId}"] .am-online-arrow`);
            if (wrap) wrap.classList.remove('is-collapsed');
            if (arrow) arrow.textContent = '▾';
            await populateOnlinePlaylistTracksDOM(qId, rawId, plName);
        }
        setTimeout(() => {
            const ok = scrollAndFlashActiveSongRow($('#am-sub-cloud'));
            if (!ok) {
                showToast('当前歌单中未找到正在播放的歌曲');
            }
        }, 60);
    }

    function renderPlaylistGroups() {
        updateTargetGroupSelect();
        const container = $('#am-playlist-groups');
        if (!container) return;

        const groupsMap = {};
        STATE.customGroups.forEach((g) => { groupsMap[g] = []; });
        STATE.playlist.forEach((song, idx) => {
            const gName = song.playlistName || '默认歌单';
            if (!groupsMap[gName]) groupsMap[gName] = [];
            groupsMap[gName].push({ song, idx });
        });

        const groupNames = STATE.customGroups.filter((g) => g in groupsMap);
        if (!groupNames.length) {
            container.innerHTML = `<div style="text-align:center;padding:24px;color:var(--am-ui-subtle, rgba(255,255,255,0.45));font-size:12px;">暂无歌单，请在上方新建</div>`;
            return;
        }

        const activePlayingSong = getCurrentPlayingSong();

        // 同一首歌存在于多个歌单时，仅高亮唯一一个歌单（优先当前正在播放的本地歌单；若为在线播放或跨歌单匹配，默认取排在最上面的那个歌单）
        let primaryActiveLocalGroup = null;
        if (!STATE.isPlayingOnlineQueue && STATE.playingGroup && groupNames.includes(STATE.playingGroup)) {
            const curItems = groupsMap[STATE.playingGroup] || [];
            if (curItems.some(({ idx }) => idx === STATE.currentIndex)) {
                primaryActiveLocalGroup = STATE.playingGroup;
            }
        }
        if (!primaryActiveLocalGroup && activePlayingSong) {
            for (const gName of groupNames) {
                const gItems = groupsMap[gName] || [];
                if (gItems.some(({ song, idx }) => (!STATE.isPlayingOnlineQueue && idx === STATE.currentIndex) || isSameSong(song, activePlayingSong))) {
                    primaryActiveLocalGroup = gName;
                    break;
                }
            }
        }

        container.innerHTML = groupNames.map((gName, gOrderIdx) => {
            const items = groupsMap[gName] || [];
            const isCollapsed = STATE.collapsedGroups.has(gName);
            const isPlayingThisGroup = primaryActiveLocalGroup === gName;

            let markedSongInGroup = false;
            const songsHtml = items.length
                ? items.map(({ song, idx }, orderIdx) => {
                    let isThisPlaying = false;
                    if (isPlayingThisGroup && !markedSongInGroup) {
                        if (!STATE.isPlayingOnlineQueue && idx === STATE.currentIndex) {
                            isThisPlaying = true;
                            markedSongInGroup = true;
                        } else if ((STATE.isPlayingOnlineQueue || primaryActiveLocalGroup !== STATE.playingGroup) && activePlayingSong && isSameSong(song, activePlayingSong)) {
                            isThisPlaying = true;
                            markedSongInGroup = true;
                        }
                    }
                    return `
                        <div class="am-song-row ${isThisPlaying ? 'is-current' : ''}" data-idx="${idx}">
                            <div class="am-song-row-info">
                                <div class="am-song-row-title">
                                    ${isThisPlaying ? PLAYING_EQ_HTML : ''}
                                    <span>${String(orderIdx + 1).padStart(2, '0')}. ${song.title}</span>
                                </div>
                                <div class="am-song-row-sub"><span class="am-artist-link am-local-artist-jump" data-idx="${idx}" title="点击查看歌手全部歌曲">${song.artist || '未知歌手'}</span></div>
                            </div>
                            <div class="am-row-actions">
                                <button class="am-icon-mini-btn am-collect-single" data-idx="${idx}" title="收藏至网易云APP歌单">${ICONS.starOutline}</button>
                                <button class="am-icon-mini-btn am-move-song-up" data-idx="${idx}" title="上移歌曲" ${orderIdx === 0 ? 'style="opacity:0.15;pointer-events:none;"' : ''}>${ICONS.arrowUp}</button>
                                <button class="am-icon-mini-btn am-move-song-down" data-idx="${idx}" title="下移歌曲" ${orderIdx === items.length - 1 ? 'style="opacity:0.15;pointer-events:none;"' : ''}>${ICONS.arrowDown}</button>
                                <button class="am-icon-mini-btn am-del-song" data-idx="${idx}" title="移除歌曲">${ICONS.trash}</button>
                            </div>
                        </div>
                    `;
                }).join('')
                : `<div style="padding:8px 4px;font-size:11.5px;color:var(--am-ui-subtle, rgba(255,255,255,0.4));">空歌单 · 可在「全网搜歌」中选择此歌单添加曲目</div>`;

            return `
                <div class="am-group-section">
                    <div class="am-group-hdr" data-group="${gName}">
                        <div class="am-group-title">
                            <span style="font-size:11px;opacity:0.65;">${isCollapsed ? '▸' : '▾'}</span>
                            ${isPlayingThisGroup ? PLAYING_EQ_HTML : ''}
                            <span>${gName}</span>
                            <span class="am-group-count">(${items.length})</span>
                            ${isPlayingThisGroup ? `<button type="button" class="am-locate-icon-btn am-locate-local-btn" data-group="${gName}" title="定位当前播放歌曲">${ICONS.locate}</button>` : ''}
                        </div>
                        <div class="am-row-actions">
                            <button class="am-icon-mini-btn am-move-group-up" data-group="${gName}" title="上移歌单" ${gOrderIdx === 0 ? 'style="opacity:0.15;pointer-events:none;"' : ''}>${ICONS.arrowUp}</button>
                            <button class="am-icon-mini-btn am-move-group-down" data-group="${gName}" title="下移歌单" ${gOrderIdx === groupNames.length - 1 ? 'style="opacity:0.15;pointer-events:none;"' : ''}>${ICONS.arrowDown}</button>
                            <button class="am-icon-mini-btn am-del-group" data-group="${gName}" title="删除此歌单">${ICONS.trash}</button>
                        </div>
                    </div>
                    <div class="am-group-songs-wrapper ${isCollapsed ? 'is-collapsed' : ''}">
                        <div class="am-group-songs">
                            ${songsHtml}
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        // 绑定歌单名称旁边的纯图标定位按钮
        container.querySelectorAll('.am-locate-local-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                locateCurrentSongInLocalGroup(btn.getAttribute('data-group'));
            });
        });

        container.querySelectorAll('.am-group-hdr').forEach((hdr) => {
            hdr.addEventListener('click', (e) => {
                if (e.target.closest('.am-row-actions') || e.target.closest('.am-locate-icon-btn')) return;
                const gName = hdr.getAttribute('data-group');
                if (STATE.collapsedGroups.has(gName)) STATE.collapsedGroups.delete(gName);
                else STATE.collapsedGroups.add(gName);
                renderPlaylistGroups();
            });
        });

        container.querySelectorAll('.am-move-group-up').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                movePlaylistGroupOrder(btn.getAttribute('data-group'), -1);
            });
        });
        container.querySelectorAll('.am-move-group-down').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                movePlaylistGroupOrder(btn.getAttribute('data-group'), 1);
            });
        });

        container.querySelectorAll('.am-del-group').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const gName = btn.getAttribute('data-group');
                const wasPlayingThisDeletedGroup = (!STATE.isPlayingOnlineQueue && STATE.playingGroup === gName);
                const currentPlayingSongRef = STATE.playlist[STATE.currentIndex];
                const oldGroupPos = STATE.customGroups.indexOf(gName);

                STATE.playlist = STATE.playlist.filter((s) => (s.playlistName || '默认歌单') !== gName);
                STATE.customGroups = STATE.customGroups.filter((g) => g !== gName);
                STATE.collapsedGroups.delete(gName);

                if (!wasPlayingThisDeletedGroup) {
                    if (currentPlayingSongRef) {
                        const preservedIdx = STATE.playlist.indexOf(currentPlayingSongRef);
                        if (preservedIdx >= 0) {
                            STATE.currentIndex = preservedIdx;
                        }
                    }
                    saveState();
                    renderPlaylistGroups();
                    updatePlayerUI();
                    showToast(`已删除歌单「${gName}」`);
                } else {
                    syncOrderedCustomGroups();
                    let nextGroupWithSongs = null;
                    for (let offset = 0; offset < STATE.customGroups.length; offset++) {
                        const candIdx = (Math.max(0, oldGroupPos) + offset) % STATE.customGroups.length;
                        const candGroup = STATE.customGroups[candIdx];
                        if (STATE.playlist.some((s) => (s.playlistName || '默认歌单') === candGroup)) {
                            nextGroupWithSongs = candGroup;
                            break;
                        }
                    }

                    if (nextGroupWithSongs) {
                        STATE.playingGroup = nextGroupWithSongs;
                        const firstSongIdx = STATE.playlist.findIndex(
                            (s) => (s.playlistName || '默认歌单') === nextGroupWithSongs
                        );
                        STATE.currentIndex = Math.max(0, firstSongIdx);
                        saveState();
                        renderPlaylistGroups();
                        loadTrack(STATE.currentIndex, !audio.paused);
                        showToast(`已删除「${gName}」，切换至「${nextGroupWithSongs}」首曲`);
                    } else {
                        STATE.currentIndex = 0;
                        STATE.playingGroup = STATE.customGroups[0] || '默认歌单';
                        try {
                            audio.pause();
                            audio.removeAttribute('src');
                            audio.src = '';
                        } catch (err) {}
                        resetProgressUI();
                        saveState();
                        renderPlaylistGroups();
                        updatePlayerUI();
                        showToast(`已清空歌单「${gName}」`);
                    }
                }
            });
        });

        container.querySelectorAll('.am-collect-single').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.getAttribute('data-idx'), 10);
                if (STATE.playlist[idx]) openCollectSongPicker(STATE.playlist[idx]);
            });
        });

        container.querySelectorAll('.am-move-song-up').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                moveSongInGroupOrder(parseInt(btn.getAttribute('data-idx'), 10), -1);
            });
        });
        container.querySelectorAll('.am-move-song-down').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                moveSongInGroupOrder(parseInt(btn.getAttribute('data-idx'), 10), 1);
            });
        });

        container.querySelectorAll('.am-local-artist-jump').forEach((el) => {
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(el.getAttribute('data-idx'), 10);
                if (STATE.playlist[idx]) openArtistPageForSong(STATE.playlist[idx]);
            });
        });

        container.querySelectorAll('.am-song-row').forEach((row) => {
            row.addEventListener('click', (e) => {
                if (e.target.closest('.am-row-actions') || e.target.closest('.am-artist-link')) return;
                const idx = parseInt(row.getAttribute('data-idx'), 10);
                const clickedSong = STATE.playlist[idx];
                if (clickedSong) {
                    STATE.playingGroup = clickedSong.playlistName || '默认歌单';
                }
                STATE.consecutiveFailures = 0;
                loadTrack(idx, true);
            });
        });

        container.querySelectorAll('.am-del-song').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.getAttribute('data-idx'), 10);
                const isDeletingCurrent = (!STATE.isPlayingOnlineQueue && idx === STATE.currentIndex);
                const currentPlayingSongRef = STATE.playlist[STATE.currentIndex];
                const wasPlaying = !audio.paused;

                STATE.playlist.splice(idx, 1);

                if (!isDeletingCurrent) {
                    if (currentPlayingSongRef) {
                        const newIdx = STATE.playlist.indexOf(currentPlayingSongRef);
                        if (newIdx >= 0) STATE.currentIndex = newIdx;
                    }
                    saveState();
                    renderPlaylistGroups();
                    updatePlayerUI();
                    showToast('已移除歌曲');
                } else {
                    const groupQueue = getActivePlayingGroupIndices();
                    if (groupQueue.length > 0) {
                        STATE.currentIndex = groupQueue[0];
                        saveState();
                        renderPlaylistGroups();
                        loadTrack(STATE.currentIndex, wasPlaying);
                    } else if (STATE.playlist.length > 0) {
                        STATE.currentIndex = 0;
                        STATE.playingGroup = STATE.playlist[0].playlistName || '默认歌单';
                        saveState();
                        renderPlaylistGroups();
                        loadTrack(0, wasPlaying);
                    } else {
                        STATE.currentIndex = 0;
                        try { audio.pause(); audio.removeAttribute('src'); audio.src = ''; } catch (err) {}
                        resetProgressUI();
                        saveState();
                        renderPlaylistGroups();
                        updatePlayerUI();
                    }
                    showToast('已移除当前歌曲');
                }
            });
        });
    }

    $('#am-new-pl-btn').addEventListener('click', () => {
        const input = $('#am-new-pl-input');
        const name = input.value.trim();
        if (!name) {
            showToast('请输入新歌单名称');
            return;
        }
        if (!STATE.customGroups.includes(name)) {
            STATE.customGroups.push(name);
            STATE.collapsedGroups.add(name);
        }
        STATE.activeTargetGroup = name;
        input.value = '';
        shell.classList.remove('is-input-focused');
        saveState();
        renderPlaylistGroups();
        showToast(`已创建歌单「${name}」`);
    });

    $('#am-direct-url-btn').addEventListener('click', async () => {
        const input = $('#am-direct-url-input');
        const raw = input.value.trim();
        if (!raw) return;
        input.value = '';
        shell.classList.remove('is-input-focused');

        const targetGroup = STATE.activeTargetGroup || '默认歌单';
        const bvMatch = raw.match(/BV[0-9A-Za-z]{10}/i);
        const avMatch = !bvMatch && raw.match(/(?:^|\/|\b)av(\d{4,})/i);
        const idMatch = !bvMatch && !avMatch && (raw.match(/^\d{5,}$/) || raw.match(/id=(\d+)/));
        if (bvMatch || avMatch) {
            const qParam = bvMatch ? `bvid=${encodeURIComponent(bvMatch[0])}` : `aid=${encodeURIComponent(avMatch[1])}`;
            let bvid = bvMatch ? bvMatch[0] : '';
            let aid = avMatch ? avMatch[1] : '';
            const pMatch = raw.match(/[?&]p=(\d+)/i);
            const pageNum = pMatch ? Math.max(1, parseInt(pMatch[1], 10) || 1) : 1;
            showToast(`正在解析 B站 ${bvid || ('av' + aid)} 音频...`);
            let title = `B站音频 ${bvid || ('av' + aid)}`;
            let artist = 'B站UP主';
            let cover = '';
            let cid = '';
            try {
                const viewRes = await bilibiliApiFetch(`${CONFIG.BILI_VIEW_API}?${qParam}`, 6000);
                const vd = viewRes?.data;
                if (vd) {
                    if (vd.bvid) bvid = vd.bvid;
                    if (vd.aid) aid = String(vd.aid);
                    const rootTitle = stripHtmlTags(vd.title || title);
                    const pages = Array.isArray(vd.pages) ? vd.pages : [];
                    const chosenPage = pages[pageNum - 1] || pages[0];
                    cid = String(chosenPage?.cid || vd.cid || '');
                    const partTitle = stripHtmlTags(chosenPage?.part || '');
                    title = pages.length > 1 && partTitle && partTitle !== rootTitle ? `${rootTitle} - ${partTitle}` : rootTitle;
                    artist = stripHtmlTags(vd.owner?.name || artist);
                    cover = normalizeMediaUrl(vd.pic || '');
                }
            } catch (e) {}
            STATE.playlist.push({
                title,
                artist,
                id: cid ? `${bvid || ('av' + aid)}_${cid}` : (bvid || `av${aid}`),
                bvid,
                aid,
                cid,
                biliPage: pageNum,
                source: 'bilibili',
                apiType: 'bilibili',
                cover,
                src: null,
                srcFetchedAt: 0,
                playlistName: targetGroup,
                isCustom: true
            });
            STATE.playingGroup = targetGroup;
            saveState();
            renderPlaylistGroups();
            STATE.consecutiveFailures = 0;
            loadTrack(STATE.playlist.length - 1, true);
            showToast(`已添加 B站音频「${title}」至「${targetGroup}」`);
        } else if (idMatch) {
            const songId = idMatch[1] || idMatch[0];
            let title = `网易云单曲 #${songId}`;
            let artist = '未知歌手';
            let cover = '';
            try {
                const detail = await neteaseApiFetch(`/song/detail?ids=${songId}`, false);
                if (detail && detail.songs && detail.songs[0]) {
                    title = detail.songs[0].name || title;
                    artist = (detail.songs[0].ar || []).map((a) => a.name).join(' / ') || artist;
                    cover = detail.songs[0].al ? detail.songs[0].al.picUrl : '';
                }
            } catch (e) {}
            STATE.playlist.push({
                title,
                artist,
                id: songId,
                origNeteaseId: songId,
                source: 'netease',
                cover,
                src: null,
                playlistName: targetGroup,
                isCustom: true
            });
            STATE.playingGroup = targetGroup;
            saveState();
            renderPlaylistGroups();
            STATE.consecutiveFailures = 0;
            loadTrack(STATE.playlist.length - 1, true);
            showToast(`已添加「${title}」至「${targetGroup}」`);
        } else if (/^https?:\/\//i.test(raw)) {
            const guessName = decodeURIComponent(raw.split('/').pop().split('?')[0]).replace(/\.[a-z0-9]{2,4}$/i, '') || '外部直链音频';
            STATE.playlist.push({
                title: guessName,
                artist: '直链音源',
                src: raw,
                cover: '',
                playlistName: targetGroup,
                isCustom: true
            });
            STATE.playingGroup = targetGroup;
            saveState();
            renderPlaylistGroups();
            STATE.consecutiveFailures = 0;
            loadTrack(STATE.playlist.length - 1, true);
            showToast(`已添加直链音频至「${targetGroup}」`);
        } else {
            showToast('请输入有效的音频直链、网易云歌曲 ID 或 B站 BV号/链接');
        }
    });

    // 18. 搜索模块
    shell.querySelectorAll('#am-src-switch .am-src-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            STATE.searchSource = btn.getAttribute('data-src') || 'netease';
            saveState();
            shell.querySelectorAll('#am-src-switch .am-src-btn').forEach((b) => {
                b.classList.toggle('is-active', b.getAttribute('data-src') === STATE.searchSource);
            });
            if ($('#am-search-input').value.trim()) {
                executeAggregatedSearch();
            }
        });
    });

    async function executeAggregatedSearch() {
        const input = $('#am-search-input');
        const keyword = input.value.trim();
        if (!keyword) return;
        shell.classList.remove('is-input-focused');

        const box = $('#am-search-results');
        const srcLabel = STATE.searchSource === 'netease'
            ? '网易云曲库'
            : (STATE.searchSource === 'qq'
                ? 'QQ音乐曲库'
                : (STATE.searchSource === 'bilibili' ? 'B站视频/音频' : '全网多源曲库'));
        box.innerHTML = `<div style="text-align:center;padding:30px;color:var(--am-ui-muted, rgba(255,255,255,0.62));font-size:12px;">正在检索 ${srcLabel}「${keyword}」...</div>`;

        const results = [];
        const tasks = [];

        if (STATE.searchSource === 'netease' || STATE.searchSource === 'all') {
            tasks.push((async () => {
                const lim = STATE.searchSource === 'all' ? 6 : 12;
                let got = 0;
                try {
                    const res = await neteaseApiFetch(`/cloudsearch?keywords=${encodeURIComponent(keyword)}&limit=${lim}`, false);
                    const songs = res?.result?.songs || [];
                    songs.forEach((s) => {
                        got++;
                        results.push({
                            title: s.name,
                            artist: (s.ar || []).map((a) => a.name).join(' / ') || '未知歌手',
                            artistId: s.ar && s.ar[0] && s.ar[0].id ? String(s.ar[0].id) : '',
                            artists: (s.ar || []).map((a) => ({ id: String(a.id || ''), name: a.name || '' })).filter((a) => a.name),
                            id: String(s.id),
                            origNeteaseId: String(s.id),
                            source: 'netease',
                            apiType: 'netease',
                            cover: s.al?.picUrl || '',
                            badge: '网易云'
                        });
                    });
                } catch (e) {}
                if (!got) {
                    const fbList = await searchNeteaseMultiFallback(keyword, lim).catch(() => []);
                    fbList.forEach((x) => results.push(x));
                }
            })());
        }

        if (STATE.searchSource === 'qq' || STATE.searchSource === 'all') {
            tasks.push((async () => {
                const qqList = await searchQQMusicOpenApi(keyword, STATE.searchSource === 'all' ? 6 : 12);
                qqList.forEach((item) => results.push(item));
            })());
        }

        if (STATE.searchSource === 'bilibili' || STATE.searchSource === 'all') {
            tasks.push((async () => {
                const biliList = await searchBilibiliAudio(keyword, STATE.searchSource === 'all' ? 6 : 15);
                biliList.forEach((item) => results.push(item));
            })());
        }

        await Promise.allSettled(tasks);

        if (!results.length && STATE.searchSource === 'netease') {
            const fallbackQQ = await searchQQMusicOpenApi(keyword, 10);
            fallbackQQ.forEach((item) => results.push(item));
            if (results.length) {
                showToast('网易云搜索响应超时，已自动为您展示备用源结果');
            }
        }

        const seen = new Set();
        const uniqueResults = results.filter((r) => {
            const k = `${r.source}:${r.id}`;
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
        });

        if (!uniqueResults.length) {
            if (STATE.searchSource === 'bilibili') {
                const biliWebUrl = `https://search.bilibili.com/all?keyword=${encodeURIComponent(keyword)}`;
                box.innerHTML = `
                    <div style="text-align:center;padding:22px 12px;color:var(--am-ui-subtle, rgba(255,255,255,0.52));font-size:12px;line-height:1.6;display:flex;flex-direction:column;align-items:center;gap:10px;">
                        <div>浏览器纯前端无法绕过 B站关键词搜索跨域与风控限制，但 <b>BV号 / 视频链接</b> 可直接解析纯音频播放</div>
                        <button type="button" class="am-pill-btn" id="am-open-bili-web-search" style="height:30px;padding:0 14px;">在 B站搜「${stripHtmlTags(keyword)}」并复制 BV号</button>
                    </div>
                `;
                const openBtn = box.querySelector('#am-open-bili-web-search');
                if (openBtn) {
                    openBtn.addEventListener('click', () => {
                        try { targetWin.open(biliWebUrl, '_blank', 'noopener'); } catch (e) {}
                    });
                }
            } else {
                box.innerHTML = `<div style="text-align:center;padding:30px;color:var(--am-ui-subtle, rgba(255,255,255,0.45));font-size:12px;">未找到相关结果，可尝试切换上方「网易云 / QQ / B站 / 聚合」</div>`;
            }
            return;
        }

        box.innerHTML = uniqueResults.slice(0, 20).map((item, i) => `
            <div class="am-song-row" data-ridx="${i}">
                <div class="am-song-row-info">
                    <div class="am-song-row-title">${item.title}</div>
                    <div class="am-song-row-sub">[${item.badge}] <span class="am-artist-link am-search-artist-jump" data-ridx="${i}" title="点击查看歌手全部歌曲">${item.artist}</span>${item.durationText ? ` · ${item.durationText}` : ''}</div>
                </div>
                <div class="am-row-actions">
                    <button class="am-icon-mini-btn am-search-collect-btn" data-ridx="${i}" title="收藏至网易云APP歌单">${ICONS.starOutline}</button>
                    <button class="am-pill-btn is-ghost" style="height:24px;font-size:11px;">${ICONS.plus}<span>播放</span></button>
                </div>
            </div>
        `).join('');

        box.querySelectorAll('.am-search-collect-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const picked = uniqueResults[parseInt(btn.getAttribute('data-ridx'), 10)];
                if (picked) openCollectSongPicker(picked);
            });
        });

        box.querySelectorAll('.am-search-artist-jump').forEach((el) => {
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                const picked = uniqueResults[parseInt(el.getAttribute('data-ridx'), 10)];
                if (picked) openArtistPageForSong(picked);
            });
        });

        box.querySelectorAll('.am-song-row').forEach((row) => {
            row.addEventListener('click', (e) => {
                if (e.target.closest('.am-search-collect-btn') || e.target.closest('.am-artist-link')) return;
                const rIdx = parseInt(row.getAttribute('data-ridx'), 10);
                const picked = uniqueResults[rIdx];
                if (!picked) return;
                const targetGroup = STATE.activeTargetGroup || '默认歌单';
                STATE.playlist.push({
                    title: picked.title,
                    artist: picked.artist,
                    artistId: picked.artistId || '',
                    artists: picked.artists || [],
                    id: picked.id,
                    origNeteaseId: picked.origNeteaseId || (picked.source === 'netease' ? picked.id : ''),
                    qqMid: picked.qqMid || '',
                    qqKey: picked.qqKey || '',
                    bvid: picked.bvid || '',
                    aid: picked.aid || '',
                    auSid: picked.auSid || '',
                    cid: picked.cid || '',
                    biliPage: picked.biliPage || 1,
                    vmyMsg: picked.vmyMsg || '',
                    vmyN: picked.vmyN || 0,
                    directPlayUrl: picked.directPlayUrl || '',
                    srcFetchedAt: 0,
                    source: picked.source,
                    apiType: picked.apiType,
                    cover: picked.cover || '',
                    src: null,
                    playlistName: targetGroup,
                    isCustom: true
                });
                STATE.playingGroup = targetGroup;
                saveState();
                renderPlaylistGroups();
                STATE.consecutiveFailures = 0;
                loadTrack(STATE.playlist.length - 1, true);
                showToast(`已加入「${targetGroup}」并加载播放`);
            });
        });
    }

    $('#am-search-btn').addEventListener('click', executeAggregatedSearch);
    $('#am-search-input').addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') executeAggregatedSearch();
    });

    // 19. 云端歌单与每日推荐：默认全部折叠关闭，点击展开收听 & 歌单名称旁极简纯图标定位按钮
    shell.querySelectorAll('#am-cloud-mode-switch .am-src-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            STATE.cloudMode = btn.getAttribute('data-cmode') || 'user';
            shell.querySelectorAll('#am-cloud-mode-switch .am-src-btn').forEach((b) => {
                b.classList.toggle('is-active', b.getAttribute('data-cmode') === STATE.cloudMode);
            });
            const uidRow = $('#am-uid-row');
            if (STATE.cloudMode === 'daily') {
                if (uidRow) uidRow.style.display = 'none';
                loadDailyRecommendations();
            } else if (STATE.cloudMode === 'artists') {
                if (uidRow) uidRow.style.display = 'none';
                loadSubscribedArtistsList();
            } else {
                if (uidRow) uidRow.style.display = 'flex';
                loadCloudPlaylists($('#am-uid-input')?.value.trim() || STATE.userInfo?.userId);
            }
        });
    });

    function refreshCloudPlayingIndicators() {
        const listBox = $('#am-cloud-list');
        if (!listBox) return;
        const activeSong = getCurrentPlayingSong();

        // 云端/日推列表同样只高亮唯一一个歌单（优先当前正在播放的在线队列，否则取排在最上面的匹配歌单）
        const hdrNodes = [...listBox.querySelectorAll('.am-online-pl-hdr')];
        let primaryActiveQid = null;
        if (STATE.isPlayingOnlineQueue && STATE.onlineQueue?.id) {
            if (hdrNodes.some((h) => h.getAttribute('data-qid') === String(STATE.onlineQueue.id))) {
                primaryActiveQid = String(STATE.onlineQueue.id);
            }
        }
        if (!primaryActiveQid && activeSong) {
            for (const hdr of hdrNodes) {
                const qId = hdr.getAttribute('data-qid');
                const tracks = STATE.onlinePlaylistTracksCache.get(qId) || [];
                if (tracks.some((t) => isSameSong(t, activeSong))) {
                    primaryActiveQid = qId;
                    break;
                }
            }
        }

        const markedRowByQid = new Set();
        listBox.querySelectorAll('.am-online-song-row').forEach((row) => {
            const qId = row.getAttribute('data-qid');
            const sIdx = parseInt(row.getAttribute('data-sidx'), 10);
            const tracks = STATE.onlinePlaylistTracksCache.get(qId) || [];
            const song = tracks[sIdx];
            let isPlayingThis = false;
            if (primaryActiveQid && qId === primaryActiveQid && activeSong && !markedRowByQid.has(qId)) {
                if (STATE.isPlayingOnlineQueue && String(STATE.onlineQueue?.id) === qId) {
                    isPlayingThis = STATE.onlineQueue?.currentIndex === sIdx;
                } else {
                    isPlayingThis = isSameSong(song, activeSong);
                }
                if (isPlayingThis) markedRowByQid.add(qId);
            }
            row.classList.toggle('is-current', isPlayingThis);
            const eqSlot = row.querySelector('.am-online-eq-slot');
            if (eqSlot) {
                eqSlot.innerHTML = isPlayingThis ? PLAYING_EQ_HTML : '';
            }
        });

        hdrNodes.forEach((hdr) => {
            const qId = hdr.getAttribute('data-qid');
            const rawId = hdr.getAttribute('data-plid');
            const plName = hdr.getAttribute('data-plname');
            const isPlayingThisQueue = Boolean(primaryActiveQid && qId === primaryActiveQid);

            const eqSlot = hdr.querySelector('.am-online-pl-eq-slot');
            if (eqSlot) {
                eqSlot.innerHTML = isPlayingThisQueue ? PLAYING_EQ_HTML : '';
            }

            const locSlot = hdr.querySelector('.am-online-locate-slot');
            if (locSlot) {
                if (isPlayingThisQueue) {
                    locSlot.innerHTML = `<button type="button" class="am-locate-icon-btn am-locate-online-btn" data-qid="${qId}" data-plid="${rawId || ''}" data-plname="${plName || ''}" title="定位当前播放歌曲">${ICONS.locate}</button>`;
                    const btn = locSlot.querySelector('.am-locate-online-btn');
                    if (btn) {
                        btn.addEventListener('click', (e) => {
                            e.stopPropagation();
                            locateCurrentSongInOnlineGroup(qId, rawId, plName);
                        });
                    }
                } else {
                    locSlot.innerHTML = '';
                }
            }
        });
    }

    function renderExpandableOnlinePlaylists(listBox, playlistItems, topBannerHtml = '') {
        if (!listBox) return;
        if (!playlistItems.length) {
            listBox.innerHTML = topBannerHtml + `<div style="text-align:center;padding:24px;color:var(--am-ui-subtle, rgba(255,255,255,0.45));font-size:12px;">暂无歌单数据</div>`;
            return;
        }

        const activeSong = getCurrentPlayingSong();

        let primaryOnlineQid = null;
        if (STATE.isPlayingOnlineQueue && STATE.onlineQueue?.id) {
            if (playlistItems.some((pl) => String(pl.qId) === String(STATE.onlineQueue.id))) {
                primaryOnlineQid = String(STATE.onlineQueue.id);
            }
        }
        if (!primaryOnlineQid && activeSong) {
            for (const pl of playlistItems) {
                const qId = String(pl.qId);
                const cachedTracks = STATE.onlinePlaylistTracksCache.get(qId) || [];
                if (cachedTracks.some((t) => isSameSong(t, activeSong))) {
                    primaryOnlineQid = qId;
                    break;
                }
            }
        }

        listBox.innerHTML = topBannerHtml + playlistItems.map((pl) => {
            const qId = String(pl.qId);
            const isExpanded = STATE.expandedOnlinePlaylists.has(qId);
            const isPlayingThisQueue = Boolean(primaryOnlineQid && qId === primaryOnlineQid);

            return `
                <div class="am-group-section" data-qid="${qId}">
                    <div class="am-group-hdr am-online-pl-hdr" data-qid="${qId}" data-plid="${pl.rawId || ''}" data-plname="${pl.name}">
                        <div style="flex:1;min-width:0;">
                            <div class="am-group-title">
                                <span class="am-online-arrow" style="font-size:11px;opacity:0.65;">${isExpanded ? '▾' : '▸'}</span>
                                <span class="am-online-pl-eq-slot">${isPlayingThisQueue ? PLAYING_EQ_HTML : ''}</span>
                                <span>${pl.name}</span>
                                ${pl.trackCount ? `<span class="am-group-count">(${pl.trackCount})</span>` : ''}
                                <span class="am-online-locate-slot">${
                                    isPlayingThisQueue
                                        ? `<button type="button" class="am-locate-icon-btn am-locate-online-btn" data-qid="${qId}" data-plid="${pl.rawId || ''}" data-plname="${pl.name}" title="定位当前播放歌曲">${ICONS.locate}</button>`
                                        : ''
                                }</span>
                            </div>
                            ${pl.sub ? `<div class="am-group-sub">${pl.sub}</div>` : ''}
                        </div>
                        <div class="am-row-actions">
                            ${pl.deletableHistoryDate ? `<button class="am-icon-mini-btn am-online-del-hist-btn" data-hdate="${pl.deletableHistoryDate}" data-qid="${qId}" title="删除此条历史日推记录">${ICONS.trash}</button>` : ''}
                            <button class="am-icon-mini-btn am-online-import-btn" data-qid="${qId}" data-plid="${pl.rawId || ''}" data-plname="${pl.name}" title="导入整张歌单至本地">${ICONS.download}</button>
                        </div>
                    </div>
                    <div class="am-group-songs-wrapper ${isExpanded ? '' : 'is-collapsed'}" id="am-online-wrap-${qId}">
                        <div class="am-group-songs" id="am-online-songs-${qId}"></div>
                    </div>
                </div>
            `;
        }).join('');

        // 绑定在线歌单名称旁的纯图标定位按钮
        listBox.querySelectorAll('.am-locate-online-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                locateCurrentSongInOnlineGroup(
                    btn.getAttribute('data-qid'),
                    btn.getAttribute('data-plid'),
                    btn.getAttribute('data-plname')
                );
            });
        });

        playlistItems.forEach((pl) => {
            const qId = String(pl.qId);
            if (STATE.expandedOnlinePlaylists.has(qId)) {
                populateOnlinePlaylistTracksDOM(qId, pl.rawId, pl.name);
            }
        });

        listBox.querySelectorAll('.am-online-del-hist-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const dateKey = btn.getAttribute('data-hdate');
                const qId = btn.getAttribute('data-qid');
                if (!dateKey) return;
                deleteLocalDailyHistory(dateKey);
                if (qId) {
                    STATE.onlinePlaylistTracksCache.delete(qId);
                    STATE.expandedOnlinePlaylists.delete(qId);
                }
                showToast(`已删除「历史日推 · ${dateKey}」`);
                loadDailyRecommendations();
            });
        });

        listBox.querySelectorAll('.am-online-pl-hdr').forEach((hdr) => {
            hdr.addEventListener('click', async (e) => {
                if (e.target.closest('.am-online-import-btn') || e.target.closest('.am-locate-icon-btn') || e.target.closest('.am-online-del-hist-btn')) return;
                const qId = hdr.getAttribute('data-qid');
                const rawId = hdr.getAttribute('data-plid');
                const plName = hdr.getAttribute('data-plname');
                const wrap = listBox.querySelector(`#am-online-wrap-${qId}`);
                const arrow = hdr.querySelector('.am-online-arrow');

                if (STATE.expandedOnlinePlaylists.has(qId)) {
                    STATE.expandedOnlinePlaylists.delete(qId);
                    if (wrap) wrap.classList.add('is-collapsed');
                    if (arrow) arrow.textContent = '▸';
                } else {
                    STATE.expandedOnlinePlaylists.add(qId);
                    if (wrap) wrap.classList.remove('is-collapsed');
                    if (arrow) arrow.textContent = '▾';
                    await populateOnlinePlaylistTracksDOM(qId, rawId, plName);
                }
            });
        });

        listBox.querySelectorAll('.am-online-import-btn').forEach((btn) => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const qId = btn.getAttribute('data-qid');
                const rawId = btn.getAttribute('data-plid');
                const pname = btn.getAttribute('data-plname') || '云端歌单';
                showToast(`正在导入「${pname}」至本地歌单...`);
                const tracks = await ensureOnlineTracksLoaded(qId, rawId, pname);
                if (!tracks.length) {
                    showToast('该歌单为空或受权限保护');
                    return;
                }
                if (!STATE.customGroups.includes(pname)) {
                    STATE.customGroups.push(pname);
                    STATE.collapsedGroups.add(pname);
                }
                const currentPlayingSongRef = STATE.playlist[STATE.currentIndex];
                STATE.playlist = STATE.playlist.filter((s) => s.playlistName !== pname);
                tracks.forEach((t) => {
                    STATE.playlist.push({ ...t, playlistName: pname, isCustom: true });
                });
                if (currentPlayingSongRef) {
                    const preservedIdx = STATE.playlist.indexOf(currentPlayingSongRef);
                    if (preservedIdx >= 0) STATE.currentIndex = preservedIdx;
                }
                saveState();
                renderPlaylistGroups();
                showToast(`已导入 ${tracks.length} 首歌曲至本地「${pname}」`);
            });
        });
    }

    async function ensureOnlineTracksLoaded(qId, rawPlaylistId, plName) {
        if (STATE.onlinePlaylistTracksCache.has(qId)) {
            return STATE.onlinePlaylistTracksCache.get(qId);
        }
        if (String(qId).startsWith('history_daily_')) {
            const dateStr = String(rawPlaylistId || String(qId).replace('history_daily_', '')).trim();
            if (!dateStr) return [];
            const localArchive = getLocalDailyHistoryMap();
            const localSaved = Array.isArray(localArchive[dateStr]) ? localArchive[dateStr] : [];
            let mapped = [];
            try {
                const detailRes = await neteaseApiFetch(`/history/recommend/songs/detail?date=${encodeURIComponent(dateStr)}`, true);
                const songs = detailRes?.data?.songs || detailRes?.data?.dailySongs || detailRes?.songs || [];
                mapped = songs.map((item) => ({
                    title: item.name || '未知歌曲',
                    artist: (item.ar || []).map((a) => a.name).join(' / ') || '未知歌手',
                    artistId: item.ar && item.ar[0] && item.ar[0].id ? String(item.ar[0].id) : '',
                    artists: (item.ar || []).map((a) => ({ id: String(a.id || ''), name: a.name || '' })).filter((a) => a.name),
                    id: String(item.id),
                    origNeteaseId: String(item.id),
                    source: 'netease',
                    apiType: 'netease',
                    cover: item.al?.picUrl || '',
                    src: null,
                    playlistName: plName || `历史日推 · ${dateStr}`
                }));
            } catch (e) {}
            // 若网易云接口因非黑胶 VIP 限制仅返回 2~3 首，而本地有该日完整日推存档，则优先使用本地完整 30 首存档
            const finalTracks = localSaved.length > mapped.length ? localSaved : mapped;
            if (finalTracks.length) {
                STATE.onlinePlaylistTracksCache.set(qId, finalTracks);
            }
            return finalTracks;
        }
        if (!rawPlaylistId) return [];
        try {
            const trackRes = await neteaseApiFetch(`/playlist/track/all?id=${rawPlaylistId}&limit=80`);
            const songs = trackRes?.songs || [];
            const mapped = songs.map((item) => ({
                title: item.name || '未知歌曲',
                artist: (item.ar || []).map((a) => a.name).join(' / ') || '未知歌手',
                artistId: item.ar && item.ar[0] && item.ar[0].id ? String(item.ar[0].id) : '',
                artists: (item.ar || []).map((a) => ({ id: String(a.id || ''), name: a.name || '' })).filter((a) => a.name),
                id: String(item.id),
                origNeteaseId: String(item.id),
                source: 'netease',
                apiType: 'netease',
                cover: item.al?.picUrl || '',
                src: null,
                playlistName: plName
            }));
            if (mapped.length) {
                STATE.onlinePlaylistTracksCache.set(qId, mapped);
            }
            return mapped;
        } catch (e) {
            return [];
        }
    }

    async function populateOnlinePlaylistTracksDOM(qId, rawPlaylistId, plName) {
        const songsBox = $(`#am-online-songs-${qId}`);
        if (!songsBox) return;

        if (!STATE.onlinePlaylistTracksCache.has(qId)) {
            songsBox.innerHTML = `<div style="padding:10px 4px;font-size:11.5px;color:var(--am-ui-muted, rgba(255,255,255,0.56));">正在展开「${plName}」曲目列表...</div>`;
        }
        const tracks = await ensureOnlineTracksLoaded(qId, rawPlaylistId, plName);
        if (!tracks.length) {
            songsBox.innerHTML = `<div style="padding:10px 4px;font-size:11.5px;color:var(--am-ui-subtle, rgba(255,255,255,0.45));">未能读取到曲目，请稍后重试</div>`;
            return;
        }

        const activeSong = getCurrentPlayingSong();

        songsBox.innerHTML = tracks.map((song, sIdx) => {
            const isPlayingThis = Boolean(
                activeSong &&
                ((STATE.isPlayingOnlineQueue && STATE.onlineQueue?.id === qId && STATE.onlineQueue?.currentIndex === sIdx) ||
                isSameSong(song, activeSong))
            );
            return `
                <div class="am-song-row am-online-song-row ${isPlayingThis ? 'is-current' : ''}" data-qid="${qId}" data-sidx="${sIdx}">
                    <div class="am-song-row-info">
                        <div class="am-song-row-title">
                            <span class="am-online-eq-slot">${isPlayingThis ? PLAYING_EQ_HTML : ''}</span>
                            <span>${String(sIdx + 1).padStart(2, '0')}. ${song.title}</span>
                        </div>
                        <div class="am-song-row-sub"><span class="am-artist-link am-online-artist-jump" data-sidx="${sIdx}" title="点击查看歌手全部歌曲">${song.artist || '未知歌手'}</span></div>
                    </div>
                    <div class="am-row-actions">
                        <button class="am-icon-mini-btn am-online-collect-btn" data-qid="${qId}" data-sidx="${sIdx}" title="收藏至网易云APP歌单或本地歌单">${ICONS.starOutline}</button>
                    </div>
                </div>
            `;
        }).join('');

        songsBox.querySelectorAll('.am-online-artist-jump').forEach((el) => {
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                const sIdx = parseInt(el.getAttribute('data-sidx'), 10);
                if (tracks[sIdx]) openArtistPageForSong(tracks[sIdx]);
            });
        });

        songsBox.querySelectorAll('.am-online-song-row').forEach((row) => {
            row.addEventListener('click', (e) => {
                if (e.target.closest('.am-online-collect-btn') || e.target.closest('.am-artist-link')) return;
                const sIdx = parseInt(row.getAttribute('data-sidx'), 10);
                playOnlinePlaylistTrack(qId, plName, tracks, sIdx);
            });
        });

        songsBox.querySelectorAll('.am-online-collect-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const sIdx = parseInt(btn.getAttribute('data-sidx'), 10);
                if (tracks[sIdx]) {
                    openCollectSongPicker(tracks[sIdx]);
                }
            });
        });

        refreshCloudPlayingIndicators();
    }

    function formatLocalDateKey(d) {
        const dt = d || new Date();
        return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    }

    function getLocalDailyHistoryMap() {
        try {
            const raw = JSON.parse(targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.DAILY_HISTORY) || '{}');
            return raw && typeof raw === 'object' ? raw : {};
        } catch (e) {
            return {};
        }
    }

    function getDeletedDailyHistoryDates() {
        try {
            const arr = JSON.parse(targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.DAILY_HISTORY_DELETED) || '[]');
            return new Set(Array.isArray(arr) ? arr : []);
        } catch (e) {
            return new Set();
        }
    }

    function deleteLocalDailyHistory(dateKey) {
        if (!dateKey) return;
        try {
            const map = getLocalDailyHistoryMap();
            if (dateKey in map) {
                delete map[dateKey];
                targetWin.localStorage.setItem(CONFIG.STORAGE_KEYS.DAILY_HISTORY, JSON.stringify(map));
            }
            const delSet = getDeletedDailyHistoryDates();
            delSet.add(String(dateKey));
            const trimmed = [...delSet].sort((a, b) => b.localeCompare(a)).slice(0, 30);
            targetWin.localStorage.setItem(CONFIG.STORAGE_KEYS.DAILY_HISTORY_DELETED, JSON.stringify(trimmed));
        } catch (e) {}
    }

    function saveLocalDailyHistory(dateKey, tracks) {
        if (!dateKey || !Array.isArray(tracks) || !tracks.length) return;
        try {
            const map = getLocalDailyHistoryMap();
            map[dateKey] = tracks.map((t) => ({ ...t, src: null, playlistName: `历史日推 · ${dateKey}` }));
            const keys = Object.keys(map).sort((a, b) => b.localeCompare(a));
            keys.slice(14).forEach((k) => delete map[k]);
            targetWin.localStorage.setItem(CONFIG.STORAGE_KEYS.DAILY_HISTORY, JSON.stringify(map));
        } catch (e) {}
    }

    async function loadDailyRecommendations() {
        const listBox = $('#am-cloud-list');
        if (!listBox) return;
        listBox.innerHTML = `<div style="text-align:center;padding:26px;color:var(--am-ui-muted, rgba(255,255,255,0.62));font-size:12px;">正在从网易云获取每日推荐歌单与日推歌曲...</div>`;

        let dailySongs = [];
        let historyDates = [];
        const playlistItems = [];

        if (STATE.userCookie) {
            try {
                const [songsRes, histRes, resPl] = await Promise.allSettled([
                    neteaseApiFetch('/recommend/songs', true),
                    neteaseApiFetch('/history/recommend/songs', true),
                    neteaseApiFetch('/recommend/resource', true)
                ]);
                if (songsRes.status === 'fulfilled' && Array.isArray(songsRes.value?.data?.dailySongs)) {
                    dailySongs = songsRes.value.data.dailySongs;
                }
                if (histRes.status === 'fulfilled') {
                    const datesArr = histRes.value?.data?.dates || histRes.value?.dates || [];
                    if (Array.isArray(datesArr)) historyDates = datesArr;
                }
                if (resPl.status === 'fulfilled' && Array.isArray(resPl.value?.recommend)) {
                    resPl.value.recommend.forEach((p) => {
                        playlistItems.push({
                            qId: `daily_pl_${p.id}`,
                            rawId: String(p.id),
                            name: p.name,
                            trackCount: p.trackCount || 0,
                            sub: `${p.trackCount || 0} 首 · ${p.copywriter || '猜你喜欢 · 点击直接展开收听'}`
                        });
                    });
                }
            } catch (e) {}
        }

        if (playlistItems.length < 5) {
            try {
                const persRes = await neteaseApiFetch('/personalized?limit=12', false);
                if (Array.isArray(persRes?.result)) {
                    persRes.result.forEach((p) => {
                        if (!playlistItems.some((x) => String(x.rawId) === String(p.id))) {
                            playlistItems.push({
                                qId: `daily_pl_${p.id}`,
                                rawId: String(p.id),
                                name: p.name,
                                trackCount: p.trackCount || 0,
                                sub: `${p.trackCount || 0} 首 · 网易云精选推荐 · 点击直接展开收听`
                            });
                        }
                    });
                }
            } catch (e) {}
        }

        const localHistMap = getLocalDailyHistoryMap();
        const todayDateKey = formatLocalDateKey(new Date());

        if (dailySongs.length > 0) {
            const mappedDaily = dailySongs.map((item) => ({
                title: item.name || '未知歌曲',
                artist: (item.ar || []).map((a) => a.name).join(' / ') || '未知歌手',
                artistId: item.ar && item.ar[0] && item.ar[0].id ? String(item.ar[0].id) : '',
                artists: (item.ar || []).map((a) => ({ id: String(a.id || ''), name: a.name || '' })).filter((a) => a.name),
                id: String(item.id),
                origNeteaseId: String(item.id),
                source: 'netease',
                apiType: 'netease',
                cover: item.al?.picUrl || '',
                src: null,
                playlistName: '今日每日推荐歌曲'
            }));
            STATE.onlinePlaylistTracksCache.set('daily_songs_today', mappedDaily);
            // 自动将今日完整日推存档到本地，后续即使网易云接口对历史日推限流，也能完整回听全部 30 首
            saveLocalDailyHistory(todayDateKey, mappedDaily);

            const deletedDates = getDeletedDailyHistoryDates();
            const allHistDates = [...new Set([
                ...historyDates,
                ...Object.keys(localHistMap).filter((d) => d !== todayDateKey)
            ])].filter((d) => !deletedDates.has(String(d))).sort((a, b) => b.localeCompare(a)).slice(0, 14);

            if (allHistDates.length > 0) {
                const histEntries = allHistDates.map((dStr) => {
                    const savedCnt = Array.isArray(localHistMap[dStr]) ? localHistMap[dStr].length : 0;
                    return {
                        qId: `history_daily_${dStr}`,
                        rawId: String(dStr),
                        deletableHistoryDate: String(dStr),
                        name: `历史日推 · ${dStr}`,
                        trackCount: savedCnt,
                        sub: savedCnt > 0
                            ? `已本地留存完整 ${savedCnt} 首 · 点击直接展开收听`
                            : '网易云历史日推（非黑胶VIP官方接口仅返回前2首，今日日推会自动本地留存）'
                    };
                });
                playlistItems.unshift(...histEntries);
            }
            playlistItems.unshift({
                qId: 'daily_songs_today',
                rawId: '',
                name: `★ 今日每日推荐歌曲`,
                trackCount: mappedDaily.length,
                sub: '根据你的网易云口味每日早上 6:00 更新 · 点击直接展开收听'
            });
        } else {
            const deletedDates = getDeletedDailyHistoryDates();
            const fallbackHistDates = [...new Set([
                ...historyDates,
                ...Object.keys(localHistMap)
            ])].filter((d) => !deletedDates.has(String(d))).sort((a, b) => b.localeCompare(a)).slice(0, 14);
            if (fallbackHistDates.length > 0) {
                const histEntries = fallbackHistDates.map((dStr) => {
                    const savedCnt = Array.isArray(localHistMap[dStr]) ? localHistMap[dStr].length : 0;
                    return {
                        qId: `history_daily_${dStr}`,
                        rawId: String(dStr),
                        deletableHistoryDate: String(dStr),
                        name: `历史日推 · ${dStr}`,
                        trackCount: savedCnt,
                        sub: savedCnt > 0
                            ? `已本地留存完整 ${savedCnt} 首 · 点击直接展开收听`
                            : '网易云历史每日推荐 · 点击直接展开收听'
                    };
                });
                playlistItems.unshift(...histEntries);
            }
        }

        const topHint = !STATE.userCookie
            ? `<div style="padding:8px 4px;font-size:11px;color:var(--am-ui-subtle, rgba(255,255,255,0.48));border-bottom:1px solid var(--am-ui-border-soft, rgba(255,255,255,0.09));">提示：点击底部第 4 个个人登录图标扫码后可解锁「今日日推」「历史日推」与「收藏歌手」，点击任意歌单即可直接展开收听：</div>`
            : '';

        renderExpandableOnlinePlaylists(listBox, playlistItems, topHint);
    }

    // 19-A. 收藏歌手列表 & 极简歌手全部歌曲页（无头像/无背景，与网易云 APP 实时互通）
    async function ensureSubscribedArtistsLoaded(force = false) {
        if (!STATE.userCookie) {
            STATE.subArtistsCache = [];
            STATE.subArtistIds = new Set();
            STATE.subArtistsLoaded = false;
            return [];
        }
        if (STATE.subArtistsLoaded && !force) {
            return STATE.subArtistsCache;
        }
        try {
            const res = await neteaseApiFetch('/artist/sublist?limit=100', true);
            const list = Array.isArray(res?.data) ? res.data : [];
            STATE.subArtistsCache = list;
            STATE.subArtistIds = new Set(list.map((a) => String(a.id)));
            STATE.subArtistsLoaded = true;
            return list;
        } catch (e) {
            return STATE.subArtistsCache || [];
        }
    }

    async function toggleSubscribeArtist(artistId, artistName) {
        if (!artistId) return false;
        if (!STATE.userCookie) {
            showToast('请先在底部第 4 个个人主页扫码登录网易云账号');
            return false;
        }
        const idStr = String(artistId);
        const alreadySub = STATE.subArtistIds.has(idStr);
        const tVal = alreadySub ? 0 : 1;
        try {
            const res = await neteaseApiFetch(`/artist/sub?id=${encodeURIComponent(idStr)}&t=${tVal}`, true);
            const code = res?.code || res?.body?.code;
            if (code === 200) {
                if (tVal === 1) {
                    STATE.subArtistIds.add(idStr);
                    if (!STATE.subArtistsCache.some((a) => String(a.id) === idStr)) {
                        STATE.subArtistsCache.unshift({ id: idStr, name: artistName || '歌手', musicSize: 0 });
                    }
                    showToast(`已收藏歌手「${artistName || ''}」（已同步至网易云 APP）`);
                } else {
                    STATE.subArtistIds.delete(idStr);
                    STATE.subArtistsCache = STATE.subArtistsCache.filter((a) => String(a.id) !== idStr);
                    showToast(`已取消收藏歌手「${artistName || ''}」`);
                }
                updateArtistSubButtonUI();
                if (STATE.appTab === 'library' && STATE.libSubTab === 'cloud' && STATE.cloudMode === 'artists') {
                    renderSubscribedArtistsDOM();
                }
                return true;
            }
            showToast(res?.message || res?.body?.message || '操作失败，请确认网易云登录状态');
        } catch (e) {
            showToast('同步收藏歌手失败，请稍后重试');
        }
        return false;
    }

    function updateArtistSubButtonUI() {
        const btn = $('#am-artist-sub-btn');
        const cur = STATE.currentArtistView;
        if (!btn || !cur) return;
        const isSub = STATE.subArtistIds.has(String(cur.id));
        btn.innerHTML = `${isSub ? ICONS.starFilled : ICONS.starOutline}<span>${isSub ? '已收藏' : '收藏'}</span>`;
        btn.title = isSub ? '点击取消收藏该歌手（与网易云 APP 互通）' : '点击收藏该歌手至网易云 APP';
    }

    function renderSubscribedArtistsDOM() {
        const listBox = $('#am-cloud-list');
        if (!listBox) return;
        const list = STATE.subArtistsCache || [];
        if (!list.length) {
            listBox.innerHTML = `<div style="text-align:center;padding:28px 12px;color:var(--am-ui-subtle, rgba(255,255,255,0.45));font-size:12px;">暂无收藏的歌手 · 点击任意歌曲的歌手名进入歌手页即可收藏</div>`;
            return;
        }
        listBox.innerHTML = list.map((ar) => `
            <div class="am-song-row am-sub-artist-row" data-aid="${ar.id}" data-aname="${ar.name || '未知歌手'}">
                <div class="am-song-row-info">
                    <div class="am-song-row-title">${ar.name || '未知歌手'}</div>
                    <div class="am-song-row-sub">${ar.musicSize ? `${ar.musicSize} 首单曲` : '点击查看全部歌曲'}${ar.albumSize ? ` · ${ar.albumSize} 张专辑` : ''}</div>
                </div>
                <div class="am-row-actions">
                    <button type="button" class="am-pill-btn is-ghost am-unsub-artist-btn" data-aid="${ar.id}" data-aname="${ar.name || ''}" style="height:24px;font-size:11px;" title="取消收藏歌手">已收藏</button>
                </div>
            </div>
        `).join('');

        listBox.querySelectorAll('.am-unsub-artist-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                toggleSubscribeArtist(btn.getAttribute('data-aid'), btn.getAttribute('data-aname'));
            });
        });
        listBox.querySelectorAll('.am-sub-artist-row').forEach((row) => {
            row.addEventListener('click', (e) => {
                if (e.target.closest('.am-unsub-artist-btn')) return;
                openArtistPageById(row.getAttribute('data-aid'), row.getAttribute('data-aname'));
            });
        });
    }

    async function loadSubscribedArtistsList(force = false) {
        const listBox = $('#am-cloud-list');
        if (!listBox) return;
        if (!STATE.userCookie) {
            listBox.innerHTML = `<div style="text-align:center;padding:28px 12px;color:var(--am-ui-subtle, rgba(255,255,255,0.48));font-size:12px;">请先点击底部第 4 个个人登录图标扫码，即可同步查看并管理你在网易云 APP 收藏的歌手</div>`;
            return;
        }
        listBox.innerHTML = `<div style="text-align:center;padding:26px;color:var(--am-ui-muted, rgba(255,255,255,0.6));font-size:12px;">正在读取收藏的歌手列表...</div>`;
        await ensureSubscribedArtistsLoaded(force);
        renderSubscribedArtistsDOM();
    }

    async function resolveArtistInfoFromSong(song) {
        if (!song) return null;
        if (song.artistId && /^\d+$/.test(String(song.artistId))) {
            const firstName = (song.artists && song.artists[0] && song.artists[0].name)
                || String(song.artist || '').split(/\s*[\/、,&]\s*/)[0]
                || '未知歌手';
            return { id: String(song.artistId), name: firstName.trim() };
        }
        if (Array.isArray(song.artists) && song.artists[0] && song.artists[0].id) {
            return { id: String(song.artists[0].id), name: song.artists[0].name || '未知歌手' };
        }
        // 若歌曲有网易云 ID，先查歌曲详情拿到精准歌手 ID
        const netId = song.origNeteaseId || ((song.source === 'netease' || !song.source) && song.id && /^\d+$/.test(String(song.id)) ? String(song.id) : '');
        if (netId) {
            try {
                const detail = await neteaseApiFetch(`/song/detail?ids=${netId}`, false);
                const ar0 = detail?.songs?.[0]?.ar?.[0];
                if (ar0 && ar0.id) {
                    song.artistId = String(ar0.id);
                    song.artists = (detail.songs[0].ar || []).map((a) => ({ id: String(a.id || ''), name: a.name || '' })).filter((a) => a.name);
                    return { id: String(ar0.id), name: ar0.name || song.artist || '未知歌手' };
                }
            } catch (e) {}
        }
        // 兜底：按歌手名搜索网易云歌手（type=100）
        const primaryName = String(song.artist || '').split(/\s*[\/、,&]\s*/)[0].trim();
        if (!primaryName || primaryName === '未知歌手' || primaryName === '直链音源' || primaryName === 'Apple Music') {
            return null;
        }
        try {
            const sr = await neteaseApiFetch(`/cloudsearch?keywords=${encodeURIComponent(primaryName)}&type=100&limit=3`, false);
            const ar0 = sr?.result?.artists?.[0];
            if (ar0 && ar0.id) {
                return { id: String(ar0.id), name: ar0.name || primaryName };
            }
        } catch (e) {}
        return null;
    }

    async function openArtistPageForSong(song) {
        if (!song) return;
        const primaryName = String(song.artist || '').split(/\s*[\/、,&]\s*/)[0].trim();
        if (!primaryName || primaryName === '未知歌手' || primaryName === '直链音源' || primaryName === 'Apple Music') {
            showToast('该曲目暂无可查看的歌手信息');
            return;
        }
        if (STATE.view !== 'app') setViewMode('app');
        setAppTab('artist');
        const titleEl = $('#am-artist-page-title');
        const body = $('#am-artist-songs-body');
        if (titleEl) titleEl.textContent = primaryName;
        if (body) {
            body.innerHTML = `<div style="text-align:center;padding:30px 12px;color:var(--am-ui-muted, rgba(255,255,255,0.6));font-size:12px;">正在匹配歌手「${primaryName}」...</div>`;
        }
        const info = await resolveArtistInfoFromSong(song);
        if (!info || !info.id) {
            if (body) {
                body.innerHTML = `<div style="text-align:center;padding:30px 12px;color:var(--am-ui-subtle, rgba(255,255,255,0.45));font-size:12px;">未在网易云曲库找到歌手「${primaryName}」</div>`;
            }
            return;
        }
        await openArtistPageById(info.id, info.name);
    }

    async function openArtistPageById(artistId, artistName, order = 'hot') {
        if (!artistId) return;
        if (STATE.view !== 'app') setViewMode('app');
        setAppTab('artist');
        STATE.currentArtistView = {
            id: String(artistId),
            name: artistName || '歌手',
            order: order === 'time' ? 'time' : 'hot',
            offset: 0,
            more: false,
            tracks: []
        };
        const titleEl = $('#am-artist-page-title');
        if (titleEl) titleEl.textContent = STATE.currentArtistView.name;
        shell.querySelectorAll('#am-artist-order-switch .am-src-btn').forEach((b) => {
            b.classList.toggle('is-active', b.getAttribute('data-aorder') === STATE.currentArtistView.order);
        });
        updateArtistSubButtonUI();
        if (STATE.userCookie && !STATE.subArtistsLoaded) {
            ensureSubscribedArtistsLoaded(false).then(() => updateArtistSubButtonUI());
        }
        await fetchArtistSongsPage(false);
    }

    function renderArtistSongsDOM() {
        const body = $('#am-artist-songs-body');
        const cur = STATE.currentArtistView;
        if (!body || !cur) return;
        if (!cur.tracks.length) {
            body.innerHTML = `<div style="text-align:center;padding:30px 12px;color:var(--am-ui-subtle, rgba(255,255,255,0.45));font-size:12px;">暂未读取到该歌手的歌曲</div>`;
            return;
        }
        const activeSong = getCurrentPlayingSong();
        const qId = `artist_${cur.id}_${cur.order}`;

        const rowsHtml = cur.tracks.map((song, sIdx) => {
            const isPlayingThis = Boolean(
                activeSong &&
                ((STATE.isPlayingOnlineQueue && STATE.onlineQueue?.id === qId && STATE.onlineQueue?.currentIndex === sIdx) ||
                isSameSong(song, activeSong))
            );
            return `
                <div class="am-song-row am-artist-song-row ${isPlayingThis ? 'is-current' : ''}" data-sidx="${sIdx}">
                    <div class="am-song-row-info">
                        <div class="am-song-row-title">
                            ${isPlayingThis ? PLAYING_EQ_HTML : ''}
                            <span>${String(sIdx + 1).padStart(2, '0')}. ${song.title}</span>
                        </div>
                        <div class="am-song-row-sub">${song.albumName ? `《${song.albumName}》` : (song.artist || cur.name)}</div>
                    </div>
                    <div class="am-row-actions">
                        <button type="button" class="am-icon-mini-btn am-artist-collect-btn" data-sidx="${sIdx}" title="收藏至网易云APP歌单或本地歌单">${ICONS.starOutline}</button>
                    </div>
                </div>
            `;
        }).join('');

        const moreHtml = cur.more
            ? `<div style="text-align:center;padding:12px 0;"><button type="button" class="am-pill-btn is-ghost" id="am-artist-load-more-btn">加载更多歌曲...</button></div>`
            : `<div style="text-align:center;padding:12px 0;font-size:11px;color:var(--am-ui-subtle, rgba(255,255,255,0.42));">已加载全部 ${cur.tracks.length} 首歌曲</div>`;

        body.innerHTML = rowsHtml + moreHtml;

        body.querySelectorAll('.am-artist-song-row').forEach((row) => {
            row.addEventListener('click', (e) => {
                if (e.target.closest('.am-artist-collect-btn')) return;
                const sIdx = parseInt(row.getAttribute('data-sidx'), 10);
                playOnlinePlaylistTrack(qId, `${cur.name} · 全部歌曲`, cur.tracks, sIdx);
                setTimeout(() => renderArtistSongsDOM(), 40);
            });
        });

        body.querySelectorAll('.am-artist-collect-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const sIdx = parseInt(btn.getAttribute('data-sidx'), 10);
                if (cur.tracks[sIdx]) openCollectSongPicker(cur.tracks[sIdx]);
            });
        });

        const moreBtn = $('#am-artist-load-more-btn');
        if (moreBtn) {
            moreBtn.addEventListener('click', () => fetchArtistSongsPage(true));
        }
    }

    async function fetchArtistSongsPage(append = false) {
        const cur = STATE.currentArtistView;
        const body = $('#am-artist-songs-body');
        if (!cur || !body) return;
        const limit = 50;
        const offset = append ? cur.offset : 0;
        if (!append) {
            body.innerHTML = `<div style="text-align:center;padding:30px 12px;color:var(--am-ui-muted, rgba(255,255,255,0.6));font-size:12px;">正在加载「${cur.name}」的歌曲...</div>`;
        } else {
            const moreBtn = $('#am-artist-load-more-btn');
            if (moreBtn) moreBtn.textContent = '正在加载...';
        }
        try {
            const res = await neteaseApiFetch(`/artist/songs?id=${encodeURIComponent(cur.id)}&order=${cur.order}&limit=${limit}&offset=${offset}`, false);
            if (!STATE.currentArtistView || STATE.currentArtistView.id !== cur.id || STATE.currentArtistView.order !== cur.order) return;
            const rawSongs = Array.isArray(res?.songs) ? res.songs : [];
            const mapped = rawSongs.map((item) => ({
                title: item.name || '未知歌曲',
                artist: (item.ar || []).map((a) => a.name).join(' / ') || cur.name,
                artistId: cur.id,
                artists: (item.ar || []).map((a) => ({ id: String(a.id || ''), name: a.name || '' })).filter((a) => a.name),
                albumName: item.al?.name || '',
                id: String(item.id),
                origNeteaseId: String(item.id),
                source: 'netease',
                apiType: 'netease',
                cover: item.al?.picUrl || '',
                src: null,
                playlistName: `${cur.name} · 全部歌曲`
            }));
            if (append) {
                cur.tracks = cur.tracks.concat(mapped);
            } else {
                cur.tracks = mapped;
            }
            cur.offset = offset + mapped.length;
            cur.more = Boolean(res?.more) && mapped.length > 0;
            renderArtistSongsDOM();
        } catch (e) {
            if (!append) {
                body.innerHTML = `<div style="text-align:center;padding:30px 12px;color:var(--am-ui-subtle, rgba(255,255,255,0.48));font-size:12px;">读取歌手歌曲超时，请稍后重试</div>`;
            } else {
                showToast('加载更多失败，请重试');
            }
        }
    }

    shell.querySelectorAll('#am-artist-order-switch .am-src-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            if (!STATE.currentArtistView) return;
            const nextOrder = btn.getAttribute('data-aorder') || 'hot';
            if (STATE.currentArtistView.order === nextOrder) return;
            openArtistPageById(STATE.currentArtistView.id, STATE.currentArtistView.name, nextOrder);
        });
    });
    $('#am-artist-sub-btn').addEventListener('click', () => {
        if (!STATE.currentArtistView) return;
        toggleSubscribeArtist(STATE.currentArtistView.id, STATE.currentArtistView.name);
    });
    $('#am-artist-close-btn').addEventListener('click', () => {
        setAppTab(STATE.prevAppTab || 'cover');
    });

    async function loadCloudPlaylists(uid) {
        const listBox = $('#am-cloud-list');
        if (!listBox) return;
        if (!uid) {
            listBox.innerHTML = `<div style="text-align:center;padding:26px 12px;color:var(--am-ui-subtle, rgba(255,255,255,0.45));font-size:12px;">请点击底部第 4 个个人登录图标扫码、在上方输入网易云 UID，或点击左上「每日推荐」直接展开听歌</div>`;
            return;
        }
        listBox.innerHTML = `<div style="text-align:center;padding:26px;color:var(--am-ui-muted, rgba(255,255,255,0.62));font-size:12px;">正在读取 UID ${uid} 的云端歌单...</div>`;
        try {
            const res = await neteaseApiFetch(`/user/playlist?uid=${uid}`);
            const playlists = res?.playlist || [];
            if (STATE.userInfo && String(uid) === String(STATE.userInfo.userId)) {
                STATE.userCloudPlaylistsCache = playlists;
            }
            if (!playlists.length) {
                listBox.innerHTML = `<div style="text-align:center;padding:24px;color:var(--am-ui-subtle, rgba(255,255,255,0.45));font-size:12px;">未找到公开歌单</div>`;
                return;
            }
            const items = playlists.map((pl) => ({
                qId: `user_pl_${pl.id}`,
                rawId: String(pl.id),
                name: pl.name,
                trackCount: pl.trackCount || 0,
                sub: `${pl.trackCount || 0} 首曲目 · 点击直接展开收听`
            }));
            renderExpandableOnlinePlaylists(listBox, items);
        } catch (err) {
            listBox.innerHTML = `<div style="text-align:center;padding:24px;color:var(--am-ui-muted, rgba(255,255,255,0.65));font-size:12px;">获取云歌单超时，请检查网络或重试</div>`;
        }
    }

    function exportPlayerBackupData() {
        try {
            let islandPos = null;
            try {
                islandPos = JSON.parse(targetWin.localStorage.getItem(CONFIG.STORAGE_KEYS.POS) || 'null');
            } catch (e) {}

            // 仅导出歌单、收藏、播放偏好与外观设置，绝不包含任何账号登录凭证（Cookie / 用户信息）
            const backupPayload = {
                format: 'st-apple-music-island-backup',
                version: 1,
                exportedAt: new Date().toISOString(),
                playlist: Array.isArray(STATE.playlist) ? STATE.playlist : [],
                customGroups: Array.isArray(STATE.customGroups) ? STATE.customGroups : ['默认歌单'],
                favorites: [...STATE.favorites],
                playMode: STATE.playMode || 'all',
                searchSource: STATE.searchSource || 'netease',
                playingGroup: STATE.playingGroup || '默认歌单',
                theme: { ...(STATE.theme || DEFAULT_THEME) },
                islandPos
            };

            const jsonStr = JSON.stringify(backupPayload, null, 2);
            const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
            const url = targetWin.URL.createObjectURL(blob);
            const a = targetDoc.createElement('a');
            const now = new Date();
            const dateTag = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
            a.href = url;
            a.download = `AppleMusic灵动岛备份_${dateTag}.json`;
            targetDoc.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => {
                try { targetWin.URL.revokeObjectURL(url); } catch (e) {}
            }, 1500);
            showToast(`已导出 ${backupPayload.playlist.length} 首歌曲与外观配置（不含登录信息）`, 3000);
        } catch (err) {
            showToast('导出数据失败，请稍后重试');
        }
    }

    function importPlayerBackupData(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = JSON.parse(String(reader.result || ''));
                if (!parsed || typeof parsed !== 'object') {
                    throw new Error('INVALID_JSON');
                }
                const hasValidField = Array.isArray(parsed.playlist) || Array.isArray(parsed.customGroups) || (parsed.theme && typeof parsed.theme === 'object');
                if (!hasValidField) {
                    throw new Error('NOT_BACKUP_FILE');
                }

                if (Array.isArray(parsed.playlist) && parsed.playlist.length > 0) {
                    STATE.playlist = parsed.playlist.filter((item) => item && typeof item === 'object' && (item.title || item.id || item.src));
                }
                if (Array.isArray(parsed.customGroups) && parsed.customGroups.length > 0) {
                    STATE.customGroups = parsed.customGroups.filter((g) => typeof g === 'string' && g.trim());
                }
                syncOrderedCustomGroups();
                STATE.collapsedGroups.clear();
                STATE.customGroups.forEach((g) => STATE.collapsedGroups.add(g));

                if (Array.isArray(parsed.favorites)) {
                    STATE.favorites = new Set(parsed.favorites.filter((x) => typeof x === 'string'));
                }
                if (['all', 'one', 'shuffle'].includes(parsed.playMode)) {
                    STATE.playMode = parsed.playMode;
                }
                if (['netease', 'qq', 'bilibili', 'all'].includes(parsed.searchSource)) {
                    STATE.searchSource = parsed.searchSource;
                    shell.querySelectorAll('#am-src-switch .am-src-btn').forEach((b) => {
                        b.classList.toggle('is-active', b.getAttribute('data-src') === STATE.searchSource);
                    });
                }
                if (typeof parsed.playingGroup === 'string' && STATE.customGroups.includes(parsed.playingGroup)) {
                    STATE.playingGroup = parsed.playingGroup;
                } else {
                    STATE.playingGroup = (STATE.playlist[0] && STATE.playlist[0].playlistName) || STATE.customGroups[0] || '默认歌单';
                }
                STATE.currentIndex = Math.min(STATE.currentIndex, Math.max(0, STATE.playlist.length - 1));

                if (parsed.theme && typeof parsed.theme === 'object') {
                    STATE.theme = { ...DEFAULT_THEME, ...parsed.theme };
                    if (!parsed.theme.uiColor) {
                        STATE.theme.uiColor = parsed.theme.textTheme === 'dark' ? '#2C2C30' : '#F7F7F9';
                    }
                    saveThemeConfig();
                    applyThemeAppearance();
                    syncThemeControlsUI();
                }

                if (parsed.islandPos && typeof parsed.islandPos.top === 'number') {
                    shell.style.top = `${Math.round(parsed.islandPos.top)}px`;
                    clampShellPosition(STATE.view);
                    try {
                        targetWin.localStorage.setItem(
                            CONFIG.STORAGE_KEYS.POS,
                            JSON.stringify({ top: Math.round(shell.getBoundingClientRect().top) })
                        );
                    } catch (e) {}
                }

                saveState();
                renderPlaylistGroups();
                updatePlayerUI();
                if (STATE.playlist.length > 0 && audio.paused && !STATE.isPlayingOnlineQueue) {
                    loadTrack(STATE.currentIndex, false);
                }
                showToast(`导入成功：已恢复 ${STATE.playlist.length} 首歌曲与外观配置`, 3200);
            } catch (err) {
                showToast('导入失败：请选择本播放器导出的有效 JSON 备份文件');
            }
        };
        reader.onerror = () => showToast('读取备份文件失败');
        reader.readAsText(file, 'utf-8');
    }

    const backupFileInput = $('#am-backup-file-input');
    if (backupFileInput) {
        backupFileInput.addEventListener('change', (e) => {
            const file = e.target.files && e.target.files[0];
            if (file) importPlayerBackupData(file);
            e.target.value = '';
        });
    }

    function bindAccountBackupButtons() {
        const exportBtn = $('#am-export-data-btn');
        const importBtn = $('#am-import-data-btn');
        if (exportBtn) exportBtn.addEventListener('click', exportPlayerBackupData);
        if (importBtn) {
            importBtn.addEventListener('click', () => {
                const fi = $('#am-backup-file-input');
                if (fi) fi.click();
            });
        }
    }

    function buildCustomApiCardHtml() {
        const curCustomApi = getCustomNeteaseApiBase();
        const escVal = curCustomApi.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
        return `
            <div style="width:100%;max-width:300px;margin-top:8px;padding-top:10px;border-top:1px solid var(--am-ui-border-soft, rgba(255,255,255,0.12));display:flex;flex-direction:column;gap:8px;text-align:left;">
                <div class="am-text-strong" style="font-size:12px;font-weight:700;">网易云自定义 API 接口</div>
                <div class="am-text-muted" style="font-size:11px;line-height:1.45;">留空默认用内置双公共节点轮询；填入你自己在 Vercel 部署的域名更稳定，与同浏览器其他修复版插件自动同步。</div>
                <input type="text" class="am-input" id="am-custom-api-input" value="${escVal}" placeholder="https://你的域名.vercel.app（留空用公共节点）" autocomplete="off" spellcheck="false">
                <div style="display:flex;align-items:center;gap:8px;">
                    <button type="button" class="am-pill-btn" id="am-custom-api-save" style="flex:1;height:30px;">保存接口</button>
                    <button type="button" class="am-pill-btn is-ghost" id="am-custom-api-reset" style="height:30px;">恢复默认</button>
                </div>
                <button type="button" class="am-pill-btn is-ghost" id="am-api-guide-toggle" style="width:100%;height:28px;font-size:11px;">怎么免费自建专属网易云接口？（点此展开说明）</button>
                <div id="am-api-guide-box" class="am-login-notice" style="display:none;white-space:pre-line;word-break:break-word;user-select:text;-webkit-user-select:text;line-height:1.6;">【免费自建网易云 API 步骤（约 3 分钟）】
1. 注册并登录 GitHub（github.com）。
2. 打开开源项目：
https://github.com/NeteaseCloudMusicApiEnhanced/api-enhanced
3. 点右上角 Fork -> Create fork 复制到自己账号下。
4. 打开 Vercel（vercel.com），选 Hobby（免费个人版）并用 GitHub 登录授权。
5. 点 Add New... -> Project，找到刚 Fork 的 api-enhanced 点 Import，其余保持默认直接点 Deploy。
6. 部署完成后复制生成的 https://xxx.vercel.app 域名（建议在 Settings -> Domains 里改成自己的专属域名并删除旧域名），粘贴到上方输入框点「保存接口」即可。</div>
                <button type="button" class="am-pill-btn" id="am-api-guide-copy" style="display:none;width:100%;height:28px;font-size:11px;">复制 GitHub 项目地址</button>
            </div>
        `;
    }

    function bindCustomApiCardEvents(box) {
        const apiIn = $('#am-custom-api-input');
        if (apiIn) {
            apiIn.addEventListener('focus', () => {
                if (targetWin.innerWidth <= 820) shell.classList.add('is-input-focused');
            });
            apiIn.addEventListener('blur', () => {
                setTimeout(() => {
                    const activeEl = shadow.activeElement;
                    if (!activeEl || activeEl.tagName !== 'INPUT') shell.classList.remove('is-input-focused');
                }, 160);
            });
            apiIn.addEventListener('keydown', (e) => e.stopPropagation());
        }
        const saveBtn = $('#am-custom-api-save');
        if (saveBtn) {
            saveBtn.addEventListener('click', () => {
                const saved = setCustomNeteaseApiBase(apiIn ? apiIn.value : '');
                if (apiIn) apiIn.value = saved;
                shell.classList.remove('is-input-focused');
                showToast(saved ? '已保存自定义网易云接口' : '已恢复内置双公共节点');
                if (!STATE.userCookie) startQrLoginFlow();
            });
        }
        const resetBtn = $('#am-custom-api-reset');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                setCustomNeteaseApiBase('');
                if (apiIn) apiIn.value = '';
                shell.classList.remove('is-input-focused');
                showToast('已恢复内置双公共节点');
                if (!STATE.userCookie) startQrLoginFlow();
            });
        }
        const toggleBtn = $('#am-api-guide-toggle');
        const guideBox = $('#am-api-guide-box');
        const copyBtn = $('#am-api-guide-copy');
        if (toggleBtn && guideBox) {
            toggleBtn.addEventListener('click', () => {
                const open = guideBox.style.display !== 'none';
                guideBox.style.display = open ? 'none' : 'block';
                if (copyBtn) copyBtn.style.display = open ? 'none' : 'inline-flex';
                toggleBtn.textContent = open
                    ? '怎么免费自建专属网易云接口？（点此展开说明）'
                    : '收起自建接口说明';
                if (!open && box) {
                    setTimeout(() => {
                        try { box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' }); } catch (e) {}
                    }, 60);
                }
            });
        }
        if (copyBtn) {
            copyBtn.addEventListener('click', async () => {
                const repoUrl = 'https://github.com/NeteaseCloudMusicApiEnhanced/api-enhanced';
                try {
                    if (targetWin.navigator?.clipboard?.writeText) {
                        await targetWin.navigator.clipboard.writeText(repoUrl);
                        showToast('已复制项目地址');
                        return;
                    }
                } catch (e) {}
                showToast('请长按上方说明里的网址复制');
            });
        }
    }

    async function initAccountModule() {
        if (STATE.qrTimer) clearInterval(STATE.qrTimer);
        const box = $('#am-account-box');
        if (!box) return;
        const customApiHtml = buildCustomApiCardHtml();

        if (STATE.userInfo && STATE.userCookie) {
            box.innerHTML = `
                <div class="am-account-card" style="height:auto;min-height:100%;justify-content:flex-start;padding:18px 10px 24px;">
                    <img class="am-user-avatar" src="${STATE.userInfo.avatarUrl || ''}" alt="">
                    <div class="am-account-name am-text-strong" style="font-size:15px;font-weight:700;">${STATE.userInfo.nickname || '网易云音乐用户'}</div>
                    <div class="am-account-sub am-text-muted" style="font-size:11.5px;">UID: ${STATE.userInfo.userId} · 已支持直接收藏歌曲至网易云 APP 歌单</div>
                    <div style="display:flex;align-items:center;justify-content:center;gap:14px;margin-top:6px;flex-wrap:wrap;">
                        <button class="am-pill-btn is-ghost" id="am-goto-cloud-btn">我的云歌单</button>
                        <button class="am-pill-btn is-ghost" id="am-goto-daily-btn">每日推荐</button>
                        <button class="am-pill-btn is-ghost" id="am-logout-btn">退出</button>
                    </div>
                    <button class="am-pill-btn is-ghost" id="am-open-theme-btn" style="margin-top:2px;padding:0 10px;">${ICONS.palette}<span>外观与背景设置</span></button>
                    <div style="display:flex;align-items:center;justify-content:center;gap:14px;margin-top:2px;">
                        <button class="am-pill-btn is-ghost" id="am-export-data-btn" title="导出本地歌单、收藏与外观配置（不含登录信息）">${ICONS.download}<span>导出备份</span></button>
                        <button class="am-pill-btn is-ghost" id="am-import-data-btn" title="从 JSON 备份文件恢复歌单与外观配置">${ICONS.upload}<span>导入备份</span></button>
                    </div>
                    ${customApiHtml}
                </div>
            `;
            const openThemeBtn1 = $('#am-open-theme-btn');
            if (openThemeBtn1) openThemeBtn1.addEventListener('click', () => setAppTab('theme'));
            bindAccountBackupButtons();
            bindCustomApiCardEvents(box);
            $('#am-goto-cloud-btn').addEventListener('click', () => {
                STATE.cloudMode = 'user';
                shell.querySelectorAll('#am-cloud-mode-switch .am-src-btn').forEach((b) => {
                    b.classList.toggle('is-active', b.getAttribute('data-cmode') === 'user');
                });
                $('#am-uid-row').style.display = 'flex';
                setAppTab('library');
                setLibSubTab('cloud');
                loadCloudPlaylists(STATE.userInfo.userId);
            });
            $('#am-goto-daily-btn').addEventListener('click', () => {
                STATE.cloudMode = 'daily';
                shell.querySelectorAll('#am-cloud-mode-switch .am-src-btn').forEach((b) => {
                    b.classList.toggle('is-active', b.getAttribute('data-cmode') === 'daily');
                });
                $('#am-uid-row').style.display = 'none';
                setAppTab('library');
                setLibSubTab('cloud');
                loadDailyRecommendations();
            });
            $('#am-logout-btn').addEventListener('click', async () => {
                try { await neteaseApiFetch('/logout'); } catch (e) {}
                STATE.userCookie = '';
                STATE.userInfo = null;
                STATE.userCloudPlaylistsCache = [];
                STATE.subArtistsCache = [];
                STATE.subArtistIds = new Set();
                STATE.subArtistsLoaded = false;
                try {
                    targetWin.localStorage.removeItem(CONFIG.STORAGE_KEYS.COOKIE);
                    targetWin.localStorage.removeItem(CONFIG.STORAGE_KEYS.USER);
                } catch (e) {}
                showToast('已退出网易云登录');
                initAccountModule();
            });
        } else {
            box.innerHTML = `
                <div class="am-account-card" style="height:auto;min-height:100%;padding:14px 10px 24px;gap:10px;justify-content:flex-start;">
                    <div class="am-account-name am-text-strong" style="font-size:13px;font-weight:700;">使用网易云音乐 APP 扫码登录</div>
                    <div class="am-qr-box">
                        <img id="am-qr-img" alt="正在加载二维码...">
                    </div>
                    <div id="am-qr-status" class="am-account-sub am-text-muted" style="font-size:11.5px;">正在获取登录二维码...</div>
                    <div style="display:flex;align-items:center;justify-content:center;gap:14px;margin-top:2px;">
                        <button type="button" class="am-pill-btn is-ghost" id="am-qr-reload-btn" style="height:26px;font-size:11.5px;">刷新二维码</button>
                    </div>
                    <div style="display:flex;align-items:center;justify-content:center;gap:14px;margin-top:2px;flex-wrap:wrap;">
                        <button type="button" class="am-pill-btn is-ghost" id="am-open-theme-btn" style="height:26px;font-size:11.5px;">${ICONS.palette}<span>外观与背景</span></button>
                        <button type="button" class="am-pill-btn is-ghost" id="am-export-data-btn" style="height:26px;font-size:11.5px;" title="导出本地歌单、收藏与外观配置（不含登录信息）">${ICONS.download}<span>导出备份</span></button>
                        <button type="button" class="am-pill-btn is-ghost" id="am-import-data-btn" style="height:26px;font-size:11.5px;" title="从 JSON 备份文件恢复歌单与外观配置">${ICONS.upload}<span>导入备份</span></button>
                    </div>
                    ${customApiHtml}
                </div>
            `;
            const openThemeBtn2 = $('#am-open-theme-btn');
            if (openThemeBtn2) openThemeBtn2.addEventListener('click', () => setAppTab('theme'));
            bindAccountBackupButtons();
            bindCustomApiCardEvents(box);
            const reloadBtn = $('#am-qr-reload-btn');
            if (reloadBtn) reloadBtn.addEventListener('click', startQrLoginFlow);
            startQrLoginFlow();
        }
    }

    async function startQrLoginFlow() {
        if (STATE.qrTimer) clearInterval(STATE.qrTimer);
        const qrImgEl = $('#am-qr-img');
        const statusEl = $('#am-qr-status');
        if (!qrImgEl || !statusEl) return;

        try {
            statusEl.textContent = '正在获取二维码密钥...';
            const keyRes = await neteaseApiFetch('/login/qr/key');
            const unikey = keyRes?.data?.unikey;
            if (!unikey) throw new Error('未能获取 unikey');

            const createRes = await neteaseApiFetch(`/login/qr/create?key=${unikey}&qrimg=true`);
            const qrimg = createRes?.data?.qrimg;
            if (!qrimg) throw new Error('未能生成二维码图片');

            qrImgEl.src = qrimg;
            statusEl.textContent = '请打开网易云音乐 APP 扫码授权';

            STATE.qrTimer = setInterval(async () => {
                try {
                    const checkRes = await neteaseApiFetch(`/login/qr/check?key=${unikey}`);
                    if (!checkRes) return;
                    if (checkRes.code === 800) {
                        statusEl.textContent = '二维码已过期，请点击下方按钮刷新';
                        clearInterval(STATE.qrTimer);
                    } else if (checkRes.code === 802) {
                        statusEl.textContent = '扫码成功！请在手机上点击确认授权...';
                    } else if (checkRes.code === 803) {
                        clearInterval(STATE.qrTimer);
                        statusEl.textContent = '登录成功！正在同步账户歌单...';
                        STATE.userCookie = checkRes.cookie || checkRes.data?.cookie || '';
                        try {
                            targetWin.localStorage.setItem(CONFIG.STORAGE_KEYS.COOKIE, STATE.userCookie);
                        } catch (e) {}
                        await fetchNeteaseUserProfile();
                        initAccountModule();
                        if (STATE.userInfo && STATE.userInfo.userId) {
                            loadCloudPlaylists(STATE.userInfo.userId);
                        }
                        showToast('网易云音乐登录成功！');
                    }
                } catch (e) {}
            }, 3000);
            targetWin.__appleIslandQrTimer = STATE.qrTimer;
        } catch (err) {
            statusEl.textContent = '获取二维码失败，也可在「云端与日推」输入 UID 或查看推荐歌单';
        }
    }

    async function fetchNeteaseUserProfile() {
        try {
            const accRes = await neteaseApiFetch('/user/account');
            const uid = accRes?.account?.id || accRes?.profile?.userId;
            if (uid) {
                const detailRes = await neteaseApiFetch(`/user/detail?uid=${uid}`);
                STATE.userInfo = {
                    userId: uid,
                    nickname: detailRes?.profile?.nickname || accRes?.profile?.nickname || '网易云用户',
                    avatarUrl: detailRes?.profile?.avatarUrl || accRes?.profile?.avatarUrl || ''
                };
                try {
                    targetWin.localStorage.setItem(CONFIG.STORAGE_KEYS.USER, JSON.stringify(STATE.userInfo));
                } catch (e) {}
            }
        } catch (e) {}
    }

    $('#am-cloud-refresh-btn').addEventListener('click', () => {
        STATE.onlinePlaylistTracksCache.clear();
        if (STATE.cloudMode === 'daily') {
            loadDailyRecommendations();
        } else if (STATE.cloudMode === 'artists') {
            STATE.subArtistsLoaded = false;
            loadSubscribedArtistsList(true);
        } else {
            const manualUid = $('#am-uid-input')?.value.trim();
            const targetUid = manualUid || STATE.userInfo?.userId;
            loadCloudPlaylists(targetUid);
        }
    });
    $('#am-uid-fetch-btn').addEventListener('click', () => {
        const uid = $('#am-uid-input')?.value.trim();
        if (!uid) {
            showToast('请输入网易云用户 UID');
            return;
        }
        shell.classList.remove('is-input-focused');
        loadCloudPlaylists(uid);
    });

    // 20. 酒馆助手脚本按钮注册
    try {
        if (typeof appendInexistentScriptButtons === 'function') {
            appendInexistentScriptButtons([{ name: MENU_BTN_NAME, visible: true }]);
        }
        if (typeof eventOn === 'function' && typeof getButtonEvent === 'function') {
            eventOn(getButtonEvent(MENU_BTN_NAME), () => {
                STATE.visible = !STATE.visible;
                saveVisibleState();
                shell.classList.toggle('force-hide', !STATE.visible);
                if (!STATE.visible) backdrop.classList.remove('is-active');
                syncFloatingLyricsVisibility();
            });
        }
    } catch (e) {}

    // 19-B. 外观与背景自定义渲染引擎（默认毛玻璃 / 自定义图片多参数调节 / 纯色背景 / 歌词与文字配色）
    function hexToRgba(hex, alpha) {
        let c = String(hex || '#FFFFFF').trim().replace('#', '');
        if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
        if (!/^[0-9a-fA-F]{6}$/.test(c)) c = 'FFFFFF';
        const r = parseInt(c.slice(0, 2), 16);
        const g = parseInt(c.slice(2, 4), 16);
        const b = parseInt(c.slice(4, 6), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    function applyThemeAppearance() {
        const t = STATE.theme || DEFAULT_THEME;
        const opacityRatio = Math.max(0.1, Math.min(1, (Number(t.opacity) || 76) / 100));
        const brightRatio = Math.max(0.2, Math.min(1.8, (Number(t.brightness) || 100) / 100));
        const blurPx = Math.max(0, Math.min(50, Number(t.blur) ?? 38));
        const scaleRatio = Math.max(0.6, Math.min(2.5, (Number(t.scale) || 100) / 100));
        const posX = Math.max(0, Math.min(100, Number(t.posX) ?? 50));
        const posY = Math.max(0, Math.min(100, Number(t.posY) ?? 50));
        const feather = Math.max(0, Math.min(100, Number(t.feather) || 0));
        const overlayOp = Math.max(0, Math.min(0.85, (Number(t.overlayOpacity) ?? 18) / 100));
        const overlayHex = t.overlayColor || '#000000';

        // 全局自定义 UI 配色（文字、图标、进度条、波形、按钮等全量联动）
        const uiHex = t.uiColor || (t.textTheme === 'dark' ? '#2C2C30' : '#F7F7F9');
        const isDarkText = !isLightHexColor(uiHex);
        shell.classList.toggle('is-light-bg', isDarkText);

        shell.style.setProperty('--am-ui-color', uiHex);
        shell.style.setProperty('--am-ui-strong', hexToRgba(uiHex, 0.9));
        shell.style.setProperty('--am-ui-muted', hexToRgba(uiHex, 0.64));
        shell.style.setProperty('--am-ui-subtle', hexToRgba(uiHex, 0.45));
        shell.style.setProperty('--am-ui-border', hexToRgba(uiHex, 0.16));
        shell.style.setProperty('--am-ui-border-soft', hexToRgba(uiHex, 0.09));
        shell.style.setProperty('--am-ui-surface', hexToRgba(uiHex, 0.11));
        shell.style.setProperty('--am-ui-surface-hover', hexToRgba(uiHex, 0.21));
        shell.style.setProperty('--am-ui-track', hexToRgba(uiHex, 0.22));
        shell.style.setProperty('--am-ui-handle', hexToRgba(uiHex, 0.42));

        // 歌词字体颜色变量（高亮 / 译文 / 未高亮 / 滚动浏览）
        const lHex = t.lyricColor || uiHex;
        shell.style.setProperty('--am-lyric-active', lHex);
        shell.style.setProperty('--am-lyric-trans-active', hexToRgba(lHex, 0.82));
        shell.style.setProperty('--am-lyric-idle', hexToRgba(lHex, 0.36));
        shell.style.setProperty('--am-lyric-trans-idle', hexToRgba(lHex, 0.28));
        shell.style.setProperty('--am-lyric-scroll', hexToRgba(lHex, 0.7));
        shell.style.setProperty('--am-lyric-trans-scroll', hexToRgba(lHex, 0.54));
        if (floatLyricsEl) {
            const flHex = t.floatLyricColor || lHex;
            const flSize = Math.max(12, Math.min(26, Number(t.floatLyricSize) || 16));
            const shHex = t.floatLyricShadowColor || '#000000';
            const shOp = Math.max(0, Math.min(100, Number(t.floatLyricShadowOpacity ?? 18)));
            const shBlur = Math.max(0, Math.min(14, Number(t.floatLyricShadowBlur ?? 3)));
            const shCss = shOp <= 0
                ? 'none'
                : `0 1px ${shBlur}px ${hexToRgba(shHex, +(shOp / 100).toFixed(2))}`;
            floatLyricsEl.style.setProperty('--am-float-lrc-color', flHex);
            floatLyricsEl.style.setProperty('--am-float-lrc-trans', hexToRgba(flHex, 0.84));
            floatLyricsEl.style.setProperty('--am-float-lrc-size', `${flSize}px`);
            floatLyricsEl.style.setProperty('--am-float-lrc-shadow', shCss);
            floatLyricsEl.style.setProperty('--am-float-ui-color', '#F7F7F9');
            floatLyricsEl.style.setProperty('--am-float-ui-muted', 'rgba(247, 247, 249, 0.72)');
            floatLyricsEl.style.setProperty('--am-float-ui-border', 'rgba(255, 255, 255, 0.18)');
            floatLyricsEl.style.setProperty('--am-float-ui-surface', 'rgba(255, 255, 255, 0.14)');
            floatLyricsEl.classList.toggle('is-dark-text', !isLightHexColor(flHex));
            floatLyricsEl.classList.remove('is-light-panel');
            floatLyricsEl.querySelectorAll('#am-fl-color-dots .am-color-dot').forEach((d) => {
                d.classList.toggle('is-active', (d.getAttribute('data-flcolor') || '').toUpperCase() === flHex.toUpperCase());
            });
        }
        if (colorModalWrap) {
            colorModalWrap.classList.remove('is-light-modal');
        }
        syncFloatingLyricsVisibility();

        shell.classList.toggle('is-solid-mode', t.mode === 'solid');

        // 毛玻璃背景模糊应用在主外壳上（当模糊为 0 或纯色完全不透明时彻底关闭，避免 WebView 边缘采样抖动与多余 GPU 开销）
        const disableBackdrop = blurPx <= 0 || (t.mode === 'solid' && opacityRatio >= 0.99);
        const backdropVal = disableBackdrop ? 'none' : `blur(${blurPx}px) saturate(185%)`;
        shell.style.backdropFilter = backdropVal;
        shell.style.webkitBackdropFilter = backdropVal;

        // 独立背景遮罩层（0% 即完全关闭无遮罩，可自由调颜色与浓度）
        if (elBgOverlay) {
            if (overlayOp <= 0) {
                elBgOverlay.style.display = 'none';
            } else {
                elBgOverlay.style.display = 'block';
                elBgOverlay.style.backgroundColor = overlayHex;
                elBgOverlay.style.opacity = String(overlayOp.toFixed(2));
            }
        }

        if (t.mode === 'image' && t.imageData) {
            elAmbient.style.display = 'none';
            elCustomBgLayer.style.display = 'block';
            elCustomBgLayer.style.backgroundColor = 'transparent';
            elCustomBgLayer.style.opacity = '1';
            elCustomBgLayer.style.filter = 'none';

            // 自定义图片模式下外层底色保持透明（不再强行压一层灰黑底，由「遮罩浓度/颜色」全权掌控）
            shell.style.backgroundColor = 'transparent';

            if (elCustomBgImg.getAttribute('src') !== t.imageData) {
                elCustomBgImg.src = t.imageData;
            }
            elCustomBgImg.style.display = 'block';
            elCustomBgImg.style.objectPosition = `${posX}% ${posY}%`;
            elCustomBgImg.style.transform = `scale(${scaleRatio.toFixed(2)})`;
            const imgBlurNum = Number((blurPx * 0.32).toFixed(1));
            const needsImgFilter = imgBlurNum > 0 || Math.abs(brightRatio - 1) >= 0.005;
            elCustomBgImg.style.filter = needsImgFilter
                ? `brightness(${brightRatio.toFixed(2)}) blur(${imgBlurNum.toFixed(1)}px)`
                : 'none';
            elCustomBgImg.style.opacity = String(opacityRatio.toFixed(2));

            if (feather > 0) {
                const solidStop = Math.max(12, Math.round(100 - feather * 0.85));
                const maskStr = `radial-gradient(ellipse at ${posX}% ${posY}%, #000 ${solidStop}%, transparent 100%)`;
                elCustomBgImg.style.maskImage = maskStr;
                elCustomBgImg.style.webkitMaskImage = maskStr;
            } else {
                elCustomBgImg.style.maskImage = 'none';
                elCustomBgImg.style.webkitMaskImage = 'none';
            }
        } else if (t.mode === 'solid') {
            elAmbient.style.display = 'none';
            elCustomBgImg.style.display = 'none';
            const solidHex = t.solidColor || '#1C1C20';
            if (Math.abs(brightRatio - 1) < 0.005) {
                // 默认 100% 亮度时直接把纯色画在主外壳上，不叠独立滤镜子层，彻底杜绝纯色模式边框闪烁
                elCustomBgLayer.style.display = 'none';
                elCustomBgLayer.style.filter = 'none';
                shell.style.backgroundColor = hexToRgba(solidHex, Number(opacityRatio.toFixed(2)));
            } else {
                elCustomBgLayer.style.display = 'block';
                elCustomBgLayer.style.backgroundColor = solidHex;
                elCustomBgLayer.style.opacity = String(opacityRatio.toFixed(2));
                elCustomBgLayer.style.filter = `brightness(${brightRatio.toFixed(2)})`;
                shell.style.backgroundColor = 'transparent';
            }
        } else {
            // 默认苹果原生封面流光毛玻璃
            elCustomBgLayer.style.display = 'none';
            elCustomBgImg.style.display = 'none';
            elAmbient.style.display = 'block';
            shell.style.backgroundColor = isDarkText
                ? `rgba(245, 245, 248, ${opacityRatio.toFixed(2)})`
                : `rgba(28, 28, 32, ${opacityRatio.toFixed(2)})`;
            const ambBright = (0.64 * brightRatio).toFixed(2);
            const ambBlur = Math.max(12, blurPx + 6);
            elAmbient.style.filter = `blur(${ambBlur}px) saturate(175%) brightness(${ambBright})`;
            elAmbient.style.opacity = String(Math.min(0.95, opacityRatio * 0.92).toFixed(2));
        }
    }

    function syncThemeControlsUI() {
        const t = STATE.theme || DEFAULT_THEME;
        shell.querySelectorAll('#am-bg-mode-switch .am-src-btn').forEach((b) => {
            b.classList.toggle('is-active', b.getAttribute('data-bgmode') === t.mode);
        });
        const imgPanel = $('#am-theme-image-panel');
        const solidPanel = $('#am-theme-solid-panel');
        if (imgPanel) imgPanel.style.display = t.mode === 'image' ? 'flex' : 'none';
        if (solidPanel) solidPanel.style.display = t.mode === 'solid' ? 'flex' : 'none';

        const bindVal = (slId, valId, num, suffix) => {
            const sl = $(slId);
            const vl = $(valId);
            if (sl) sl.value = String(num);
            if (vl) vl.textContent = `${num}${suffix}`;
        };
        bindVal('#am-sl-scale', '#am-val-scale', t.scale, '%');
        bindVal('#am-sl-posx', '#am-val-posx', t.posX, '%');
        bindVal('#am-sl-posy', '#am-val-posy', t.posY, '%');
        bindVal('#am-sl-feather', '#am-val-feather', t.feather, '%');
        bindVal('#am-sl-brightness', '#am-val-brightness', t.brightness, '%');
        bindVal('#am-sl-blur', '#am-val-blur', t.blur, 'px');
        bindVal('#am-sl-opacity', '#am-val-opacity', t.opacity, '%');
        bindVal('#am-sl-overlay-op', '#am-val-overlay-op', t.overlayOpacity ?? 18, '%');

        shell.querySelectorAll('#am-solid-dots .am-color-dot').forEach((d) => {
            d.classList.toggle('is-active', (d.getAttribute('data-color') || '').toUpperCase() === (t.solidColor || '').toUpperCase());
        });
        shell.querySelectorAll('#am-overlay-dots .am-color-dot').forEach((d) => {
            d.classList.toggle('is-active', (d.getAttribute('data-ocolor') || '').toUpperCase() === (t.overlayColor || '#000000').toUpperCase());
        });
        shell.querySelectorAll('#am-ui-dots .am-color-dot').forEach((d) => {
            d.classList.toggle('is-active', (d.getAttribute('data-ucolor') || '').toUpperCase() === (t.uiColor || '#F7F7F9').toUpperCase());
        });
        shell.querySelectorAll('#am-float-lrc-switch .am-src-btn').forEach((b) => {
            const isOn = Boolean(t.floatingLyrics);
            b.classList.toggle('is-active', (b.getAttribute('data-flrc') === 'on') === isOn);
        });
        shell.querySelectorAll('#am-lyric-dots .am-color-dot').forEach((d) => {
            d.classList.toggle('is-active', (d.getAttribute('data-lcolor') || '').toUpperCase() === (t.lyricColor || '').toUpperCase());
        });
    }

    function compressImageFileToDataUrl(file, maxDim = 1080, quality = 0.82) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                const img = new targetWin.Image();
                img.onload = () => {
                    let w = img.naturalWidth || img.width;
                    let h = img.naturalHeight || img.height;
                    if (w > maxDim || h > maxDim) {
                        const ratio = Math.min(maxDim / w, maxDim / h);
                        w = Math.round(w * ratio);
                        h = Math.round(h * ratio);
                    }
                    const canvas = targetDoc.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);
                    try {
                        resolve(canvas.toDataURL('image/jpeg', quality));
                    } catch (e) {
                        resolve(reader.result);
                    }
                };
                img.onerror = () => resolve(reader.result);
                img.src = reader.result;
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    // 自制毛玻璃调色盘逻辑（支持 HSV 拖拽选色 + 直接输入 #RRGGBB 或 rgb(r,g,b)，绝不自动弹出输入法）
    const cpModal = $('#am-color-modal');
    const cpTitle = $('#am-cp-title');
    const cpSvBox = $('#am-cp-sv-box');
    const cpSvCursor = $('#am-cp-sv-cursor');
    const cpSwatch = $('#am-cp-swatch');
    const cpHue = $('#am-cp-hue');
    const cpCodeInput = $('#am-cp-code-input');
    const cpApplyBtn = $('#am-cp-apply-btn');
    const cpCloseBtn = $('#am-cp-close-btn');

    let cpState = { h: 0, s: 0, v: 1, onApply: null };

    function hsvToHex(h, s, v) {
        const c = v * s;
        const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
        const m = v - c;
        let r = 0, g = 0, b = 0;
        if (h < 60) { r = c; g = x; b = 0; }
        else if (h < 120) { r = x; g = c; b = 0; }
        else if (h < 180) { r = 0; g = c; b = x; }
        else if (h < 240) { r = 0; g = x; b = c; }
        else if (h < 300) { r = x; g = 0; b = c; }
        else { r = c; g = 0; b = x; }
        const toHex = (n) => Math.round((n + m) * 255).toString(16).padStart(2, '0').toUpperCase();
        return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    }

    function hexToHsv(hex) {
        let c = String(hex || '#FFFFFF').trim().replace('#', '');
        if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
        if (!/^[0-9a-fA-F]{6}$/.test(c)) c = 'FFFFFF';
        const r = parseInt(c.slice(0, 2), 16) / 255;
        const g = parseInt(c.slice(2, 4), 16) / 255;
        const b = parseInt(c.slice(4, 6), 16) / 255;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const d = max - min;
        let h = 0;
        if (d !== 0) {
            if (max === r) h = 60 * (((g - b) / d) % 6);
            else if (max === g) h = 60 * ((b - r) / d + 2);
            else h = 60 * ((r - g) / d + 4);
        }
        if (h < 0) h += 360;
        const s = max === 0 ? 0 : d / max;
        const v = max;
        return { h: Math.round(h), s, v };
    }

    // 解析用户输入的 #RRGGBB / #RGB / rgb(r, g, b) / r,g,b 色号
    function parseUserColorCode(rawStr) {
        const s = String(rawStr || '').trim();
        if (!s) return null;
        const hexMatch = s.match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
        if (hexMatch) {
            let h = hexMatch[1];
            if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
            return '#' + h.toUpperCase();
        }
        const rgbMatch = s.match(/^(?:rgba?\s*\(\s*)?(\d{1,3})\s*[,，\s]\s*(\d{1,3})\s*[,，\s]\s*(\d{1,3})(?:\s*[,，\/]\s*[\d.]+%?)?\s*\)?$/i);
        if (rgbMatch) {
            const clamp = (n) => Math.max(0, Math.min(255, parseInt(n, 10)));
            const toHex = (n) => clamp(n).toString(16).padStart(2, '0').toUpperCase();
            return `#${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`;
        }
        return null;
    }

    function updateColorPickerVisuals(updateInputText = true) {
        const hex = hsvToHex(cpState.h, cpState.s, cpState.v);
        cpSvBox.style.background = `hsl(${cpState.h}, 100%, 50%)`;
        cpSvCursor.style.left = `${(cpState.s * 100).toFixed(1)}%`;
        cpSvCursor.style.top = `${((1 - cpState.v) * 100).toFixed(1)}%`;
        cpHue.value = String(cpState.h);
        cpSwatch.style.background = hex;
        if (updateInputText && cpCodeInput) {
            cpCodeInput.value = hex;
        }
        if (typeof cpState.onApply === 'function') {
            cpState.onApply(hex, false);
        }
    }

    const cpFloatTabs = $('#am-cp-float-tabs');
    const cpShadowExtra = $('#am-cp-shadow-extra');
    const cpShadowOpSl = $('#am-cp-shadow-op');
    const cpShadowOpVal = $('#am-cp-shadow-op-val');
    const cpShadowBlurSl = $('#am-cp-shadow-blur');
    const cpShadowBlurVal = $('#am-cp-shadow-blur-val');
    let cpFloatTarget = 'text'; // 'text' | 'shadow'

    function loadHexIntoColorPicker(hexStr) {
        const parsed = parseUserColorCode(hexStr) || '#FFFFFF';
        const hsv = hexToHsv(parsed);
        cpState.h = hsv.h;
        cpState.s = hsv.s;
        cpState.v = hsv.v;
        updateColorPickerVisuals(true);
    }

    if (cpFloatTabs) {
        cpFloatTabs.querySelectorAll('[data-cptarget]').forEach((btn) => {
            btn.addEventListener('click', () => {
                cpFloatTarget = btn.getAttribute('data-cptarget') || 'text';
                cpFloatTabs.querySelectorAll('[data-cptarget]').forEach((b) => {
                    b.classList.toggle('is-active', b.getAttribute('data-cptarget') === cpFloatTarget);
                });
                const curHex = cpFloatTarget === 'shadow'
                    ? (STATE.theme.floatLyricShadowColor || '#000000')
                    : (STATE.theme.floatLyricColor || STATE.theme.lyricColor || '#F7F7F9');
                loadHexIntoColorPicker(curHex);
            });
        });
    }
    if (cpShadowOpSl) {
        cpShadowOpSl.addEventListener('input', () => {
            const v = parseInt(cpShadowOpSl.value, 10) || 0;
            STATE.theme.floatLyricShadowOpacity = v;
            if (cpShadowOpVal) cpShadowOpVal.textContent = v === 0 ? '关闭' : `${v}%`;
            applyThemeAppearance();
        });
        cpShadowOpSl.addEventListener('change', () => saveThemeConfig());
    }
    if (cpShadowBlurSl) {
        cpShadowBlurSl.addEventListener('input', () => {
            const v = parseInt(cpShadowBlurSl.value, 10) || 0;
            STATE.theme.floatLyricShadowBlur = v;
            if (cpShadowBlurVal) cpShadowBlurVal.textContent = `${v}px`;
            applyThemeAppearance();
        });
        cpShadowBlurSl.addEventListener('change', () => saveThemeConfig());
    }

    function openCustomColorModal(titleText, initialHex, onApplyCb, options = {}) {
        // 先确保页面上没有任何输入框处于聚焦状态，防止输入法意外弹起
        try {
            if (shadow.activeElement && typeof shadow.activeElement.blur === 'function') {
                shadow.activeElement.blur();
            }
        } catch (e) {}
        shell.classList.remove('is-input-focused');

        const isFloatMode = Boolean(options && options.floatLyricShadowMode);
        cpFloatTarget = 'text';
        if (cpFloatTabs) {
            cpFloatTabs.style.display = isFloatMode ? 'flex' : 'none';
            cpFloatTabs.querySelectorAll('[data-cptarget]').forEach((b) => {
                b.classList.toggle('is-active', b.getAttribute('data-cptarget') === 'text');
            });
        }
        if (cpShadowExtra) {
            cpShadowExtra.style.display = isFloatMode ? 'flex' : 'none';
            if (isFloatMode) {
                const curOp = Math.max(0, Math.min(100, Number(STATE.theme.floatLyricShadowOpacity ?? 18)));
                const curBlur = Math.max(0, Math.min(14, Number(STATE.theme.floatLyricShadowBlur ?? 3)));
                if (cpShadowOpSl) cpShadowOpSl.value = String(curOp);
                if (cpShadowOpVal) cpShadowOpVal.textContent = curOp === 0 ? '关闭' : `${curOp}%`;
                if (cpShadowBlurSl) cpShadowBlurSl.value = String(curBlur);
                if (cpShadowBlurVal) cpShadowBlurVal.textContent = `${curBlur}px`;
            }
        }

        const parsed = parseUserColorCode(initialHex) || '#FFFFFF';
        const hsv = hexToHsv(parsed);
        cpState = { h: hsv.h, s: hsv.s, v: hsv.v, onApply: onApplyCb };
        if (cpTitle) cpTitle.innerHTML = `${ICONS.palette}<span>${titleText}</span>`;
        cpModal.classList.add('is-open');
        updateColorPickerVisuals(true);
    }

    function closeCustomColorModal() {
        try {
            if (cpCodeInput) cpCodeInput.blur();
        } catch (e) {}
        shell.classList.remove('is-input-focused');
        cpModal.classList.remove('is-open');
        saveThemeConfig();
    }

    let isDraggingSv = false;
    function handleSvPointer(clientX, clientY) {
        const rect = cpSvBox.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
        cpState.s = s;
        cpState.v = v;
        updateColorPickerVisuals(true);
    }
    cpSvBox.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        isDraggingSv = true;
        cpSvBox.setPointerCapture(e.pointerId);
        handleSvPointer(e.clientX, e.clientY);
    });
    cpSvBox.addEventListener('pointermove', (e) => {
        if (!isDraggingSv) return;
        handleSvPointer(e.clientX, e.clientY);
    });
    cpSvBox.addEventListener('pointerup', () => {
        if (!isDraggingSv) return;
        isDraggingSv = false;
        saveThemeConfig();
    });
    cpSvBox.addEventListener('pointercancel', () => { isDraggingSv = false; });

    cpHue.addEventListener('input', () => {
        cpState.h = parseInt(cpHue.value, 10) || 0;
        updateColorPickerVisuals(true);
    });
    cpHue.addEventListener('change', () => saveThemeConfig());

    cpCodeInput.addEventListener('input', () => {
        const parsed = parseUserColorCode(cpCodeInput.value);
        if (parsed) {
            const hsv = hexToHsv(parsed);
            cpState.h = hsv.h;
            cpState.s = hsv.s;
            cpState.v = hsv.v;
            updateColorPickerVisuals(false);
        }
    });
    cpApplyBtn.addEventListener('click', () => {
        const parsed = parseUserColorCode(cpCodeInput.value);
        if (parsed) {
            const hsv = hexToHsv(parsed);
            cpState.h = hsv.h;
            cpState.s = hsv.s;
            cpState.v = hsv.v;
            updateColorPickerVisuals(true);
            if (typeof cpState.onApply === 'function') cpState.onApply(parsed, true);
            closeCustomColorModal();
        } else {
            showToast('请输入有效色号，如 #FA233B 或 rgb(250,35,59)');
        }
    });
    cpCloseBtn.addEventListener('click', closeCustomColorModal);
    cpModal.addEventListener('click', (e) => {
        if (e.target === cpModal) closeCustomColorModal();
    });

    // 绑定外观设置面板交互事件
    $('#am-theme-close-btn').addEventListener('click', () => setAppTab('account'));
    $('#am-theme-reset-btn').addEventListener('click', () => {
        STATE.theme = { ...DEFAULT_THEME };
        saveThemeConfig();
        applyThemeAppearance();
        syncThemeControlsUI();
        showToast('已恢复默认苹果毛玻璃外观');
    });

    shell.querySelectorAll('#am-bg-mode-switch .am-src-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            STATE.theme.mode = btn.getAttribute('data-bgmode') || 'ambient';
            if (STATE.theme.mode === 'image' && STATE.theme.blur === 38) {
                STATE.theme.blur = 0;
            }
            if (STATE.theme.mode === 'solid') {
                if (STATE.theme.overlayOpacity === 18) STATE.theme.overlayOpacity = 0;
                if (STATE.theme.blur === 38) STATE.theme.blur = 0;
            }
            saveThemeConfig();
            applyThemeAppearance();
            syncThemeControlsUI();
        });
    });

    $('#am-bg-upload-btn').addEventListener('click', () => {
        const fi = $('#am-bg-file-input');
        if (fi) fi.click();
    });
    $('#am-bg-file-input').addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        showToast('正在处理背景图片...');
        try {
            const dataUrl = await compressImageFileToDataUrl(file);
            STATE.theme.imageData = dataUrl;
            STATE.theme.mode = 'image';
            if (STATE.theme.blur === 38) STATE.theme.blur = 0;
            const savedOk = saveThemeConfig();
            applyThemeAppearance();
            syncThemeControlsUI();
            showToast(savedOk ? '背景图片已应用并保存' : '图片已应用（体积较大，刷新后需重选）');
        } catch (err) {
            showToast('图片读取失败，请更换其他图片');
        }
        e.target.value = '';
    });

    $('#am-bg-clear-img-btn').addEventListener('click', () => {
        STATE.theme.imageData = '';
        saveThemeConfig();
        applyThemeAppearance();
        showToast('已清除自定义背景图片');
    });

    $('#am-bg-url-apply-btn').addEventListener('click', () => {
        const inp = $('#am-bg-url-input');
        const url = (inp?.value || '').trim();
        if (!/^https?:\/\//i.test(url)) {
            showToast('请输入有效的图片网址（http/https）');
            return;
        }
        STATE.theme.imageData = url;
        STATE.theme.mode = 'image';
        if (STATE.theme.blur === 38) STATE.theme.blur = 0;
        inp.value = '';
        shell.classList.remove('is-input-focused');
        saveThemeConfig();
        applyThemeAppearance();
        syncThemeControlsUI();
        showToast('网络背景图片已应用');
    });

    const sliderBindings = [
        ['#am-sl-scale', '#am-val-scale', 'scale', '%'],
        ['#am-sl-posx', '#am-val-posx', 'posX', '%'],
        ['#am-sl-posy', '#am-val-posy', 'posY', '%'],
        ['#am-sl-feather', '#am-val-feather', 'feather', '%'],
        ['#am-sl-brightness', '#am-val-brightness', 'brightness', '%'],
        ['#am-sl-blur', '#am-val-blur', 'blur', 'px'],
        ['#am-sl-opacity', '#am-val-opacity', 'opacity', '%'],
        ['#am-sl-overlay-op', '#am-val-overlay-op', 'overlayOpacity', '%']
    ];
    sliderBindings.forEach(([slId, valId, key, suffix]) => {
        const sl = $(slId);
        const vl = $(valId);
        if (!sl) return;
        sl.addEventListener('input', () => {
            const num = parseInt(sl.value, 10);
            STATE.theme[key] = num;
            if (vl) vl.textContent = `${num}${suffix}`;
            applyThemeAppearance();
        });
        sl.addEventListener('change', () => {
            saveThemeConfig();
        });
    });

    function isLightHexColor(hex) {
        let c = String(hex || '').replace('#', '');
        if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
        if (!/^[0-9a-fA-F]{6}$/.test(c)) return false;
        const r = parseInt(c.slice(0, 2), 16);
        const g = parseInt(c.slice(2, 4), 16);
        const b = parseInt(c.slice(4, 6), 16);
        return (r * 0.299 + g * 0.587 + b * 0.114) > 165;
    }

    function applySolidColorPick(hexColor, shouldSave = true) {
        STATE.theme.solidColor = hexColor;
        STATE.theme.mode = 'solid';
        if (STATE.theme.blur === 38) STATE.theme.blur = 0;
        const light = isLightHexColor(hexColor);
        STATE.theme.textTheme = light ? 'dark' : 'light';
        const curUi = (STATE.theme.uiColor || '#F7F7F9').toUpperCase();
        const curLyric = (STATE.theme.lyricColor || '#F7F7F9').toUpperCase();
        const isDefaultLight = (c) => c === '#FFFFFF' || c === '#F7F7F9';
        const isDefaultDark = (c) => c === '#1C1C1E' || c === '#2C2C30';
        if (light && isDefaultLight(curUi)) {
            STATE.theme.uiColor = '#2C2C30';
        } else if (!light && isDefaultDark(curUi)) {
            STATE.theme.uiColor = '#F7F7F9';
        }
        if (light && isDefaultLight(curLyric)) {
            STATE.theme.lyricColor = '#2C2C30';
        } else if (!light && isDefaultDark(curLyric)) {
            STATE.theme.lyricColor = '#F7F7F9';
        }
        if (shouldSave) saveThemeConfig();
        applyThemeAppearance();
        syncThemeControlsUI();
    }

    shell.querySelectorAll('#am-solid-dots .am-color-dot').forEach((dot) => {
        dot.addEventListener('click', () => {
            applySolidColorPick(dot.getAttribute('data-color') || '#26282E', true);
        });
    });
    $('#am-solid-palette-btn').addEventListener('click', () => {
        openCustomColorModal('自定义纯色背景', STATE.theme.solidColor || '#26282E', (hex, finalSave) => {
            applySolidColorPick(hex, finalSave);
        });
    });

    shell.querySelectorAll('#am-overlay-dots .am-color-dot').forEach((dot) => {
        dot.addEventListener('click', () => {
            STATE.theme.overlayColor = dot.getAttribute('data-ocolor') || '#1E1E22';
            if ((STATE.theme.overlayOpacity || 0) === 0) STATE.theme.overlayOpacity = 20;
            saveThemeConfig();
            applyThemeAppearance();
            syncThemeControlsUI();
        });
    });
    $('#am-overlay-palette-btn').addEventListener('click', () => {
        openCustomColorModal('自定义背景遮罩颜色', STATE.theme.overlayColor || '#1E1E22', (hex, finalSave) => {
            STATE.theme.overlayColor = hex;
            if ((STATE.theme.overlayOpacity || 0) === 0) STATE.theme.overlayOpacity = 20;
            if (finalSave) saveThemeConfig();
            applyThemeAppearance();
            syncThemeControlsUI();
        });
    });

    function applyUiColorPick(hexColor, shouldSave = true) {
        STATE.theme.uiColor = hexColor;
        STATE.theme.textTheme = isLightHexColor(hexColor) ? 'light' : 'dark';
        if (shouldSave) saveThemeConfig();
        applyThemeAppearance();
        syncThemeControlsUI();
    }

    shell.querySelectorAll('#am-ui-dots .am-color-dot').forEach((dot) => {
        dot.addEventListener('click', () => {
            applyUiColorPick(dot.getAttribute('data-ucolor') || '#F7F7F9', true);
        });
    });
    $('#am-ui-palette-btn').addEventListener('click', () => {
        openCustomColorModal('自定义界面配色', STATE.theme.uiColor || '#F7F7F9', (hex, finalSave) => {
            applyUiColorPick(hex, finalSave);
        });
    });

    shell.querySelectorAll('#am-float-lrc-switch .am-src-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const enableFloat = btn.getAttribute('data-flrc') === 'on';
            STATE.theme.floatingLyrics = enableFloat;
            saveThemeConfig();
            applyThemeAppearance();
            syncThemeControlsUI();
            showToast(enableFloat ? '已开启悬浮歌词（收起播放器后将替代灵动岛显示）' : '已关闭悬浮歌词，恢复灵动岛显示');
        });
    });

    shell.querySelectorAll('#am-lyric-dots .am-color-dot').forEach((dot) => {
        dot.addEventListener('click', () => {
            STATE.theme.lyricColor = dot.getAttribute('data-lcolor') || '#FFFFFF';
            saveThemeConfig();
            applyThemeAppearance();
            syncThemeControlsUI();
        });
    });
    $('#am-lyric-palette-btn').addEventListener('click', () => {
        openCustomColorModal('自定义歌词字体颜色', STATE.theme.lyricColor || '#FFFFFF', (hex, finalSave) => {
            STATE.theme.lyricColor = hex;
            if (finalSave) saveThemeConfig();
            applyThemeAppearance();
            syncThemeControlsUI();
        });
    });


    // ==================== 智能原唱匹配（优先歌名+歌手：网易云原唱 -> QQ原唱 -> 兜底） ====================
    function normalizeMatchToken(str) {
        return String(str || '')
            .toLowerCase()
            .replace(/[\s　·•・\-_'"`’‘“”.,，。!！?？:：;；/\&＋+]/g, '');
    }

    function stripBracketSuffix(str) {
        return String(str || '')
            .replace(/[（(【\[《][^）)】\]》]*[）)】\]》]/g, '')
            .trim();
    }

    function scoreSongMatch(candTitle, candArtist, targetTitle, targetArtist) {
        const rawT = String(candTitle || '').trim();
        const rawA = String(candArtist || '').trim();
        const tgtT = String(targetTitle || '').trim();
        const tgtA = String(targetArtist || '').trim();

        const normCandT = normalizeMatchToken(rawT);
        const normCandCoreT = normalizeMatchToken(stripBracketSuffix(rawT));
        const normTgtT = normalizeMatchToken(tgtT);
        const normTgtCoreT = normalizeMatchToken(stripBracketSuffix(tgtT));

        const normCandA = normalizeMatchToken(rawA);
        const normTgtA = normalizeMatchToken(tgtA);

        let score = 0;
        let titleMatched = false;
        let artistMatched = false;

        // 1. 歌名匹配评分
        if (normTgtT) {
            if (normCandT === normTgtT || (normTgtCoreT && normCandCoreT === normTgtCoreT)) {
                score += 110;
                titleMatched = true;
            } else if (normCandT.includes(normTgtT) || (normTgtCoreT && normCandT.includes(normTgtCoreT))) {
                score += 65;
                titleMatched = true;
            } else if (normTgtT.includes(normCandCoreT) && normCandCoreT.length >= 2) {
                score += 35;
                titleMatched = true;
            } else {
                score -= 60;
            }
        }

        // 2. 翻唱 / 非原版噪声惩罚（除非目标歌名本身带这些词）
        const noisePattern = /(翻唱|原唱|cover|dj版|dj|remix|伴奏|纯音乐|消音|片段|完整版翻唱|加速|降调|吉他版|钢琴版|女生版|男生版|烟嗓|戏腔)/i;
        const candHasNoise = noisePattern.test(rawT);
        const tgtHasNoise = noisePattern.test(tgtT);
        if (candHasNoise && !tgtHasNoise) {
            score -= 140;
        }

        // 3. 歌手匹配评分（核心：防止无版权时误选翻唱歌手）
        if (normTgtA) {
            const tgtParts = tgtA
                .split(/[/,&、，\s]+/)
                .map((x) => normalizeMatchToken(x))
                .filter((x) => x.length >= 1);
            const hitArtist =
                (normCandA && (normCandA === normTgtA || normCandA.includes(normTgtA) || normTgtA.includes(normCandA))) ||
                tgtParts.some((part) => part.length >= 2 && normCandA.includes(part));
            if (hitArtist) {
                artistMatched = true;
                score += (normCandA === normTgtA ? 150 : 120);
            } else {
                artistMatched = false;
                score -= 160;
            }
        } else {
            artistMatched = !candHasNoise;
        }

        const isCleanOriginal = titleMatched && artistMatched && !(candHasNoise && !tgtHasNoise);
        return { score, titleMatched, artistMatched, isCleanOriginal };
    }

    // ==================== LINE小手机跨脚本点歌联动接口 ====================
    targetWin.__qianQueueState=()=>STATE.isPlayingOnlineQueue&&STATE.onlineQueue?.id==='qian_home'?STATE.onlineQueue.currentIndex:-1;
targetWin.__qianStartQueue=async (list,index)=>{
 if(!Array.isArray(list)||(list.length!==7&&list.length!==8)||!Number.isInteger(index)||!list[index])return false;
 const songs=list.map(t=>{
 if(!/^\d+$/.test(t.id))throw Error('歌曲编号错误');
 return {title:String(t.title),artist:String(t.artist),id:t.id,origNeteaseId:t.id,source:'netease',apiType:'netease',artists:[],cover:'',src:null,playlistName:'Turner · Between takes'}
 });
 STATE.prewarmedNextIndex=null;
 if(!STATE.visible){STATE.visible=true;shell.classList.remove('force-hide');saveVisibleState()}
 await playOnlinePlaylistTrack('qian_home','Turner · Between takes',songs,index);
 return true
};
targetWin.__appleIslandCloudSearch = async function(query){
 const keyword=String(query||'').trim().slice(0,120),lim=12,results=[];
 if(!keyword)return [];
 let got = 0;
                try {
                    const res = await neteaseApiFetch(`/cloudsearch?keywords=${encodeURIComponent(keyword)}&limit=${lim}`, false);
                    const songs = res?.result?.songs || [];
                    songs.forEach((s) => {
                        got++;
                        results.push({
                            title: s.name,
                            artist: (s.ar || []).map((a) => a.name).join(' / ') || '未知歌手',
                            artistId: s.ar && s.ar[0] && s.ar[0].id ? String(s.ar[0].id) : '',
                            artists: (s.ar || []).map((a) => ({ id: String(a.id || ''), name: a.name || '' })).filter((a) => a.name),
                            id: String(s.id),
                            origNeteaseId: String(s.id),
                            source: 'netease',
                            apiType: 'netease',
                            cover: s.al?.picUrl || '',
                            badge: '网易云'
                        });
                    });
                } catch (e) {}
                if (!got) {
                    const fbList = await searchNeteaseMultiFallback(keyword, lim).catch(() => []);
                    fbList.forEach((x) => results.push(x));
}
 return results.filter(r=>/^\d+$/.test(r.id)).map(r=>({song:r.title,artist:r.artist,id:r.id,cover:normalizeMediaUrl(r.cover)}))
};
targetWin.__appleIslandPlaySharedTrack = async function (trackInfo) {
        try {
            const title = String(trackInfo?.title || '').trim();
            const artist = String(trackInfo?.artist || '').trim();
            const kw = `${title} ${artist}`.trim();
            if (!kw) return false;

            // 1. 若灵动岛被隐藏则自动显形并持久化状态，切换到灵动岛展开态（若已在完整APP态则保持）
            if (!STATE.visible) {
                STATE.visible = true;
                saveVisibleState();
                shell.classList.remove('force-hide');
                syncFloatingLyricsVisibility();
            }
            if (STATE.view === 'mini') {
                setViewMode('island');
            }
            if(/^\d+$/.test(trackInfo.cloudId||'')){
 const id=String(trackInfo.cloudId);
 await playOnlinePlaylistTrack('line_phone_shared','手机分享音乐',[{title,artist,id,origNeteaseId:id,source:'netease',apiType:'netease',cover:normalizeMediaUrl(trackInfo.cover||''),src:null,artists:[],playlistName:'手机分享音乐'}],0);
 return true;
}
showToast(`正在灵动岛匹配原唱：${title || kw}...`);

            let bestNetease = null;
            let bestNeteaseEval = null;

            // 2. 优先检索网易云，按歌名 + 歌手严格校验是否为原唱
            try {
                const res = await neteaseApiFetch(`/cloudsearch?keywords=${encodeURIComponent(kw)}&limit=8`, false, 5000);
                const songs = Array.isArray(res?.result?.songs) ? res.result.songs : [];
                for (const s0 of songs) {
                    if (!s0 || !s0.id) continue;
                    const cTitle = s0.name || title;
                    const cArtist = (s0.ar || []).map((a) => a.name).join(' / ') || '未知歌手';
                    const ev = scoreSongMatch(cTitle, cArtist, title, artist);
                    if (!bestNeteaseEval || ev.score > bestNeteaseEval.score) {
                        bestNeteaseEval = ev;
                        bestNetease = {
                            title: cTitle,
                            artist: cArtist,
                            artistId: s0.ar && s0.ar[0] && s0.ar[0].id ? String(s0.ar[0].id) : '',
                            artists: (s0.ar || []).map((a) => ({ id: String(a.id || ''), name: a.name || '' })).filter((a) => a.name),
                            album: s0.al?.name || '',
                            id: String(s0.id),
                            origNeteaseId: String(s0.id),
                            source: 'netease',
                            apiType: 'netease',
                            cover: normalizeMediaUrl(s0.al?.picUrl || trackInfo?.cover || ''),
                            src: null,
                            playlistName: '手机分享音乐'
                        };
                    }
                }
            } catch (e) {}

            let resolvedSong = null;

            if (!bestNetease) {
                try {
                    const fbNe = await searchNeteaseMultiFallback(kw, 6);
                    for (const f0 of fbNe) {
                        const ev = scoreSongMatch(f0.title, f0.artist, title, artist);
                        if (!bestNeteaseEval || ev.score > bestNeteaseEval.score) {
                            bestNeteaseEval = ev;
                            bestNetease = {
                                ...f0,
                                cover: normalizeMediaUrl(f0.cover || trackInfo?.cover || ''),
                                src: null,
                                playlistName: '手机分享音乐'
                            };
                        }
                    }
                } catch (e) {}
            }

            // 网易云命中了原唱（歌名 + 歌手均匹配且非翻唱），直接使用网易云
            if (bestNetease && bestNeteaseEval && bestNeteaseEval.isCleanOriginal) {
                resolvedSong = bestNetease;
            }

            // 3. 网易云无版权或仅搜出翻唱时，立即查 QQ 音乐多接口池匹配原唱
            if (!resolvedSong) {
                let bestQQ = null;
                let bestQQEval = null;
                try {
                    const qqList = await searchQQMusicOpenApi(kw, 8);
                    for (const q0 of (qqList || [])) {
                        if (!q0) continue;
                        const ev = scoreSongMatch(q0.title, q0.artist, title, artist);
                        if (!bestQQEval || ev.score > bestQQEval.score) {
                            bestQQEval = ev;
                            bestQQ = {
                                ...q0,
                                cover: normalizeMediaUrl(q0.cover || trackInfo?.cover || ''),
                                src: null,
                                playlistName: '手机分享音乐'
                            };
                        }
                    }
                } catch (e) {}

                if (bestQQ && bestQQEval && bestQQEval.isCleanOriginal) {
                    resolvedSong = bestQQ;
                } else if (bestQQ && (!bestNetease || (bestQQEval && bestNeteaseEval && bestQQEval.score > bestNeteaseEval.score))) {
                    resolvedSong = bestQQ;
                } else if (bestNetease) {
                    resolvedSong = bestNetease;
                } else if (bestQQ) {
                    resolvedSong = bestQQ;
                }
            }

            // 4. 若仍未命中且传入了试听直链，直接播放直链
            if (!resolvedSong && trackInfo?.previewUrl && /^https?:\/\//i.test(trackInfo.previewUrl)) {
                resolvedSong = {
                    title: title || '手机分享音乐',
                    artist: artist || '未知歌手',
                    src: trackInfo.previewUrl,
                    cover: normalizeMediaUrl(trackInfo?.cover || ''),
                    playlistName: '手机分享音乐'
                };
            }

            if (!resolvedSong) {
                showToast(`未找到「${title || kw}」的可用音源`);
                return false;
            }

            await playOnlinePlaylistTrack('line_phone_shared', '手机分享音乐', [resolvedSong], 0);
            return true;
        } catch (err) {
            console.warn('[AppleMusicIsland] 接收手机点歌失败:', err);
            showToast('灵动岛播放分享音乐失败');
            return false;
        }
    };

    targetWin.__appleIslandCleanup = () => { delete targetWin.__qianQueueState;delete targetWin.__qianStartQueue;delete targetWin.__appleIslandCloudSearch;
        clearTimeout(toastTimer);
        clearTimeout(STATE.bgRecoveryTimer);
        clearTimeout(STATE.keepAliveStopTimer);
        clearTimeout(STATE.deferredMetaTimer);
        stopBgKeepAlive(0);
        clearTimeout(STATE.userScrollTimer);
        clearInterval(STATE.smsTimer);
        clearInterval(STATE.qrTimer);
    };

    // 初始化首曲与界面（应用持久化的显隐状态）
    shell.classList.toggle('force-hide', !STATE.visible);
    applyThemeAppearance();
    syncFloatingLyricsVisibility();
    renderPlaylistGroups();
    if (STATE.userInfo && STATE.userInfo.userId) {
        loadCloudPlaylists(STATE.userInfo.userId);
    } else {
        loadCloudPlaylists(null);
    }
    loadTrack(STATE.currentIndex, false);
})();

$(window).on('pagehide', () => {
    let targetDoc = document, targetWin = window;
    try {
        if (window.parent && window.parent !== window && window.parent.document) {
            targetDoc = window.parent.document;
            targetWin = window.parent;
        }
    } catch (e) {}
    const el = targetDoc.getElementById('st-apple-music-island');
    if (el) el.remove();
    if (targetWin.__appleIslandPrewarmAudio) {
        try {
            targetWin.__appleIslandPrewarmAudio.pause();
            targetWin.__appleIslandPrewarmAudio.removeAttribute('src');
            targetWin.__appleIslandPrewarmAudio.load();
        } catch (e) {}
        delete targetWin.__appleIslandPrewarmAudio;
    }
    if (targetWin.__appleIslandKeepAliveAudio) {
        try {
            targetWin.__appleIslandKeepAliveAudio.pause();
            targetWin.__appleIslandKeepAliveAudio.removeAttribute('src');
        } catch (e) {}
        delete targetWin.__appleIslandKeepAliveAudio;
    }
    if (targetWin.__appleIslandAudio) {
        try {
            targetWin.__appleIslandAudio.pause();
            targetWin.__appleIslandAudio.removeAttribute('src');
            targetWin.__appleIslandAudio.src = '';
        } catch (e) {}
        delete targetWin.__appleIslandAudio;
    }
    if (targetWin.__appleIslandQrTimer) {
        clearInterval(targetWin.__appleIslandQrTimer);
    }
    if (targetWin.__appleIslandAbortCtrl) {
        try { targetWin.__appleIslandAbortCtrl.abort(); } catch (e) {}
        delete targetWin.__appleIslandAbortCtrl;
    }
    delete targetWin.__appleIslandPlaySharedTrack;
    if (typeof targetWin.__appleIslandCleanup === 'function') {
        try { targetWin.__appleIslandCleanup(); } catch (e) {}
        delete targetWin.__appleIslandCleanup;
    }
});