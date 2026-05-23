import { Box } from "ink";
import type { ChatMessage } from "./ChatMessageItem.js";
import ChatMessageItem from "./ChatMessageItem.js";

type ChatHistoryProps = {
	messages: ChatMessage[];
	streaming: string | undefined;
	streamingReasoning?: string;
};

export default function ChatHistory({
	messages,
	streaming,
	streamingReasoning,
}: ChatHistoryProps) {
	return (
		<Box paddingY={1} flexDirection="column" gap={1} width="100%">
			{messages.map((message) => (
				<ChatMessageItem key={message.id} {...message} />
			))}
			{streaming !== undefined && (
				// biome-ignore lint/a11y/useValidAriaRole: role is a custom component prop
				<ChatMessageItem
					id="streaming"
					role="assistant"
					content={streaming}
					streamingReasoning={streamingReasoning}
					isResponding={true}
				/>
			)}
		</Box>
	);
}
