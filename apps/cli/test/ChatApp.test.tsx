// apps/cli/test/ChatApp.test.tsx
import { render } from "ink-testing-library";
import { SWRConfig } from "swr";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../source/hooks/useTerminalWidth.js", () => ({
	useTerminalWidth: vi.fn().mockReturnValue(80),
}));

vi.mock("ink", async (importOriginal) => {
	const actual = await importOriginal<typeof import("ink")>();
	return {
		...actual,
		measureElement: vi.fn().mockReturnValue({ width: 80, height: 1 }),
	};
});

const { mockFetchModelInfo, mockStreamChatResponse } = vi.hoisted(() => ({
	mockFetchModelInfo: vi.fn(),
	mockStreamChatResponse: vi.fn(),
}));

vi.mock("../source/services/backend.js", () => ({
	defaultModel: "test-model",
	fetchModelInfo: mockFetchModelInfo,
	streamChatResponse: mockStreamChatResponse,
	fetchModelList: vi.fn().mockResolvedValue([]),
}));

import ChatApp from "../source/ChatApp.js";

function renderApp() {
	return render(
		<SWRConfig value={{ provider: () => new Map() }}>
			<ChatApp />
		</SWRConfig>,
	);
}

async function typeAndSubmit(stdin: NodeJS.WritableStream, text: string) {
	stdin.write(text);
	await new Promise((resolve) => setTimeout(resolve, 0));
	stdin.write("\r");
}

describe("ChatApp", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mockFetchModelInfo.mockResolvedValue(null);
		mockStreamChatResponse.mockResolvedValue(undefined);
	});

	it("renders welcome banner on mount", () => {
		const { lastFrame } = renderApp();
		expect(lastFrame()).toContain("Welcome! Type a message to start.");
	});

	it("calls fetchModelInfo with defaultModel on mount", async () => {
		renderApp();
		await vi.waitFor(() => {
			expect(mockFetchModelInfo).toHaveBeenCalledWith("test-model");
		});
	});

	it("displays model name after fetchModelInfo resolves", async () => {
		mockFetchModelInfo.mockResolvedValue({
			name: "qwen3",
			digest: "abc",
			family: null,
			parameter_size: "27B",
			quantization_level: null,
			context_length: null,
			size_bytes: null,
		});
		const { lastFrame } = renderApp();
		await vi.waitFor(() => {
			expect(lastFrame()).toContain("qwen3");
		});
	});

	it("adds user message to history on submit", async () => {
		const { stdin, lastFrame } = renderApp();
		await typeAndSubmit(stdin, "Hello");
		await vi.waitFor(() => {
			expect(lastFrame()).toContain("❯");
			expect(lastFrame()).toContain("Hello");
		});
	});

	it("calls streamChatResponse with the submitted input", async () => {
		const { stdin } = renderApp();
		await typeAndSubmit(stdin, "Test message");
		await vi.waitFor(() => {
			expect(mockStreamChatResponse).toHaveBeenCalledWith(
				[{ role: "user", content: "Test message" }],
				expect.objectContaining({ onDelta: expect.any(Function) }),
			);
		});
	});

	it("accumulates delta tokens into the assistant reply", async () => {
		mockStreamChatResponse.mockImplementation(
			async (
				_messages: Array<{ role: string; content: string }>,
				{ onDelta }: { onDelta: (d: string) => void },
			) => {
				onDelta("Partial ");
				onDelta("response");
			},
		);
		const { stdin, lastFrame } = renderApp();
		await typeAndSubmit(stdin, "Hello");
		await vi.waitFor(() => {
			expect(lastFrame()).toContain("⏺");
			expect(lastFrame()).toContain("Partial response");
		});
	});

	it("clears streaming state after stream completes", async () => {
		let resolveStream!: () => void;
		mockStreamChatResponse.mockImplementation(
			async (
				_messages: Array<{ role: string; content: string }>,
				{ onDelta }: { onDelta: (d: string) => void },
			) => {
				onDelta("streaming token");
				await new Promise<void>((resolve) => {
					resolveStream = resolve;
				});
			},
		);
		const { stdin, lastFrame } = renderApp();
		await typeAndSubmit(stdin, "Hello");

		await vi.waitFor(() => {
			expect(lastFrame()).toContain("streaming token");
		});

		resolveStream();

		await vi.waitFor(() => {
			expect(lastFrame()).toContain("⏺");
			expect(lastFrame()).toContain("streaming token");
		});
	});

	it("ignores submit while a request is in flight", async () => {
		let resolveFirst!: () => void;
		mockStreamChatResponse.mockImplementationOnce(
			() =>
				new Promise<void>((resolve) => {
					resolveFirst = resolve;
				}),
		);

		const { stdin } = renderApp();

		await typeAndSubmit(stdin, "First message");
		await vi.waitFor(() => {
			expect(mockStreamChatResponse).toHaveBeenCalledTimes(1);
		});

		await typeAndSubmit(stdin, "Second message");
		expect(mockStreamChatResponse).toHaveBeenCalledTimes(1);

		resolveFirst();
	});

	it("shows error message in history when streamChatResponse rejects", async () => {
		mockStreamChatResponse.mockRejectedValue(new Error("Connection refused"));
		const { stdin, lastFrame } = renderApp();
		await typeAndSubmit(stdin, "Hello");
		await vi.waitFor(() => {
			expect(lastFrame()).toContain("Error: Connection refused");
		});
	});

	it("shows backend error notice in banner when fetchModelInfo rejects", async () => {
		mockFetchModelInfo.mockRejectedValue(new TypeError("fetch failed"));
		const { lastFrame } = renderApp();
		await vi.waitFor(() => {
			expect(lastFrame()).toContain("⚠ fetch failed");
		});
	});

	it("shows TypeError from streamChatResponse as inline error message, not banner error", async () => {
		mockStreamChatResponse.mockRejectedValue(new TypeError("fetch failed"));
		const { stdin, lastFrame } = renderApp();
		await typeAndSubmit(stdin, "Hello");
		await vi.waitFor(() => {
			expect(lastFrame()).toContain("Error: fetch failed");
		});
	});

	it("does not call streamChatResponse for empty input", async () => {
		const { stdin } = renderApp();
		stdin.write("\r");
		await vi.waitFor(() => {
			expect(mockStreamChatResponse).not.toHaveBeenCalled();
		});
	});

	it("does not call streamChatResponse for whitespace-only input", async () => {
		const { stdin } = renderApp();
		await typeAndSubmit(stdin, "   ");
		await vi.waitFor(() => {
			expect(mockStreamChatResponse).not.toHaveBeenCalled();
		});
	});
});
