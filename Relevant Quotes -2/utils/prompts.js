// Quote generation prompts

export function buildQuotePrompt(themes, conversationSummary = '') {
    const themesText = Array.isArray(themes) ? themes.join(', ') : themes;

    return `Based on these recent conversation themes and topics: ${themesText}

${conversationSummary ? `Context from recent conversations: ${conversationSummary}` : ''}

Generate ONE inspiring, thought-provoking quote from a historical or modern figure (philosopher, leader, author, scientist, entrepreneur, artist, etc.) that relates to these topics.

Requirements:
- Choose a less common, memorable quote when possible
- The quote should feel relevant and insightful given the themes
- Mix between historical figures (ancient to 20th century) and modern figures
- The quote should be authentic and verifiable

Format your response EXACTLY as follows (use this exact format, nothing else):
QUOTE: "[The exact quote text]"
AUTHOR: [Full name of the person]
CONTEXT: [One brief sentence explaining why this quote is relevant to the themes]

Example format:
QUOTE: "The mind is not a vessel to be filled, but a fire to be kindled."
AUTHOR: Plutarch
CONTEXT: A reminder that learning is about sparking curiosity, not just accumulating information.`;
}

export function buildSummaryPrompt(conversations) {
    return `Analyze these recent AI conversation titles/topics and identify the main themes:

${conversations.map((c, i) => `${i + 1}. ${c.title || c.name || 'Untitled conversation'}`).join('\n')}

List 3-5 main themes or topics from these conversations in a comma-separated format.
Only output the themes, nothing else.`;
}

export function parseQuoteResponse(response) {
    try {
        // Extract quote
        const quoteMatch = response.match(/QUOTE:\s*"([^"]+)"/i);
        const quote = quoteMatch ? quoteMatch[1].trim() : null;

        // Extract author
        const authorMatch = response.match(/AUTHOR:\s*([^\n]+)/i);
        const author = authorMatch ? authorMatch[1].trim() : null;

        // Extract context
        const contextMatch = response.match(/CONTEXT:\s*([^\n]+)/i);
        const context = contextMatch ? contextMatch[1].trim() : null;

        if (!quote || !author) {
            return null;
        }

        return { quote, author, context };
    } catch (error) {
        console.error('Failed to parse quote response:', error);
        return null;
    }
}

export function extractThemes(themesResponse) {
    // Clean up the response and split by common delimiters
    const cleaned = themesResponse
        .replace(/^\d+\.\s*/gm, '') // Remove numbered list prefixes
        .replace(/^[-•]\s*/gm, '')  // Remove bullet points
        .trim();

    // Split by comma, newline, or semicolon
    const themes = cleaned
        .split(/[,\n;]+/)
        .map(t => t.trim())
        .filter(t => t.length > 0 && t.length < 100); // Filter out empty or too long items

    return themes.slice(0, 5); // Max 5 themes
}
