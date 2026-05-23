// apps/cli/test/components/WelcomeBanner.test.tsx
import { render } from "ink-testing-library";
import { describe, expect, it, vi } from "vitest";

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

import type { components } from "@clide/schema";
import WelcomeBanner from "../../source/components/WelcomeBanner.js";
import type { AsyncState } from "../../source/types.js";

type ModelInfo = components["schemas"]["OllamaModelInfo"];

const BASE_INFO: ModelInfo = {
	name: "qwen3",
	digest: "abc123",
	family: "qwen",
	parameter_size: "27B",
	quantization_level: "Q4_K_M",
	context_length: 32768,
	size_bytes: 15_000_000_000,
};

const loading: AsyncState<ModelInfo | null> = { status: "loading" };
const success = (data: ModelInfo | null): AsyncState<ModelInfo | null> => ({
	status: "success",
	data,
});
const error = (message: string): AsyncState<ModelInfo | null> => ({
	status: "error",
	message,
});

describe("WelcomeBanner", () => {
	it("shows welcome text in all states", () => {
		for (const state of [
			loading,
			success(BASE_INFO),
			success(null),
			error("oops"),
		]) {
			const { lastFrame } = render(<WelcomeBanner modelState={state} />);
			expect(lastFrame()).toContain("Welcome! Type a message to start.");
		}
	});

	it("shows loading text while in loading state", () => {
		const { lastFrame } = render(<WelcomeBanner modelState={loading} />);
		expect(lastFrame()).toContain("Loading model info");
	});

	it("shows unavailable notice when success but data is null", () => {
		const { lastFrame } = render(<WelcomeBanner modelState={success(null)} />);
		expect(lastFrame()).toContain("Model info unavailable");
	});

	it("shows backend error notice when state is error", () => {
		const { lastFrame } = render(
			<WelcomeBanner modelState={error("Backend unavailable")} />,
		);
		expect(lastFrame()).toContain("⚠ Backend unavailable");
	});

	it("shows error message, not model info, when state is error even if data would be available", () => {
		const { lastFrame } = render(
			<WelcomeBanner modelState={error("Backend unavailable")} />,
		);
		expect(lastFrame()).toContain("⚠ Backend unavailable");
		expect(lastFrame()).not.toContain("qwen3");
	});

	it("shows model name when state is success with data", () => {
		const { lastFrame } = render(
			<WelcomeBanner modelState={success(BASE_INFO)} />,
		);
		expect(lastFrame()).toContain("qwen3");
	});

	it("shows parameter_size", () => {
		const { lastFrame } = render(
			<WelcomeBanner modelState={success(BASE_INFO)} />,
		);
		expect(lastFrame()).toContain("27B");
	});

	it("shows quantization_level", () => {
		const { lastFrame } = render(
			<WelcomeBanner modelState={success(BASE_INFO)} />,
		);
		expect(lastFrame()).toContain("Q4_K_M");
	});

	it("formats context_length >= 1000 as Xk ctx", () => {
		const { lastFrame } = render(
			<WelcomeBanner
				modelState={success({ ...BASE_INFO, context_length: 32768 })}
			/>,
		);
		expect(lastFrame()).toContain("33k ctx");
	});

	it("formats context_length < 1000 as raw number", () => {
		const { lastFrame } = render(
			<WelcomeBanner
				modelState={success({ ...BASE_INFO, context_length: 512 })}
			/>,
		);
		expect(lastFrame()).toContain("512 ctx");
	});

	it("formats size_bytes as X.X GB", () => {
		const { lastFrame } = render(
			<WelcomeBanner modelState={success(BASE_INFO)} />,
		);
		expect(lastFrame()).toContain("15.0 GB");
	});

	it("omits context_length when null", () => {
		const { lastFrame } = render(
			<WelcomeBanner
				modelState={success({ ...BASE_INFO, context_length: null })}
			/>,
		);
		expect(lastFrame()).not.toContain("ctx");
	});

	it("omits size_bytes when null", () => {
		const { lastFrame } = render(
			<WelcomeBanner
				modelState={success({ ...BASE_INFO, size_bytes: null })}
			/>,
		);
		expect(lastFrame()).not.toContain("GB");
	});
});
