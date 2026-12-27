import { z } from "zod";

import { getGeminiConfig } from "../config/gemini";

const API_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const TIMEOUT_MS = 8000;

export type AiFailure =
    | "provider_not_configured"
    | "rate_limited"
    | "timeout"
    | "provider_error"
    | "invalid_response";

export class AiError extends Error {
    constructor(public reason: AiFailure) {
        super(reason);
        this.name = "AiError";
    }
}

// Only the parts of Gemini's reply that we use
const replySchema = z.object({
    candidates: z.array(z.object({
        finishReason: z.literal("STOP"),
        content: z.object({
            parts: z.array(z.object({ text: z.string().optional() }))
        })
    })).min(1)
});

function readJsonAnswer(reply: unknown): unknown {
    const parsed = replySchema.safeParse(reply);
    if (!parsed.success) throw new AiError("invalid_response");

    const text = parsed.data.candidates[0].content.parts
        .map(part => part.text ?? "")
        .join("");

    try {
        return JSON.parse(text);
    } catch {
        throw new AiError("invalid_response");
    }
}

// Ask Gemini for a JSON answer. The caller must still validate the content.
export async function askGeminiForJson(
    instructions: string,
    userText: string
): Promise<unknown> {
    const config = getGeminiConfig();
    if (!config) throw new AiError("provider_not_configured");

    try {
        const response = await fetch(
            `${API_URL}/${encodeURIComponent(config.model)}:generateContent`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    // A header keeps the key out of URLs and logs
                    "x-goog-api-key": config.apiKey
                },
                body: JSON.stringify({
                    systemInstruction: { parts: [{ text: instructions }] },
                    contents: [{ role: "user", parts: [{ text: userText }] }],
                    generationConfig: { responseMimeType: "application/json" }
                }),
                signal: AbortSignal.timeout(TIMEOUT_MS)
            }
        );

        if (response.status === 429) throw new AiError("rate_limited");
        if (!response.ok) throw new AiError("provider_error");

        const reply = await response.json().catch(error => {
            // A timeout can also happen while the body is arriving
            if (error instanceof SyntaxError) throw new AiError("invalid_response");
            throw error;
        });

        return readJsonAnswer(reply);
    } catch (error) {
        if (error instanceof AiError) throw error;
        if (error instanceof Error && error.name === "TimeoutError") {
            throw new AiError("timeout");
        }
        throw new AiError("provider_error");
    }
}
