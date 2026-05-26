import type { components } from "@clide/schema";
import OpenAI from "openai";

type ModelInfo = components["schemas"]["OllamaModelInfo"];

// biome-ignore lint/complexity/useLiteralKeys: must use index signature access for process.env in this TypeScript config
const BACKEND_BASE_URL = process.env["BACKEND_URL"] ?? "http://localhost:8000";
const FETCH_TIMEOUT_MS = 2000;

export const defaultModel = "qwen3.6:27b-mlx";

export type StreamChatOptions = {
	onDelta: (delta: string) => void;
	onReasoningDelta?: (delta: string) => void;
	model?: string;
	systemPrompt?: string;
};

const chatClient = new OpenAI({
	apiKey: "ollama",
	// eslint-disable-next-line @typescript-eslint/naming-convention -- OpenAI SDK option name
	baseURL: `${BACKEND_BASE_URL}/v1`,
});

export async function streamChatResponse(
	messages: Array<{ role: "user" | "assistant"; content: string }>,
	options: StreamChatOptions,
): Promise<void> {
	const allMessages = options.systemPrompt
		? [{ role: "system" as const, content: options.systemPrompt }, ...messages]
		: messages;

	const stream = await chatClient.chat.completions.create({
		model: options.model ?? defaultModel,
		messages: allMessages,
		stream: true,
	});
	for await (const chunk of stream) {
		const delta = chunk.choices[0]?.delta?.content;
		if (delta != null) options.onDelta(delta);

		const deltaExt = chunk.choices[0]?.delta as {
			reasoning_content?: string;
			reasoning?: string;
		};
		const reasoningDelta = deltaExt?.reasoning_content ?? deltaExt?.reasoning;
		if (reasoningDelta != null) {
			options.onReasoningDelta?.(reasoningDelta as string);
		}
	}
}

export async function fetchModelInfo(model: string): Promise<ModelInfo | null> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
	try {
		const response = await fetch(
			`${BACKEND_BASE_URL}/models/${encodeURIComponent(model)}`,
			{ signal: controller.signal },
		);
		if (!response.ok) return null;
		return (await response.json()) as ModelInfo;
	} finally {
		clearTimeout(timer);
	}
}

export async function fetchModelList(): Promise<string[]> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
	try {
		const response = await fetch(`${BACKEND_BASE_URL}/models/`, {
			signal: controller.signal,
		});
		if (!response.ok) throw new Error(`Backend error: ${response.status}`);
		return (await response.json()) as string[];
	} finally {
		clearTimeout(timer);
	}
}
