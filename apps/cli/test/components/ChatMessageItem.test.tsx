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
});
