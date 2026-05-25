import { Box, Text, useInput } from "ink";
import { useEffect, useRef, useState } from "react";

export type PickerItem = { label: string; description?: string };

type PickerProps = {
	items: PickerItem[];
	onSelect: (item: PickerItem) => void;
	onCancel: () => void;
	onTab?: (label: string) => void;
	isActive?: boolean;
};

export default function Picker({
	items,
	onSelect,
	onCancel,
	onTab,
	isActive = true,
}: PickerProps) {
	const [index, setIndex] = useState(0);
	const indexRef = useRef(0);

	const updateIndex = (next: number) => {
		setIndex(next);
		indexRef.current = next;
	};

	// biome-ignore lint/correctness/useExhaustiveDependencies: reset index when items reference changes
	useEffect(() => {
		setIndex(0);
		indexRef.current = 0;
	}, [items]);

	useInput(
		(_, key) => {
			if (items.length === 0) {
				if (key.escape) onCancel();
				return;
			}
			if (key.upArrow) {
				updateIndex((indexRef.current - 1 + items.length) % items.length);
			} else if (key.downArrow) {
				updateIndex((indexRef.current + 1) % items.length);
			} else if (key.tab && onTab) {
				const item = items[indexRef.current];
				if (item) onTab(item.label);
			} else if (key.return) {
				const item = items[indexRef.current];
				if (item) onSelect(item);
			} else if (key.escape) {
				onCancel();
			}
		},
		{ isActive },
	);

	if (items.length === 0) return null;

	return (
		<Box flexDirection="column">
			{items.map((item, i) => (
				<Box key={item.label}>
					<Text inverse={i === index}>{`/${item.label}`}</Text>
					{item.description !== undefined && (
						<Text dimColor>{` — ${item.description}`}</Text>
					)}
				</Box>
			))}
		</Box>
	);
}
