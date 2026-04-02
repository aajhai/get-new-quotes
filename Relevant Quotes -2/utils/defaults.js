// Default/fallback quotes when no chat history is available

export const DEFAULT_QUOTES = [
    {
        quote: "The only way to do great work is to love what you do.",
        author: "Steve Jobs",
        context: "A reminder to pursue passion in your work.",
        platform: "default",
        themes: ["work", "passion", "purpose"]
    },
    {
        quote: "In the middle of difficulty lies opportunity.",
        author: "Albert Einstein",
        context: "Challenges often contain hidden possibilities for growth.",
        platform: "default",
        themes: ["challenges", "opportunity", "growth"]
    },
    {
        quote: "The mind is not a vessel to be filled, but a fire to be kindled.",
        author: "Plutarch",
        context: "Learning is about sparking curiosity, not just accumulating information.",
        platform: "default",
        themes: ["learning", "curiosity", "education"]
    },
    {
        quote: "We are what we repeatedly do. Excellence, then, is not an act, but a habit.",
        author: "Aristotle",
        context: "Consistent practice shapes our character and abilities.",
        platform: "default",
        themes: ["habits", "excellence", "consistency"]
    },
    {
        quote: "The best time to plant a tree was 20 years ago. The second best time is now.",
        author: "Chinese Proverb",
        context: "It's never too late to start something meaningful.",
        platform: "default",
        themes: ["action", "beginnings", "time"]
    },
    {
        quote: "I have not failed. I've just found 10,000 ways that won't work.",
        author: "Thomas Edison",
        context: "Reframing failure as learning and progress.",
        platform: "default",
        themes: ["failure", "persistence", "innovation"]
    },
    {
        quote: "The greatest glory in living lies not in never falling, but in rising every time we fall.",
        author: "Nelson Mandela",
        context: "Resilience defines our character more than perfection.",
        platform: "default",
        themes: ["resilience", "perseverance", "strength"]
    },
    {
        quote: "Simplicity is the ultimate sophistication.",
        author: "Leonardo da Vinci",
        context: "True mastery often manifests as elegant simplicity.",
        platform: "default",
        themes: ["simplicity", "design", "mastery"]
    },
    {
        quote: "The only true wisdom is in knowing you know nothing.",
        author: "Socrates",
        context: "Intellectual humility opens the door to continuous learning.",
        platform: "default",
        themes: ["wisdom", "humility", "learning"]
    },
    {
        quote: "What we think, we become.",
        author: "Buddha",
        context: "Our thoughts shape our reality and identity.",
        platform: "default",
        themes: ["mindset", "thoughts", "self-development"]
    }
];

export function getRandomDefaultQuote() {
    const randomIndex = Math.floor(Math.random() * DEFAULT_QUOTES.length);
    return {
        ...DEFAULT_QUOTES[randomIndex],
        id: `default-${randomIndex}`,
        timestamp: Date.now(),
        shown: false
    };
}

export function initializeQuotePool() {
    // Return a shuffled subset of default quotes for initial pool
    const shuffled = [...DEFAULT_QUOTES].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, 5).map((q, i) => ({
        ...q,
        id: `default-${i}-${Date.now()}`,
        timestamp: Date.now(),
        shown: false
    }));
}
