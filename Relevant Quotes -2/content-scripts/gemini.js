// Gemini Content Script - Improved conversation detection

(function () {
    'use strict';

    const PLATFORM = 'gemini';
    console.log('[Relevant Quotes] Gemini content script loaded on:', window.location.href);

    // ============ Check Login ============

    function isLoggedIn() {
        // Multiple checks for logged in state
        const checks = [
            window.location.pathname.includes('/app'),
            document.querySelector('[data-user-email]'),
            document.querySelector('.gb_d'), // Google account avatar
            document.querySelector('[aria-label*="Google Account"]'),
            document.querySelector('img[data-iml]'), // User profile image
            document.querySelector('[data-ogsr-up]') // User presence indicator
        ];

        const loggedIn = checks.some(check => !!check);
        console.log('[Relevant Quotes] Gemini: Login check:', loggedIn);
        return loggedIn;
    }

    // ============ Fetch Conversations from DOM ============

    async function getRecentConversations() {
        console.log('[Relevant Quotes] Gemini: Scanning DOM for conversations...');

        const titles = new Set();

        // Method 1: Look for conversation links in sidebar
        const sidebarSelectors = [
            'a[href*="/app/"]',
            '[data-conversation-id]',
            '.conversation-item',
            '[role="listitem"] a',
            '.chat-history a',
            'nav a',
            '[class*="conversation"]',
            '[class*="chat-title"]'
        ];

        for (const selector of sidebarSelectors) {
            try {
                const items = document.querySelectorAll(selector);
                console.log(`[Relevant Quotes] Gemini: Found ${items.length} items with selector: ${selector}`);

                items.forEach(item => {
                    const text = item.textContent?.trim();
                    if (text && text.length > 3 && text.length < 150) {
                        // Filter out common UI text
                        const skipTexts = ['new chat', 'settings', 'help', 'feedback', 'extensions', 'gemini', 'google', 'apps', 'advanced'];
                        if (!skipTexts.some(skip => text.toLowerCase().includes(skip))) {
                            titles.add(text);
                        }
                    }
                });
            } catch (e) {
                // Ignore selector errors
            }
        }

        // Method 2: Look for any truncated text (usually conversation titles)
        try {
            const truncated = document.querySelectorAll('.truncate, [class*="truncate"], [class*="ellipsis"]');
            truncated.forEach(item => {
                const text = item.textContent?.trim();
                if (text && text.length > 5 && text.length < 100) {
                    titles.add(text);
                }
            });
        } catch (e) { }

        // Method 3: Look in the main content area for conversation context
        try {
            const messages = document.querySelectorAll('[data-message-id], .message, [class*="message"]');
            messages.forEach(msg => {
                const text = msg.textContent?.substring(0, 100).trim();
                if (text && text.length > 10) {
                    titles.add(text);
                }
            });
        } catch (e) { }

        const result = [...titles].slice(0, 30);
        console.log('[Relevant Quotes] Gemini: Found', result.length, 'unique titles');
        if (result.length > 0) {
            console.log('[Relevant Quotes] Gemini: Sample titles:', result.slice(0, 3));
        }

        return result;
    }

    // ============ Extract Themes ============

    function extractThemes(titles) {
        const text = titles.join(' ').toLowerCase();
        const words = text
            .replace(/[^\w\s]/g, ' ')
            .split(/\s+/)
            .filter(w => w.length > 3);

        const wordCount = {};
        const skipWords = ['this', 'that', 'with', 'from', 'have', 'what', 'when', 'where', 'which', 'their', 'about', 'would', 'could', 'should', 'there', 'these', 'those', 'being', 'been', 'were', 'will', 'your', 'more', 'some', 'than', 'them', 'then', 'into', 'only', 'over', 'such', 'just', 'also', 'very', 'most', 'other', 'gemini', 'google', 'bard', 'help', 'need', 'want', 'please', 'thanks', 'hello'];

        words.forEach(word => {
            if (!skipWords.includes(word)) {
                wordCount[word] = (wordCount[word] || 0) + 1;
            }
        });

        return Object.entries(wordCount)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(([word]) => word);
    }

    // ============ Main Handler ============

    async function handleGenerateQuote() {
        console.log('[Relevant Quotes] Gemini: === Starting ===');

        if (!isLoggedIn()) {
            console.log('[Relevant Quotes] Gemini: Not logged in');
            chrome.runtime.sendMessage({
                type: 'PLATFORM_STATUS',
                data: { platform: PLATFORM, available: false, error: 'Not logged in' }
            }).catch(() => { });
            return;
        }

        // Wait a bit for DOM to settle
        await new Promise(r => setTimeout(r, 500));

        // Get conversations from DOM
        const titles = await getRecentConversations();

        // Extract themes
        const themes = extractThemes(titles);
        console.log('[Relevant Quotes] Gemini: Themes:', themes);

        // Update status - we're "available" if logged in, even without conversations
        chrome.runtime.sendMessage({
            type: 'PLATFORM_STATUS',
            data: { platform: PLATFORM, available: true }
        }).catch(() => { });

        // Store themes if we found any
        if (titles.length > 0 || themes.length > 0) {
            chrome.runtime.sendMessage({
                type: 'CHAT_HISTORY_FETCHED',
                data: { platform: PLATFORM, conversations: titles, themes }
            }).catch(() => { });
            console.log('[Relevant Quotes] Gemini: Sent themes to background');
        } else {
            console.log('[Relevant Quotes] Gemini: No conversations found in DOM');
        }

        // Note: Gemini's API is very complex (batchexecute), 
        // so we rely on background for quote generation
    }

    // ============ Message Listener ============

    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        console.log('[Relevant Quotes] Gemini: Received message:', message.type);

        if (message.type === 'GENERATE_QUOTE') {
            handleGenerateQuote()
                .then(() => sendResponse({ success: true }))
                .catch(err => {
                    console.error('[Relevant Quotes] Gemini error:', err);
                    sendResponse({ success: false, error: err.message });
                });
            return true;
        }

        if (message.type === 'CHECK_STATUS') {
            sendResponse({ platform: PLATFORM, available: isLoggedIn() });
            return true;
        }
    });

    // ============ Initial Check ============

    // Run initial check after page loads
    setTimeout(() => {
        console.log('[Relevant Quotes] Gemini: Initial check');
        handleGenerateQuote();
    }, 3000);

    // Also check when DOM changes (for SPA navigation)
    let lastUrl = window.location.href;
    const observer = new MutationObserver(() => {
        if (window.location.href !== lastUrl) {
            lastUrl = window.location.href;
            console.log('[Relevant Quotes] Gemini: URL changed, rechecking...');
            setTimeout(handleGenerateQuote, 1000);
        }
    });

    observer.observe(document.body, { childList: true, subtree: true });

})();
