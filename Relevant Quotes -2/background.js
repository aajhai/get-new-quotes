// Background Service Worker for Relevant Quotes Extension

const ALARM_NAME = 'refreshQuotes';
const MAX_POOL_SIZE = 50;

// Fallback quotes for when LLM generation fails
const FALLBACK_QUOTES = [
    { quote: "The only way to do great work is to love what you do.", author: "Steve Jobs", context: "Passion drives excellence." },
    { quote: "In the middle of difficulty lies opportunity.", author: "Albert Einstein", context: "Challenges contain hidden possibilities." },
    { quote: "The mind is not a vessel to be filled, but a fire to be kindled.", author: "Plutarch", context: "Learning sparks curiosity." },
    { quote: "We are what we repeatedly do. Excellence is not an act, but a habit.", author: "Aristotle", context: "Consistency shapes character." },
    { quote: "The best time to plant a tree was 20 years ago. The second best time is now.", author: "Chinese Proverb", context: "It's never too late to start." }
];

console.log('[Relevant Quotes] Background starting...');

// ============ Storage ============

async function getStorage(key, defaultVal) {
    try {
        const result = await chrome.storage.local.get(key);
        return result[key] !== undefined ? result[key] : defaultVal;
    } catch (e) {
        return defaultVal;
    }
}

async function setStorage(key, value) {
    try {
        await chrome.storage.local.set({ [key]: value });
    } catch (e) {
        console.error('[Relevant Quotes] Storage error:', e);
    }
}

async function getQuotePool() {
    return await getStorage('quotePool', []);
}

async function setQuotePool(pool) {
    await setStorage('quotePool', pool);
}

async function getPlatformStatus() {
    return await getStorage('platformStatus', {
        chatgpt: { available: false },
        claude: { available: false },
        gemini: { available: false }
    });
}

// ============ Initialize ============

async function initialize() {
    const pool = await getQuotePool();
    if (pool.length === 0) {
        console.log('[Relevant Quotes] Initializing with fallback quotes');
        const initial = FALLBACK_QUOTES.slice(0, 3).map((q, i) => ({
            ...q,
            platform: 'default',
            themes: [],
            id: `init-${i}-${Date.now()}`,
            timestamp: Date.now(),
            shown: false
        }));
        await setQuotePool(initial);
    }
}

initialize();

// ============ Event Handlers ============

chrome.runtime.onInstalled.addListener(async () => {
    console.log('[Relevant Quotes] Installed');
    await initialize();
    chrome.alarms.create(ALARM_NAME, { delayInMinutes: 60 });
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name === ALARM_NAME) {
        await triggerFetch();
    }
});

// ============ Message Handler ============

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log('[Relevant Quotes] Message:', message.type);

    (async () => {
        try {
            switch (message.type) {
                case 'GET_QUOTE_POOL':
                    sendResponse(await getQuotePool());
                    break;

                case 'GET_PLATFORM_STATUS':
                    sendResponse(await getPlatformStatus());
                    break;

                case 'PLATFORM_STATUS': {
                    const status = await getPlatformStatus();
                    status[message.data.platform] = {
                        available: message.data.available,
                        error: message.data.error,
                        lastCheck: Date.now()
                    };
                    await setStorage('platformStatus', status);
                    sendResponse({ success: true });
                    break;
                }

                case 'CHAT_HISTORY_FETCHED': {
                    const { platform, themes, conversations } = message.data;
                    console.log(`[Relevant Quotes] Themes from ${platform}:`, themes?.slice(0, 5));

                    // Store themes
                    const allThemes = await getStorage('allThemes', {});
                    allThemes[platform] = {
                        themes: themes || [],
                        conversations: (conversations || []).slice(0, 10),
                        timestamp: Date.now()
                    };
                    await setStorage('allThemes', allThemes);

                    sendResponse({ success: true });
                    break;
                }

                case 'QUOTE_GENERATED': {
                    // This is the key message - an LLM generated a quote!
                    const { quote, author, context, platform, themes } = message.data;

                    console.log(`[Relevant Quotes] LLM quote from ${platform}:`, quote?.substring(0, 50));

                    if (!quote || !author) {
                        sendResponse({ success: false, error: 'Invalid quote' });
                        break;
                    }

                    const pool = await getQuotePool();

                    // Check for duplicates
                    const isDuplicate = pool.some(q =>
                        q.quote.toLowerCase().trim() === quote.toLowerCase().trim()
                    );

                    if (isDuplicate) {
                        console.log('[Relevant Quotes] Duplicate quote, skipping');
                        sendResponse({ success: false, reason: 'duplicate' });
                        break;
                    }

                    // Add to pool
                    const newQuote = {
                        quote,
                        author,
                        context: context || '',
                        platform,
                        themes: themes || [],
                        id: `${platform}-${Date.now()}`,
                        timestamp: Date.now(),
                        shown: false,
                        llmGenerated: true
                    };

                    pool.unshift(newQuote);

                    if (pool.length > MAX_POOL_SIZE) {
                        pool.pop();
                    }

                    await setQuotePool(pool);
                    console.log(`[Relevant Quotes] Added LLM quote! Pool size: ${pool.length}`);

                    sendResponse({ success: true, added: true });
                    break;
                }

                case 'TRIGGER_REFRESH':
                    await triggerFetch();
                    sendResponse({ success: true });
                    break;

                default:
                    sendResponse({ error: 'Unknown type' });
            }
        } catch (e) {
            console.error('[Relevant Quotes] Error:', e);
            sendResponse({ error: e.message });
        }
    })();

    return true;
});

// ============ Trigger Fetch ============

async function triggerFetch() {
    console.log('[Relevant Quotes] Triggering fetch from all platforms...');

    const platformUrls = {
        chatgpt: ['https://chatgpt.com/*', 'https://chat.openai.com/*'],
        claude: ['https://claude.ai/*'],
        gemini: ['https://gemini.google.com/*']
    };

    for (const [platform, patterns] of Object.entries(platformUrls)) {
        for (const pattern of patterns) {
            try {
                const tabs = await chrome.tabs.query({ url: pattern });
                if (tabs.length > 0) {
                    console.log(`[Relevant Quotes] Sending GENERATE_QUOTE to ${platform}`);
                    await chrome.tabs.sendMessage(tabs[0].id, { type: 'GENERATE_QUOTE' }).catch(e => {
                        console.log(`[Relevant Quotes] ${platform} message failed:`, e.message);
                    });
                    break;
                }
            } catch (e) { }
        }
    }

    // Schedule next
    chrome.alarms.create(ALARM_NAME, { delayInMinutes: 60 });
}

console.log('[Relevant Quotes] Background initialized');
