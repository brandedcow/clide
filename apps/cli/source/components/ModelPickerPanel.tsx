import { Box, Text } from "ink";
import type { AsyncState } from "../types.js";
import Picker from "./Picker/Picker.js";

type Props = {
	state: AsyncState<string[]>;
	onSelect: (model: string) => void;
	onCancel: () => void;
};

export default function ModelPickerPanel({ state, onSelect, onCancel }: Props) {
	return (
		<Box flexDirection="column">
			{state.status === "loading" && <Text dimColor>Loading models…</Text>}
			{state.status === "error" && (
				<Text color="yellow">⚠ {state.message}</Text>
			)}
			{state.status === "success" && state.data.length === 0 && (
				<Text dimColor>No models available. Press Escape to cancel.</Text>
			)}
			{/* Always mount Picker so useInput handles Escape even during loading/error */}
			<Picker
				items={
					state.status === "success"
						? state.data.map((m) => ({ label: m }))
						: []
				}
				onSelect={(item) => onSelect(item.label)}
				onCancel={onCancel}
			/>
		</Box>
	);
}
