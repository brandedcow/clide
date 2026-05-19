import OpenAI from "openai";

const client = new OpenAI({
	apiKey: "ollama",
	// eslint-disable-next-line @typescript-eslint/naming-convention -- OpenAI SDK option name
	baseURL: "http://localhost:11434/v1",
});

export const defaultModel = "qwen3.6:27b-coding-nvfp4";
// const defaultModel = "gpt-oss:latest";

export type StreamChatOptions = {
	/** Called for each token chunk of the assistant reply. */
	onDelta: (delta: string) => void;
	model?: string;
};

/**
 * Streams an assistant reply for the given user text (OpenAI-compatible API, e.g. Ollama).
 * Reasoning models may emit `reasoning_summary_text` first; the UI uses `output_text` deltas.
 */
export async function streamChatResponse(
	input: string,
	options: StreamChatOptions,
): Promise<void> {
	const runner = client.responses.stream({
		model: options.model ?? defaultModel,
		input,
	});

	runner.on("response.output_text.delta", (event) => {
		options.onDelta(event.delta);
	});

	await runner.finalResponse();
}
