import { Box, Text } from "ink";

export type ChatMessage = {
	id: string;
	role: "user" | "assistant";
	content: string;
};

export default function ChatMessageItem({ id, role, content }: ChatMessage) {
	const isUserMessage = role === "user";
	const backgroundColor = isUserMessage ? "#363636" : undefined;

	return (
		<Box key={id} flexGrow={1} width="100%" backgroundColor={backgroundColor}>
			<Text color="whiteBright">
				<Text>{isUserMessage ? "❯ " : "⏺ "}</Text>
				<Text>{content}</Text>
			</Text>
		</Box>
	);
}
