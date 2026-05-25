import type { PickerItem } from "./Picker/Picker.js";
import Picker from "./Picker/Picker.js";

type Props = {
	items: PickerItem[];
	onSelect: (item: PickerItem) => void;
	onCancel: () => void;
	onTab: (label: string) => void;
};

export default function CommandPicker({
	items,
	onSelect,
	onCancel,
	onTab,
}: Props) {
	if (items.length === 0) return null;
	return (
		<Picker
			items={items}
			onSelect={onSelect}
			onCancel={onCancel}
			onTab={onTab}
		/>
	);
}
