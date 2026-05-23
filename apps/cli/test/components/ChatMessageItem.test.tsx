import { render } from "ink-testing-library";
import { describe, expect, it, vi } from "vitest";
import ChatMessageItem from "../../source/components/Chat/ChatMessageItem.js";

describe("ChatMessageItem", () => {
	it("renders user message with ❯ prefix", () => {
		const { lastFrame } = render(
			// biome-ignore lint/a11y/useValidAriaRole: role is a custom component prop
			<ChatMessageItem id="1" role="user" content="Hello" />,
		);
		expect(lastFrame()).toContain("❯");
		expect(lastFrame()).toContain("Hello");
	});

	it("renders assistant message with ⏺ prefix", () => {
		const { lastFrame } = render(
			// biome-ignore lint/a11y/useValidAriaRole: role is a custom component prop
			<ChatMessageItem id="2" role="assistant" content="World" />,
		);
		expect(lastFrame()).toContain("⏺");
		expect(lastFrame()).toContain("World");
	});

	it("does not use ❯ prefix for assistant messages", () => {
		const { lastFrame } = render(
			// biome-ignore lint/a11y/useValidAriaRole: role is a custom component prop
			<ChatMessageItem id="2" role="assistant" content="World" />,
		);
		expect(lastFrame()).not.toContain("❯");
	});

	it("does not use ⏺ prefix for user messages", () => {
		const { lastFrame } = render(
			// biome-ignore lint/a11y/useValidAriaRole: role is a custom component prop
			<ChatMessageItem id="1" role="user" content="Hello" />,
		);
		expect(lastFrame()).not.toContain("⏺");
	});

	it("renders assistant message with ⏺ prefix when isResponding is true", () => {
		vi.useFakeTimers();
		try {
			const { lastFrame } = render(
				// biome-ignore lint/a11y/useValidAriaRole: role is a custom component prop
				<ChatMessageItem
					id="3"
					role="assistant"
					content="Thinking..."
					isResponding={true}
				/>,
			);
			expect(lastFrame()).toContain("⏺");
			expect(lastFrame()).toContain("Thinking...");

			// Advance timer by 500ms
			vi.advanceTimersByTime(500);
			expect(lastFrame()).toContain("⏺");
		} finally {
			vi.useRealTimers();
		}
	});

	it("renders detailed reasoning in a vertical left bordered layout", () => {
		const { lastFrame } = render(
			// biome-ignore lint/a11y/useValidAriaRole: role is a custom component prop
			<ChatMessageItem
				id="4"
				role="assistant"
				content="Final Answer"
				reasoning="Step 1: Check constraints. Step 2: Write code."
				reasoningDuration={4}
			/>,
		);
		expect(lastFrame()).toContain("Thought for 4s");
		expect(lastFrame()).toContain(
			"Step 1: Check constraints. Step 2: Write code.",
		);
		expect(lastFrame()).toContain("Final Answer");
	});

	it("counts elapsed seconds while responding with no content", async () => {
		vi.useFakeTimers();
		try {
			const { lastFrame } = render(
				// biome-ignore lint/a11y/useValidAriaRole: role is a custom component prop
				<ChatMessageItem
					id="5"
					role="assistant"
					content=""
					reasoning="Analyzing query..."
					isResponding={true}
				/>,
			);

			expect(lastFrame()).toContain("Thinking (0s)...");

			await vi.advanceTimersByTimeAsync(1000);
			expect(lastFrame()).toContain("Thinking (1s)...");

			await vi.advanceTimersByTimeAsync(2000);
			expect(lastFrame()).toContain("Thinking (3s)...");
		} finally {
			vi.useRealTimers();
		}
	});

	it("resets elapsed seconds when a new response starts", async () => {
		vi.useFakeTimers();
		try {
			const { lastFrame, rerender } = render(
				// biome-ignore lint/a11y/useValidAriaRole: role is a custom component prop
				<ChatMessageItem
					id="6"
					role="assistant"
					content=""
					reasoning="First query..."
					isResponding={true}
				/>,
			);

			await vi.advanceTimersByTimeAsync(3000);
			expect(lastFrame()).toContain("Thinking (3s)...");

			// Complete the response
			rerender(
				// biome-ignore lint/a11y/useValidAriaRole: role is a custom component prop
				<ChatMessageItem
					id="6"
					role="assistant"
					content="Done"
					reasoning="First query..."
					isResponding={false}
				/>,
			);
			// Flush pending effects from the above rerender before starting the next response
			await vi.advanceTimersByTimeAsync(0);

			// Start new response
			rerender(
				// biome-ignore lint/a11y/useValidAriaRole: role is a custom component prop
				<ChatMessageItem
					id="6"
					role="assistant"
					content=""
					reasoning="Second query..."
					isResponding={true}
				/>,
			);

			// After 1s: should show 1s (not 4s), proving the counter reset
			await vi.advanceTimersByTimeAsync(1000);
			expect(lastFrame()).toContain("Thinking (1s)...");
		} finally {
			vi.useRealTimers();
		}
	});
});
