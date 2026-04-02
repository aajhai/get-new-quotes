// Popup JavaScript for Relevant Quotes Extension - Enhanced Debug

const debugLogEl = document.getElementById('debugLog');
const logs = [];

function log(msg) {
    const time = new Date().toLocaleTimeString();
    logs.push(`[${time}] ${msg}`);
    if (debugLogEl) {
        debugLogEl.textContent = logs.slice(-15).join('\n');
    }
    console.log('[Popup]', msg);
}

log('Popup loaded');

async function loadStatus() {
    try {
        chrome.runtime.sendMessage({ type: 'GET_PLATFORM_STATUS' }, (status) => {
            if (chrome.runtime.lastError) {
                log('Error: ' + chrome.runtime.lastError.message);
                return;
            }

            ['chatgpt', 'claude', 'gemini'].forEach(platform => {
                const dot = document.getElementById(`status-${platform}`);
                if (dot) {
                    const isAvailable = status && status[platform] && status[platform].available;
                    dot.classList.toggle('available', isAvailable);
                    dot.classList.toggle('unavailable', !isAvailable);
                }
            });

            // Show which platforms are connected
            const connected = Object.entries(status || {})
                .filter(([_, s]) => s.available)
                .map(([p]) => p);
            log('Connected: ' + (connected.length > 0 ? connected.join(', ') : 'none'));
        });
    } catch (e) {
        log('Status error: ' + e.message);
    }
}

async function loadQuotePool() {
    try {
        chrome.runtime.sendMessage({ type: 'GET_QUOTE_POOL' }, (pool) => {
            if (chrome.runtime.lastError) {
                log('Pool error: ' + chrome.runtime.lastError.message);
                return;
            }

            const total = Array.isArray(pool) ? pool.length : 0;
            const unshown = Array.isArray(pool) ? pool.filter(q => !q.shown).length : 0;

            document.getElementById('totalQuotes').textContent = total;
            document.getElementById('unshownQuotes').textContent = unshown;

            log(`Pool: ${total} total, ${unshown} unshown`);

            if (total > 0) {
                // Count by platform
                const byPlatform = {};
                const llmGenerated = pool.filter(q => q.llmGenerated).length;
                pool.forEach(q => {
                    byPlatform[q.platform] = (byPlatform[q.platform] || 0) + 1;
                });

                const platformStr = Object.entries(byPlatform)
                    .map(([p, c]) => `${p}:${c}`)
                    .join(', ');
                log('Sources: ' + platformStr);

                if (llmGenerated > 0) {
                    log(`LLM-generated: ${llmGenerated}`);
                }

                // Show recent quote themes
                const recent = pool[0];
                if (recent && recent.themes && recent.themes.length > 0) {
                    log('Recent themes: ' + recent.themes.slice(0, 4).join(', '));
                }
            }
        });
    } catch (e) {
        log('Pool error: ' + e.message);
    }
}

async function loadThemes() {
    try {
        chrome.storage.local.get('allThemes', (result) => {
            if (result.allThemes) {
                for (const [platform, data] of Object.entries(result.allThemes)) {
                    if (data.themes && data.themes.length > 0) {
                        log(`${platform}: ${data.themes.slice(0, 4).join(', ')}`);
                    }
                }
            }
        });
    } catch (e) { }
}

async function checkOpenTabs() {
    try {
        const patterns = ['chatgpt.com', 'chat.openai.com', 'claude.ai', 'gemini.google.com'];
        chrome.tabs.query({}, (tabs) => {
            const found = [];
            tabs.forEach(tab => {
                if (tab.url) {
                    patterns.forEach(p => {
                        if (tab.url.includes(p) && !found.includes(p.split('.')[0])) {
                            found.push(p.split('.')[0]);
                        }
                    });
                }
            });
            if (found.length > 0) {
                log('Open tabs: ' + found.join(', '));
            } else {
                log('No LLM tabs open!');
            }
        });
    } catch (e) { }
}

function setupRefreshButton() {
    const btn = document.getElementById('refreshBtn');
    if (!btn) return;

    btn.addEventListener('click', () => {
        btn.disabled = true;
        btn.textContent = 'Refreshing...';
        log('--- Triggering refresh ---');

        chrome.runtime.sendMessage({ type: 'TRIGGER_REFRESH' }, (response) => {
            if (chrome.runtime.lastError) {
                log('Error: ' + chrome.runtime.lastError.message);
            } else {
                log('Refresh sent to platforms');
            }

            // Wait longer for LLM response
            setTimeout(() => {
                loadStatus();
                loadQuotePool();
                loadThemes();
                btn.disabled = false;
                btn.textContent = 'Refresh Quotes Now';
            }, 5000);
        });
    });
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    setupRefreshButton();
    loadStatus();
    loadQuotePool();
    checkOpenTabs();
    setTimeout(loadThemes, 500);
});

if (document.readyState === 'complete' || document.readyState === 'interactive') {
    setupRefreshButton();
    loadStatus();
    loadQuotePool();
    checkOpenTabs();
    setTimeout(loadThemes, 500);
}
