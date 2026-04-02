// New Tab Page JavaScript for Relevant Quotes Extension

document.addEventListener('DOMContentLoaded', init);

const PLATFORM_ICONS = {
    chatgpt: '🤖',
    claude: '🧠',
    gemini: '✨',
    default: '💭'
};

const PLATFORM_NAMES = {
    chatgpt: 'Based on your ChatGPT chats',
    claude: 'Based on your Claude chats',
    gemini: 'Based on your Gemini chats',
    default: 'Inspiring thought'
};

const DEFAULT_QUOTES = [
    { quote: "The only way to do great work is to love what you do.", author: "Steve Jobs", context: "Passion drives excellence.", platform: "default" },
    { quote: "In the middle of difficulty lies opportunity.", author: "Albert Einstein", context: "Challenges contain hidden possibilities.", platform: "default" },
    { quote: "The mind is not a vessel to be filled, but a fire to be kindled.", author: "Plutarch", context: "Learning sparks curiosity.", platform: "default" }
];

async function init() {
    console.log('[Relevant Quotes] New tab initialized');
    await displayQuote();
    await updateStatusIndicators();
    setupRefreshButton();
}

async function displayQuote() {
    const quoteContent = document.getElementById('quoteContent');
    const quoteAuthor = document.getElementById('quoteAuthor');
    const quoteContext = document.getElementById('quoteContext');
    const platformBadge = document.getElementById('platformBadge');
    const platformIcon = document.getElementById('platformIcon');
    const platformText = document.getElementById('platformText');

    try {
        const quote = await getAndMarkQuote();

        if (quote) {
            quoteContent.textContent = quote.quote;
            quoteAuthor.textContent = quote.author;
            quoteContext.textContent = quote.context || '';

            const platform = quote.platform || 'default';
            platformBadge.className = `platform-badge ${platform}`;
            platformIcon.textContent = PLATFORM_ICONS[platform] || PLATFORM_ICONS.default;
            platformText.textContent = PLATFORM_NAMES[platform] || PLATFORM_NAMES.default;

            quoteContext.style.display = quote.context ? 'block' : 'none';
        } else {
            displayDefaultQuote();
        }
    } catch (error) {
        console.error('[Relevant Quotes] Error:', error);
        displayDefaultQuote();
    }
}

function displayDefaultQuote() {
    const quote = DEFAULT_QUOTES[Math.floor(Math.random() * DEFAULT_QUOTES.length)];

    document.getElementById('quoteContent').textContent = quote.quote;
    document.getElementById('quoteAuthor').textContent = quote.author;
    document.getElementById('quoteContext').textContent = quote.context || '';

    const platformBadge = document.getElementById('platformBadge');
    platformBadge.className = 'platform-badge default';
    document.getElementById('platformIcon').textContent = PLATFORM_ICONS.default;
    document.getElementById('platformText').textContent = PLATFORM_NAMES.default;
}

async function getAndMarkQuote() {
    return new Promise((resolve) => {
        chrome.runtime.sendMessage({ type: 'GET_QUOTE_POOL' }, (pool) => {
            if (chrome.runtime.lastError || !pool || pool.length === 0) {
                resolve(null);
                return;
            }

            // Find unshown quotes
            let unshownQuotes = pool.filter(q => !q.shown);

            // If all shown, reset all to unshown
            if (unshownQuotes.length === 0) {
                pool.forEach(q => q.shown = false);
                unshownQuotes = pool;
            }

            // Pick random unshown quote
            const randomIndex = Math.floor(Math.random() * unshownQuotes.length);
            const selectedQuote = unshownQuotes[randomIndex];

            // Mark as shown in storage
            const quoteIndex = pool.findIndex(q => q.id === selectedQuote.id);
            if (quoteIndex >= 0) {
                pool[quoteIndex].shown = true;

                // Save updated pool
                chrome.storage.local.set({ quotePool: pool }, () => {
                    console.log('[Relevant Quotes] Marked quote as shown:', selectedQuote.id);
                });
            }

            resolve(selectedQuote);
        });
    });
}

async function updateStatusIndicators() {
    return new Promise((resolve) => {
        chrome.runtime.sendMessage({ type: 'GET_PLATFORM_STATUS' }, (status) => {
            if (chrome.runtime.lastError) {
                resolve();
                return;
            }

            ['chatgpt', 'claude', 'gemini'].forEach(platform => {
                const indicator = document.getElementById(`status-${platform}`);
                if (indicator) {
                    if (status?.[platform]?.available) {
                        indicator.classList.add('available');
                        indicator.classList.remove('unavailable');
                    } else {
                        indicator.classList.add('unavailable');
                        indicator.classList.remove('available');
                    }
                }
            });

            resolve();
        });
    });
}

function setupRefreshButton() {
    const refreshBtn = document.getElementById('refreshBtn');

    refreshBtn.addEventListener('click', async () => {
        refreshBtn.style.pointerEvents = 'none';

        const quoteWrapper = document.getElementById('quoteWrapper');
        quoteWrapper.classList.add('quote-fade-out');

        await new Promise(r => setTimeout(r, 300));
        await displayQuote();

        quoteWrapper.classList.remove('quote-fade-out');
        quoteWrapper.classList.add('quote-fade-in');

        setTimeout(() => {
            refreshBtn.style.pointerEvents = 'auto';
            quoteWrapper.classList.remove('quote-fade-in');
        }, 500);
    });
}
