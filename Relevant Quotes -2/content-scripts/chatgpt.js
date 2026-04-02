// ChatGPT Content Script - Fetches themes & generates quotes via ChatGPT API

(function () {
    'use strict';

    const PLATFORM = 'chatgpt';
    console.log('[Relevant Quotes] ChatGPT content script loaded');

    // ============ Fetch Conversations ============

    async function getRecentConversations() {
        // Try API first
        try {
            const response = await fetch('/backend-api/conversations?offset=0&limit=30&order=updated&is_archived=false&is_starred=false', {
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' }
            });

            if (response.ok) {
                const data = await response.json();
                const titles = (data.items || [])
                    .map(c => c.title)
                    .filter(t => t && t !== 'New chat' && t !== 'Untitled' && t.length > 2);
                if (titles.length > 0) {
                    console.log('[Relevant Quotes] ChatGPT: Got', titles.length, 'conversations via API');
                    return titles;
                }
            }
        } catch (e) {
            console.log('[Relevant Quotes] ChatGPT API failed:', e.message);
        }

        // Fallback: scrape conversation titles from sidebar DOM
        console.log('[Relevant Quotes] ChatGPT: API returned empty, falling back to DOM scraping');
        return getConversationsFromDOM();
    }

    async function getConversationsFromDOM() {
        // Retry a few times since sidebar may not be loaded yet
        for (let attempt = 0; attempt < 3; attempt++) {
            const sidebarLinks = document.querySelectorAll('nav a[href*="/c/"]');
            const titles = [...sidebarLinks]
                .map(a => a.textContent.trim())
                .filter(t => t && t !== 'New chat' && t !== 'Untitled' && t.length > 2);
            if (titles.length > 0) {
                console.log('[Relevant Quotes] ChatGPT: Got', titles.length, 'conversations via DOM (attempt', attempt + 1 + ')');
                return titles;
            }
            console.log('[Relevant Quotes] ChatGPT: DOM scraping attempt', attempt + 1, '- sidebar not ready, retrying...');
            await new Promise(r => setTimeout(r, 3000));
        }
        console.log('[Relevant Quotes] ChatGPT: DOM scraping failed after 3 attempts');
        return [];
    }

    // ============ Auth ============

    async function getAccessToken() {
        try {
            const response = await fetch('/api/auth/session', { credentials: 'include' });
            if (response.ok) {
                const data = await response.json();
                if (data.accessToken) {
                    console.log('[Relevant Quotes] ChatGPT: Got access token');
                    return data.accessToken;
                }
            }
        } catch (e) {
            console.log('[Relevant Quotes] ChatGPT: Failed to get access token:', e.message);
        }
        return null;
    }

    // ============ Generate Quote via ChatGPT API ============

    async function generateQuoteViaAPI(themes, titles) {
        const themesText = themes.length > 0 ? themes.join(', ') : titles.slice(0, 5).join(', ');

        const prompt = `Based on these conversation topics I've been exploring: ${themesText}

Generate ONE short, fascinating piece of content that feels relevant to these topics. It can be any of these types:
- A surprising historical fact or little-known event
- An interesting statistic or data point
- A mini-story (real, from history or science) that can be read in under 60 seconds
- A thought-provoking quote from a notable figure
- A surprising connection between two seemingly unrelated things

Requirements:
- It should feel personally relevant to someone exploring these topics
- It should be surprising, memorable, or make the reader think "I didn't know that!"
- Keep it concise — readable in 30-60 seconds
- It must be factually accurate and verifiable

Respond in EXACTLY this format (nothing else):
QUOTE: "[The content text — fact, story, stat, or quote]"
AUTHOR: [Source attribution — person's name, or "Historical Fact", "Statistics", "Science", etc.]
CONTEXT: [One sentence explaining why this relates to the topics]`;

        try {
            console.log('[Relevant Quotes] ChatGPT: Sending quote request for themes:', themesText.substring(0, 50));

            // Get auth token
            const accessToken = await getAccessToken();
            if (!accessToken) {
                console.error('[Relevant Quotes] ChatGPT: No access token, cannot generate');
                return null;
            }

            const response = await fetch('/backend-api/conversation', {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${accessToken}`
                },
                body: JSON.stringify({
                    action: 'next',
                    messages: [{
                        id: crypto.randomUUID(),
                        author: { role: 'user' },
                        content: { content_type: 'text', parts: [prompt] },
                        metadata: {}
                    }],
                    model: 'auto',
                    parent_message_id: crypto.randomUUID(),
                    timezone_offset_min: new Date().getTimezoneOffset(),
                    suggestions: [],
                    history_and_training_disabled: false, // Changed to FALSE so you can see it
                    conversation_mode: { kind: 'primary_assistant' },
                    force_paragen: false,
                    force_nulligen: false,
                    force_rate_limit: false,
                    websocket_request_id: crypto.randomUUID()
                })
            });

            console.log('[Relevant Quotes] ChatGPT: API response status:', response.status);

            if (!response.ok) {
                console.error('[Relevant Quotes] ChatGPT: API error', response.status, response.statusText);
                throw new Error(`HTTP ${response.status}`);
            }

            // Parse streaming response
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let fullResponse = '';
            let conversationId = null;

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value, { stream: true });
                const lines = chunk.split('\n');

                for (const line of lines) {
                    if (line.startsWith('data: ') && !line.includes('[DONE]')) {
                        try {
                            const data = JSON.parse(line.slice(6));
                            if (data.message?.content?.parts?.[0]) {
                                fullResponse = data.message.content.parts[0];
                            }
                            if (data.conversation_id) {
                                conversationId = data.conversation_id;
                            }
                        } catch (e) {
                            // Ignore parse errors
                        }
                    }
                }
            }

            console.log('[Relevant Quotes] ChatGPT: Got response, length:', fullResponse.length);
            console.log('[Relevant Quotes] ChatGPT: Conversation ID:', conversationId);

            if (fullResponse.length > 0) {
                return parseQuoteResponse(fullResponse, themes);
            } else {
                console.error('[Relevant Quotes] ChatGPT: Empty response');
                return null;
            }

        } catch (error) {
            console.error('[Relevant Quotes] ChatGPT quote generation failed:', error);
            return null;
        }
    }

    function parseQuoteResponse(response, themes) {
        console.log('[Relevant Quotes] ChatGPT: Parsing response:', response.substring(0, 200));

        try {
            const quoteMatch = response.match(/QUOTE:\s*"([^"]+)"/i);
            const quote = quoteMatch ? quoteMatch[1].trim() : null;

            const authorMatch = response.match(/AUTHOR:\s*([^\n]+)/i);
            const author = authorMatch ? authorMatch[1].trim() : null;

            const contextMatch = response.match(/CONTEXT:\s*([^\n]+)/i);
            const context = contextMatch ? contextMatch[1].trim() : null;

            if (!quote || !author) {
                console.warn('[Relevant Quotes] ChatGPT: Parse failed, response:', response.substring(0, 300));
                return null;
            }

            console.log('[Relevant Quotes] ChatGPT: Parsed successfully - Quote:', quote.substring(0, 50));
            return { quote, author, context, themes };
        } catch (error) {
            console.error('[Relevant Quotes] Parse error:', error);
            return null;
        }
    }

    // ============ Extract Themes ============

    function extractThemes(titles) {
        const text = titles.join(' ').toLowerCase();
        const words = text
            .replace(/[^\w\s]/g, ' ')
            .split(/\s+/)
            .filter(w => w.length > 3);

        const wordCount = {};
        const skipWords = ['this', 'that', 'with', 'from', 'have', 'what', 'when', 'where', 'which', 'their', 'about', 'would', 'could', 'should', 'there', 'these', 'those', 'being', 'been', 'were', 'will', 'your', 'more', 'some', 'than', 'them', 'then', 'into', 'only', 'over', 'such', 'just', 'also', 'very', 'most', 'other', 'chat', 'help', 'need', 'want', 'please', 'thanks'];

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
        console.log('[Relevant Quotes] ChatGPT: === Starting quote generation ===');

        // Get conversations
        const titles = await getRecentConversations();

        if (titles.length === 0) {
            console.log('[Relevant Quotes] ChatGPT: No conversations found');
            chrome.runtime.sendMessage({
                type: 'PLATFORM_STATUS',
                data: { platform: PLATFORM, available: false, error: 'No conversations' }
            }).catch(() => { });
            return;
        }

        console.log('[Relevant Quotes] ChatGPT: Found', titles.length, 'conversations');
        console.log('[Relevant Quotes] ChatGPT: Sample titles:', titles.slice(0, 3));

        // Extract themes
        const themes = extractThemes(titles);
        console.log('[Relevant Quotes] ChatGPT: Extracted themes:', themes);

        // Update status
        chrome.runtime.sendMessage({
            type: 'PLATFORM_STATUS',
            data: { platform: PLATFORM, available: true }
        }).catch(() => { });

        // Store themes
        chrome.runtime.sendMessage({
            type: 'CHAT_HISTORY_FETCHED',
            data: { platform: PLATFORM, conversations: titles, themes }
        }).catch(() => { });

        // Generate multiple pieces of content via API
        const BATCH_SIZE = 3;
        console.log('[Relevant Quotes] ChatGPT: Generating', BATCH_SIZE, 'pieces of content...');

        for (let i = 0; i < BATCH_SIZE; i++) {
            console.log(`[Relevant Quotes] ChatGPT: Generating content ${i + 1}/${BATCH_SIZE}...`);
            const quoteData = await generateQuoteViaAPI(themes, titles);

            if (quoteData) {
                console.log(`[Relevant Quotes] ChatGPT: === Content ${i + 1} generated! ===`);
                console.log('[Relevant Quotes] ChatGPT: Content:', quoteData.quote.substring(0, 60));

                chrome.runtime.sendMessage({
                    type: 'QUOTE_GENERATED',
                    data: {
                        ...quoteData,
                        platform: PLATFORM
                    }
                }).catch(e => console.log('[Relevant Quotes] Send failed:', e.message));
            } else {
                console.log(`[Relevant Quotes] ChatGPT: Content ${i + 1} generation failed`);
            }

            // Small delay between requests to avoid rate limiting
            if (i < BATCH_SIZE - 1) {
                await new Promise(r => setTimeout(r, 2000));
            }
        }
    }

    // ============ Message Listener ============

    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        console.log('[Relevant Quotes] ChatGPT: Received message:', message.type);

        if (message.type === 'GENERATE_QUOTE') {
            handleGenerateQuote()
                .then(() => sendResponse({ success: true }))
                .catch(err => {
                    console.error('[Relevant Quotes] ChatGPT: Handler error:', err);
                    sendResponse({ success: false, error: err.message });
                });
            return true;
        }

        if (message.type === 'CHECK_STATUS') {
            sendResponse({ platform: PLATFORM, available: true });
            return true;
        }
    });

    // ============ Initial Check ============

    setTimeout(() => {
        console.log('[Relevant Quotes] ChatGPT: Initial check — detecting themes and generating content');
        handleGenerateQuote();
    }, 5000);

})();
