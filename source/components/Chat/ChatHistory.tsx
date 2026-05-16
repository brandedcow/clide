import { Box, Text } from "ink";
import type { ChatMessage } from "./ChatMessageItem.js";
import ChatMessageItem from "./ChatMessageItem.js";

type ChatHistoryProps = {
	messages: ChatMessage[];
	streaming: string | undefined;
};

export default function ChatHistory({ messages, streaming }: ChatHistoryProps) {
	return (
		<Box paddingY={1} flexDirection="column" gap={1} width="100%">
			{messages.map(ChatMessageItem)}
			{streaming && <Text>{streaming}</Text>}
		</Box>
	);
}
