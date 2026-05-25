import { Box, Text } from "ink";
import Picker from "./Picker/Picker.js";

type Props = {
	modelList: string[];
	modelListLoading: boolean;
	onSelect: (model: string) => void;
	onCancel: () => void;
};

export default function ModelPickerPanel({
	modelList,
	modelListLoading,
	onSelect,
	onCancel,
}: Props) {
	return (
		<Box flexDirection="column">
			{modelListLoading && <Text dimColor>Loading models…</Text>}
			{!modelListLoading && modelList.length === 0 && (
				<Text dimColor>No models available. Press Escape to cancel.</Text>
			)}
			{/* Always mount Picker so useInput handles Escape even during loading/empty */}
			<Picker
				items={modelList.map((m) => ({ label: m }))}
				onSelect={(item) => onSelect(item.label)}
				onCancel={onCancel}
			/>
		</Box>
	);
}
