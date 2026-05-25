import { Text } from "ink";
import { render } from "ink-testing-library";
import { SWRConfig } from "swr";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../source/hooks/useTerminalWidth.js", () => ({
	useTerminalWidth: vi.fn().mockReturnValue(80),
}));

vi.mock("ink", async (importOriginal) => {
	const actual = await importOriginal<typeof import("ink")>();
	return {
		...actual,
		measureElement: vi.fn().mockReturnValue({ width: 80, height: 1 }),
	};
});

const { mockFetchModelInfo } = vi.hoisted(() => ({
	mockFetchModelInfo: vi.fn(),
}));

vi.mock("../../source/services/backend.js", () => ({
	fetchModelInfo: mockFetchModelInfo,
}));

import { useModelInfo } from "../../source/hooks/useModelInfo.js";

const BASE_MODEL_INFO = {
	name: "qwen3",
	digest: "abc123",
	family: "qwen",
	parameter_size: "27B",
	quantization_level: "Q4_K_M",
	context_length: 32768,
	size_bytes: 15_000_000_000,
};

function TestComponent({ model }: { model: string }) {
	const state = useModelInfo(model);
	if (state.status === "success") {
		return <Text>{`success:${state.data?.name ?? "null"}`}</Text>;
	}
	if (state.status === "error") {
		return <Text>{`error:${state.message}`}</Text>;
	}
	return <Text>loading</Text>;
}

function renderWithFreshCache(model: string) {
	return render(
		<SWRConfig value={{ provider: () => new Map() }}>
			<TestComponent model={model} />
		</SWRConfig>,
	);
}

describe("useModelInfo", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("starts in loading state", () => {
		mockFetchModelInfo.mockResolvedValue(null);
		const { lastFrame } = renderWithFreshCache("test-model");
		expect(lastFrame()).toContain("loading");
	});

	it("transitions to success with model data when fetchModelInfo resolves", async () => {
		mockFetchModelInfo.mockResolvedValue(BASE_MODEL_INFO);
		const { lastFrame } = renderWithFreshCache("test-model");
		await vi.waitFor(() => {
			expect(lastFrame()).toContain("success:qwen3");
		});
	});

	it("transitions to success with null when fetchModelInfo resolves with null", async () => {
		mockFetchModelInfo.mockResolvedValue(null);
		const { lastFrame } = renderWithFreshCache("test-model");
		await vi.waitFor(() => {
			expect(lastFrame()).toContain("success:null");
		});
	});

	it("transitions to error when fetchModelInfo rejects", async () => {
		mockFetchModelInfo.mockRejectedValue(new TypeError("fetch failed"));
		const { lastFrame } = renderWithFreshCache("test-model");
		await vi.waitFor(() => {
			expect(lastFrame()).toContain("error:fetch failed");
		});
	});

	it("calls fetchModelInfo with the provided model name", async () => {
		mockFetchModelInfo.mockResolvedValue(null);
		renderWithFreshCache("my-model");
		await vi.waitFor(() => {
			expect(mockFetchModelInfo).toHaveBeenCalledWith("my-model");
		});
	});
});
