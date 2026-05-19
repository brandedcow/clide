import { Box, type DOMElement, measureElement, Text } from "ink";
import type { ReactNode } from "react";
import { useLayoutEffect, useRef, useState } from "react";
import { useTerminalWidth } from "../hooks/useTerminalWidth.js";

type Props = {
	title: string;
	children?: ReactNode;
};

export default function LabelBox({ title, children }: Props) {
	const terminalWidth = useTerminalWidth();
	const ref = useRef<DOMElement>(null);
	const [boxWidth, setBoxWidth] = useState(terminalWidth);

	useLayoutEffect(() => {
		if (!ref.current) return;
		const { width } = measureElement(ref.current);
		setBoxWidth(width > 0 ? width : terminalWidth);
	}, [terminalWidth]);

	// ╭─ title fill─╮  →  3 + title.length + 1 + fill + 2 = boxWidth
	const fill = "─".repeat(Math.max(0, boxWidth - 6 - title.length));
	const topBorder = `╭─ ${title} ${fill}─╮`;

	return (
		<Box ref={ref} flexDirection="column" width="100%">
			<Text>{topBorder}</Text>
			<Box
				borderStyle="round"
				borderTop={false}
				paddingX={1}
				flexDirection="column"
			>
				{children}
			</Box>
		</Box>
	);
}
