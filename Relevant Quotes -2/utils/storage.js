// Storage utilities for Chrome extension

const STORAGE_KEYS = {
  QUOTE_POOL: 'quotePool',
  PLATFORM_STATUS: 'platformStatus',
  LAST_REFRESH: 'lastRefresh',
  SETTINGS: 'settings'
};

const MAX_POOL_SIZE = 20;
const MIN_POOL_SIZE = 5;

// ============ Quote Pool Management ============

export async function getQuotePool() {
  const result = await chrome.storage.local.get(STORAGE_KEYS.QUOTE_POOL);
  return result[STORAGE_KEYS.QUOTE_POOL] || [];
}

export async function setQuotePool(pool) {
  await chrome.storage.local.set({ [STORAGE_KEYS.QUOTE_POOL]: pool });
}

export async function addQuote(quoteData) {
  const pool = await getQuotePool();
  
  // Check for duplicates (same quote text)
  const isDuplicate = pool.some(q => 
    q.quote.toLowerCase().trim() === quoteData.quote.toLowerCase().trim()
  );
  
  if (isDuplicate) {
    return { added: false, reason: 'duplicate' };
  }
  
  // Add new quote with metadata
  const newQuote = {
    ...quoteData,
    id: Date.now().toString(),
    timestamp: Date.now(),
    shown: false
  };
  
  pool.unshift(newQuote);
  
  // Trim pool if exceeds max size
  if (pool.length > MAX_POOL_SIZE) {
    pool.pop();
  }
  
  await setQuotePool(pool);
  return { added: true, quote: newQuote };
}

export async function getRandomQuote() {
  let pool = await getQuotePool();
  
  if (pool.length === 0) {
    return null;
  }
  
  // Get unshown quotes
  let unshownQuotes = pool.filter(q => !q.shown);
  
  // If all shown, reset all to unshown
  if (unshownQuotes.length === 0) {
    pool = pool.map(q => ({ ...q, shown: false }));
    unshownQuotes = pool;
    await setQuotePool(pool);
  }
  
  // Pick a random unshown quote
  const randomIndex = Math.floor(Math.random() * unshownQuotes.length);
  const selectedQuote = unshownQuotes[randomIndex];
  
  // Mark as shown
  pool = pool.map(q => 
    q.id === selectedQuote.id ? { ...q, shown: true } : q
  );
  await setQuotePool(pool);
  
  return selectedQuote;
}

export async function hasUniqueQuotes() {
  const pool = await getQuotePool();
  const unshownQuotes = pool.filter(q => !q.shown);
  return unshownQuotes.length >= MIN_POOL_SIZE;
}

export async function getPoolStats() {
  const pool = await getQuotePool();
  return {
    total: pool.length,
    shown: pool.filter(q => q.shown).length,
    unshown: pool.filter(q => !q.shown).length,
    byPlatform: {
      chatgpt: pool.filter(q => q.platform === 'chatgpt').length,
      claude: pool.filter(q => q.platform === 'claude').length,
      gemini: pool.filter(q => q.platform === 'gemini').length,
      default: pool.filter(q => q.platform === 'default').length
    }
  };
}

// ============ Platform Status Management ============

export async function getPlatformStatus() {
  const result = await chrome.storage.local.get(STORAGE_KEYS.PLATFORM_STATUS);
  return result[STORAGE_KEYS.PLATFORM_STATUS] || {
    chatgpt: { available: false, lastCheck: null, error: null },
    claude: { available: false, lastCheck: null, error: null },
    gemini: { available: false, lastCheck: null, error: null }
  };
}

export async function setPlatformStatus(platform, status) {
  const currentStatus = await getPlatformStatus();
  currentStatus[platform] = {
    ...currentStatus[platform],
    ...status,
    lastCheck: Date.now()
  };
  await chrome.storage.local.set({ [STORAGE_KEYS.PLATFORM_STATUS]: currentStatus });
}

export async function updatePlatformAvailability(platform, available, error = null) {
  await setPlatformStatus(platform, { available, error });
}

// ============ Refresh Timing ============

export async function getLastRefresh() {
  const result = await chrome.storage.local.get(STORAGE_KEYS.LAST_REFRESH);
  return result[STORAGE_KEYS.LAST_REFRESH] || null;
}

export async function setLastRefresh(timestamp = Date.now()) {
  await chrome.storage.local.set({ [STORAGE_KEYS.LAST_REFRESH]: timestamp });
}

export async function shouldRefresh() {
  const lastRefresh = await getLastRefresh();
  if (!lastRefresh) return true;
  
  const hasUnique = await hasUniqueQuotes();
  const intervalMs = hasUnique ? 3 * 60 * 60 * 1000 : 15 * 60 * 1000; // 3 hours or 15 min
  
  return Date.now() - lastRefresh > intervalMs;
}

// ============ Settings ============

export async function getSettings() {
  const result = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  return result[STORAGE_KEYS.SETTINGS] || {
    enabledPlatforms: ['chatgpt', 'claude', 'gemini'],
    refreshIntervalHours: 3,
    minRefreshMinutes: 15
  };
}

export async function setSettings(settings) {
  await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: settings });
}

// ============ Export constants ============

export { STORAGE_KEYS, MAX_POOL_SIZE, MIN_POOL_SIZE };
