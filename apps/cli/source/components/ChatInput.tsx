import { Box, Text } from "ink";
import TextInput from "ink-text-input";
import Divider from "./Divider.js";

type Props = {
	value: string;
	onChange: (value: string) => void;
	onSubmit: (value: string) => void;
	isLoading: boolean;
	suppressSubmit: boolean;
};

export default function ChatInput({
	value,
	onChange,
	onSubmit,
	isLoading,
	suppressSubmit,
}: Props) {
	return (
		<>
			<Divider />
			<Box>
				<Text dimColor>❯ </Text>
				<TextInput
					placeholder={isLoading ? "Waiting for reply…" : ""}
					value={value}
					onChange={onChange}
					onSubmit={suppressSubmit ? () => {} : onSubmit}
				/>
			</Box>
			<Divider />
		</>
	);
}
