// apps/cli/test/services/openai.test.ts
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockOn, mockFinalResponse, mockStream } = vi.hoisted(() => ({
	mockOn: vi.fn(),
	mockFinalResponse: vi.fn(),
	mockStream: vi.fn(),
}));

vi.mock("openai", () => ({
	// biome-ignore lint/complexity/useArrowFunction: must be a constructable function
	default: vi.fn().mockImplementation(function () {
		return { responses: { stream: mockStream } };
	}),
}));

import { streamChatResponse } from "../../source/services/openai.js";

function getDeltaHandler(): (event: { delta: string }) => void {
	const call = mockOn.mock.calls.find(
		([event]) => event === "response.output_text.delta",
	);
	if (!call) throw new Error("No delta handler registered");
	return call[1] as (event: { delta: string }) => void;
}

describe("streamChatResponse", () => {
	beforeEach(() => {
		mockOn.mockReset();
		mockFinalResponse.mockReset();
		mockStream.mockReset();
		mockStream.mockReturnValue({
			on: mockOn,
			finalResponse: mockFinalResponse,
		});
		mockFinalResponse.mockResolvedValue(undefined);
	});

	it("calls onDelta for each response.output_text.delta event", async () => {
		const onDelta = vi.fn();
		const promise = streamChatResponse("Hello", { onDelta });

		const handler = getDeltaHandler();
		handler({ delta: "Hi" });
		handler({ delta: " there" });

		await promise;

		expect(onDelta).toHaveBeenCalledTimes(2);
		expect(onDelta).toHaveBeenNthCalledWith(1, "Hi");
		expect(onDelta).toHaveBeenNthCalledWith(2, " there");
	});

	it("resolves after finalResponse completes", async () => {
		let resolved = false;
		let resolveFinally!: () => void;
		mockFinalResponse.mockImplementation(
			() =>
				new Promise<void>((resolve) => {
					resolveFinally = resolve;
				}),
		);

		const promise = streamChatResponse("Hello", { onDelta: vi.fn() }).then(
			() => {
				resolved = true;
			},
		);

		expect(resolved).toBe(false);
		resolveFinally();
		await promise;
		expect(resolved).toBe(true);
	});

	it("propagates errors thrown by the stream runner", async () => {
		mockFinalResponse.mockRejectedValue(new Error("Stream failed"));
		await expect(
			streamChatResponse("Hello", { onDelta: vi.fn() }),
		).rejects.toThrow("Stream failed");
	});

	it("passes the model option to stream when provided", async () => {
		await streamChatResponse("Hello", {
			onDelta: vi.fn(),
			model: "custom-model",
		});
		expect(mockStream).toHaveBeenCalledWith(
			expect.objectContaining({ model: "custom-model" }),
		);
	});
});
