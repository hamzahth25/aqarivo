// Optional settings. Without both values, smart search uses keywords only.
// Read on each call so tests can change them.
export function getGeminiConfig() {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const model = process.env.GEMINI_MODEL?.trim();

    return apiKey && model ? { apiKey, model } : null;
}
