import { describe, expect, it, vi } from "vitest";

vi.mock("ink", () => ({ render: vi.fn() }));
vi.mock("../../source/ChatApp.js", () => ({ default: vi.fn() }));
vi.mock("../../source/errors/ErrorBoundary.js", () => ({ default: vi.fn() }));
vi.mock("../../source/errors/handler.js", () => ({
	handleFatalError: vi.fn(),
}));

describe("cli process listeners", () => {
	it("registers uncaughtException and unhandledRejection handlers", async () => {
		const beforeUncaught = process.listenerCount("uncaughtException");
		const beforeUnhandled = process.listenerCount("unhandledRejection");

		await import("../../source/cli.js");

		expect(process.listenerCount("uncaughtException")).toBeGreaterThan(
			beforeUncaught,
		);
		expect(process.listenerCount("unhandledRejection")).toBeGreaterThan(
			beforeUnhandled,
		);
	});
});
