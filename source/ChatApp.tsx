import { randomUUID } from "node:crypto";
import { Box, Text } from "ink";
import TextInput from "ink-text-input";
import { useRef, useState } from "react";
import ChatHistory from "./components/Chat/ChatHistory.js";
import Divider from "./components/Divider.js";
import { streamChatResponse } from "./services/openai.js";

type ChatMessage = {
	id: string;
	role: "user" | "assistant";
	content: string;
};

export default function ChatApp() {
	const [messages, setMessages] = useState<ChatMessage[]>([
		{
			id: randomUUID(),
			role: "assistant",
			content: "Welcome to the chat! Type a message and press Enter.",
		},
	]);
	const [userInput, setUserInput] = useState("");
	const [streaming, setStreaming] = useState<string | undefined>(undefined);
	const [isLoading, setIsLoading] = useState(false);
	const streamingRef = useRef("");

	const handleSubmit = async (value: string) => {
		const trimmed = value.trim();
		if (!trimmed || isLoading) {
			return;
		}

		setUserInput("");
		setMessages((previous) => [
			...previous,
			{ id: randomUUID(), role: "user", content: trimmed },
		]);
		setIsLoading(true);
		streamingRef.current = "";
		setStreaming("");

		try {
			await streamChatResponse(trimmed, {
				onDelta(delta) {
					streamingRef.current += delta;
					setStreaming(streamingRef.current);
				},
			});
			setMessages((previous) => [
				...previous,
				{
					id: randomUUID(),
					role: "assistant",
					content: streamingRef.current,
				},
			]);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			setMessages((previous) => [
				...previous,
				{
					id: randomUUID(),
					role: "assistant",
					content: `Error: ${message}`,
				},
			]);
		} finally {
			setStreaming(undefined);
			setIsLoading(false);
		}
	};

	return (
		<Box flexDirection="column" padding={1}>
			<ChatHistory messages={messages} streaming={streaming} />

			<Divider />
			<Box>
				<Text dimColor>❯ </Text>
				<TextInput
					placeholder={isLoading ? "Waiting for reply…" : ""}
					value={userInput}
					onChange={setUserInput}
					onSubmit={(value) => {
						void handleSubmit(value);
					}}
				/>
			</Box>
			<Divider />
		</Box>
	);
}
