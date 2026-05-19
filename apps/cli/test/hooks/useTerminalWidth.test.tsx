import { expect, test } from "vitest";
import { render } from "ink-testing-library";
import { Text } from "ink";
import { useTerminalWidth } from "../../source/hooks/useTerminalWidth.js";

function WidthDisplay() {
	const width = useTerminalWidth();
	return <Text>{String(width)}</Text>;
}

test("returns a positive integer of at least 4", () => {
	const { lastFrame } = render(<WidthDisplay />);
	const value = Number(lastFrame());
	expect(Number.isInteger(value)).toBe(true);
	expect(value).toBeGreaterThanOrEqual(4);
});
