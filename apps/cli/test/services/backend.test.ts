import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	fetchModelInfo,
	streamChatResponse,
} from "../../source/services/backend.js";

const { mockCreate } = vi.hoisted(() => ({
	mockCreate: vi.fn(),
}));

vi.mock("openai", () => ({
	// biome-ignore lint/complexity/useArrowFunction: must be a constructable function
	default: vi.fn().mockImplementation(function () {
		return {
			chat: {
				completions: {
					create: mockCreate,
				},
			},
		};
	}),
}));

const MODEL_INFO = {
	name: "qwen3",
	digest: "abc123",
	family: "qwen",
	parameter_size: "27B",
	quantization_level: "Q4_K_M",
	context_length: 32768,
	size_bytes: 15_000_000_000,
};

describe("fetchModelInfo", () => {
	beforeEach(() => {
		vi.stubGlobal("fetch", vi.fn());
	});
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("returns parsed ModelInfo on 200 response", async () => {
		vi.mocked(fetch).mockResolvedValue(
			new Response(JSON.stringify(MODEL_INFO), { status: 200 }),
		);
		const result = await fetchModelInfo("qwen3");
		expect(result).toEqual(MODEL_INFO);
		expect(vi.mocked(fetch)).toHaveBeenCalledWith(
			"http://localhost:8000/models/qwen3",
			expect.objectContaining({ signal: expect.any(AbortSignal) }),
		);
	});

	it("returns null on non-ok response", async () => {
		vi.mocked(fetch).mockResolvedValue(
			new Response("Not Found", { status: 404 }),
		);
		expect(await fetchModelInfo("qwen3")).toBeNull();
	});

	it("throws on network error", async () => {
		vi.mocked(fetch).mockRejectedValue(new Error("Network failure"));
		await expect(fetchModelInfo("qwen3")).rejects.toThrow("Network failure");
	});

	it("throws on abort (timeout)", async () => {
		vi.mocked(fetch).mockRejectedValue(
			new DOMException("The operation was aborted", "AbortError"),
		);
		await expect(fetchModelInfo("qwen3")).rejects.toThrow();
	});

	it("encodes the model name in the URL", async () => {
		vi.mocked(fetch).mockResolvedValue(new Response("", { status: 404 }));
		await fetchModelInfo("org/model:tag");
		expect(vi.mocked(fetch)).toHaveBeenCalledWith(
			expect.stringContaining("org%2Fmodel%3Atag"),
			expect.any(Object),
		);
	});

	it("uses BACKEND_URL env var when set", async () => {
		vi.unstubAllGlobals();
		vi.resetModules();
		// biome-ignore lint/complexity/useLiteralKeys: must use index signature access for process.env in this TypeScript config
		process.env["BACKEND_URL"] = "http://custom:9999";
		try {
			const { fetchModelInfo: freshFetch } = await import(
				"../../source/services/backend.js"
			);
			vi.stubGlobal(
				"fetch",
				vi.fn().mockResolvedValue(new Response("", { status: 404 })),
			);
			await freshFetch("test-model");
			expect(vi.mocked(fetch)).toHaveBeenCalledWith(
				"http://custom:9999/models/test-model",
				expect.any(Object),
			);
		} finally {
			// biome-ignore lint/complexity/useLiteralKeys: must use index signature access for process.env in this TypeScript config
			delete process.env["BACKEND_URL"];
			vi.resetModules();
		}
	});
});

describe("streamChatResponse", () => {
	beforeEach(() => {
		mockCreate.mockReset();
	});

	it("correctly handles stream chunks and triggers callbacks", async () => {
		const chunks = [
			{
				choices: [
					{
						delta: {
							content: "Hello",
							reasoning_content: "Thought 1",
						},
					},
				],
			},
			{
				choices: [
					{
						delta: {
							content: " world",
							reasoning: "Thought 2",
						},
					},
				],
			},
		];

		mockCreate.mockResolvedValue(chunks);

		const onDelta = vi.fn();
		const onReasoningDelta = vi.fn();

		await streamChatResponse([{ role: "user", content: "Hi" }], {
			onDelta,
			onReasoningDelta,
		});

		expect(onDelta).toHaveBeenNthCalledWith(1, "Hello");
		expect(onDelta).toHaveBeenNthCalledWith(2, " world");
		expect(onReasoningDelta).toHaveBeenNthCalledWith(1, "Thought 1");
		expect(onReasoningDelta).toHaveBeenNthCalledWith(2, "Thought 2");
	});
});
