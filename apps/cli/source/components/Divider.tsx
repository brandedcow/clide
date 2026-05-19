import { Text } from "ink";
import { useTerminalWidth } from "../hooks/useTerminalWidth.js";

export default function Divider() {
	const cols = useTerminalWidth() - 2;
	return <Text dimColor>{"─".repeat(Math.max(2, cols))}</Text>;
}
