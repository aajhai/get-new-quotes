// Claude Content Script - Fetches themes & generates quotes via Claude API

(function () {
    'use strict';

    const PLATFORM = 'claude';
    console.log('[Relevant Quotes] Claude content script loaded');

    // ============ Get Organization ID ============

    async function getOrganizationId() {
        try {
            const response = await fetch('/api/organizations', {
                credentials: 'include',
                headers: { 'Accept': 'application/json' }
            });

            console.log('[Relevant Quotes] Claude: Organizations API status:', response.status);

            if (response.ok) {
                const orgs = await response.json();
                if (orgs && orgs.length > 0) {
                    const orgId = orgs[0].uuid || orgs[0].id;
                    console.log('[Relevant Quotes] Claude: Found org ID:', orgId);
                    return orgId;
                }
            }
        } catch (e) {
            console.log('[Relevant Quotes] Claude: Failed to get org ID:', e.message);
        }
        return null;
    }

    // ============ Fetch Conversations ============

    async function getRecentConversations(orgId) {
        try {
            const response = await fetch(`/api/organizations/${orgId}/chat_conversations?limit=30`, {
                credentials: 'include',
                headers: { 'Accept': 'application/json' }
            });

            console.log('[Relevant Quotes] Claude: Conversations API status:', response.status);

            if (response.ok) {
                const convs = await response.json();
                const titles = (convs || [])
                    .map(c => c.name || c.title || '')
                    .filter(t => t && t.length > 2);
                console.log('[Relevant Quotes] Claude: Got', titles.length, 'conversations');
                return titles;
            }
        } catch (e) {
            console.log('[Relevant Quotes] Claude API failed:', e.message);
        }
        return [];
    }

    // ============ Generate Quote via Claude API ============

    async function generateQuoteViaAPI(orgId, themes, titles) {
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
            console.log('[Relevant Quotes] Claude: Creating conversation for themes:', themesText.substring(0, 50));

            // Create a new conversation (will be visible in history)
            const createResponse = await fetch(`/api/organizations/${orgId}/chat_conversations`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: 'Relevant Quotes - Quote Request',
                    uuid: crypto.randomUUID()
                })
            });

            console.log('[Relevant Quotes] Claude: Create conversation status:', createResponse.status);

            if (!createResponse.ok) {
                const errorText = await createResponse.text();
                console.error('[Relevant Quotes] Claude: Create conv failed:', errorText);
                throw new Error(`Create conv failed: ${createResponse.status}`);
            }

            const conversation = await createResponse.json();
            const conversationId = conversation.uuid;
            console.log('[Relevant Quotes] Claude: Created conversation:', conversationId);

            // Send message
            console.log('[Relevant Quotes] Claude: Sending message...');
            const messageResponse = await fetch(
                `/api/organizations/${orgId}/chat_conversations/${conversationId}/completion`,
                {
                    method: 'POST',
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        prompt: prompt,
                        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                        attachments: [],
                        files: []
                    })
                }
            );

            console.log('[Relevant Quotes] Claude: Message response status:', messageResponse.status);

            if (!messageResponse.ok) {
                const errorText = await messageResponse.text();
                console.error('[Relevant Quotes] Claude: Message failed:', errorText);
                throw new Error(`Message failed: ${messageResponse.status}`);
            }

            // Parse streaming response
            const reader = messageResponse.body.getReader();
            const decoder = new TextDecoder();
            let fullResponse = '';

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value, { stream: true });
                const lines = chunk.split('\n');

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        try {
                            const data = JSON.parse(line.slice(6));
                            if (data.completion) {
                                fullResponse += data.completion;
                            }
                        } catch (e) {
                            // Ignore parse errors
                        }
                    }
                }
            }

            console.log('[Relevant Quotes] Claude: Got response, length:', fullResponse.length);
            console.log('[Relevant Quotes] Claude: Response preview:', fullResponse.substring(0, 200));

            // NOTE: NOT deleting the conversation so you can see it in history
            // You can verify it worked!

            if (fullResponse.length > 0) {
                return parseQuoteResponse(fullResponse, themes);
            } else {
                console.error('[Relevant Quotes] Claude: Empty response');
                return null;
            }

        } catch (error) {
            console.error('[Relevant Quotes] Claude quote generation failed:', error);
            return null;
        }
    }

    function parseQuoteResponse(response, themes) {
        console.log('[Relevant Quotes] Claude: Parsing response...');

        try {
            const quoteMatch = response.match(/QUOTE:\s*"([^"]+)"/i);
            const quote = quoteMatch ? quoteMatch[1].trim() : null;

            const authorMatch = response.match(/AUTHOR:\s*([^\n]+)/i);
            const author = authorMatch ? authorMatch[1].trim() : null;

            const contextMatch = response.match(/CONTEXT:\s*([^\n]+)/i);
            const context = contextMatch ? contextMatch[1].trim() : null;

            if (!quote || !author) {
                console.warn('[Relevant Quotes] Claude: Parse failed, response:', response.substring(0, 300));
                return null;
            }

            console.log('[Relevant Quotes] Claude: Parsed - Quote:', quote.substring(0, 50));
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
        const skipWords = ['this', 'that', 'with', 'from', 'have', 'what', 'when', 'where', 'which', 'their', 'about', 'would', 'could', 'should', 'there', 'these', 'those', 'being', 'been', 'were', 'will', 'your', 'more', 'some', 'than', 'them', 'then', 'into', 'only', 'over', 'such', 'just', 'also', 'very', 'most', 'other', 'chat', 'claude', 'help', 'need', 'want', 'please'];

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
        console.log('[Relevant Quotes] Claude: === Starting quote generation ===');

        // Get org ID
        const orgId = await getOrganizationId();
        if (!orgId) {
            console.log('[Relevant Quotes] Claude: Not logged in (no org ID)');
            chrome.runtime.sendMessage({
                type: 'PLATFORM_STATUS',
                data: { platform: PLATFORM, available: false, error: 'Not logged in' }
            }).catch(() => { });
            return;
        }

        // Get conversations
        const titles = await getRecentConversations(orgId);

        if (titles.length === 0) {
            console.log('[Relevant Quotes] Claude: No conversations found');
            chrome.runtime.sendMessage({
                type: 'PLATFORM_STATUS',
                data: { platform: PLATFORM, available: true, error: 'No conversations' }
            }).catch(() => { });
            return;
        }

        console.log('[Relevant Quotes] Claude: Found', titles.length, 'conversations');
        console.log('[Relevant Quotes] Claude: Sample titles:', titles.slice(0, 3));

        // Extract themes
        const themes = extractThemes(titles);
        console.log('[Relevant Quotes] Claude: Extracted themes:', themes);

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
        console.log('[Relevant Quotes] Claude: Generating', BATCH_SIZE, 'pieces of content...');

        for (let i = 0; i < BATCH_SIZE; i++) {
            console.log(`[Relevant Quotes] Claude: Generating content ${i + 1}/${BATCH_SIZE}...`);
            const quoteData = await generateQuoteViaAPI(orgId, themes, titles);

            if (quoteData) {
                console.log(`[Relevant Quotes] Claude: === Content ${i + 1} generated! ===`);
                console.log('[Relevant Quotes] Claude: Content:', quoteData.quote.substring(0, 60));

                chrome.runtime.sendMessage({
                    type: 'QUOTE_GENERATED',
                    data: {
                        ...quoteData,
                        platform: PLATFORM
                    }
                }).catch(e => console.log('[Relevant Quotes] Send failed:', e.message));
            } else {
                console.log(`[Relevant Quotes] Claude: Content ${i + 1} generation failed`);
            }

            // Small delay between requests to avoid rate limiting
            if (i < BATCH_SIZE - 1) {
                await new Promise(r => setTimeout(r, 2000));
            }
        }
    }

    // ============ Message Listener ============

    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        console.log('[Relevant Quotes] Claude: Received message:', message.type);

        if (message.type === 'GENERATE_QUOTE') {
            handleGenerateQuote()
                .then(() => sendResponse({ success: true }))
                .catch(err => {
                    console.error('[Relevant Quotes] Claude: Handler error:', err);
                    sendResponse({ success: false, error: err.message });
                });
            return true;
        }

        if (message.type === 'CHECK_STATUS') {
            getOrganizationId().then(orgId => {
                sendResponse({ platform: PLATFORM, available: !!orgId });
            });
            return true;
        }
    });

    // ============ Initial Check ============

    setTimeout(() => {
        console.log('[Relevant Quotes] Claude: Initial check — detecting themes and generating content');
        handleGenerateQuote();
    }, 2000);

})();
