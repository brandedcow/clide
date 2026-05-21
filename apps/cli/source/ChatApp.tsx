import { randomUUID } from "node:crypto";
import type { components } from "@clide/schema";
import { Box, Text } from "ink";
import TextInput from "ink-text-input";
import { useEffect, useRef, useState } from "react";
import ChatHistory from "./components/Chat/ChatHistory.js";
import Divider from "./components/Divider.js";
import WelcomeBanner from "./components/WelcomeBanner.js";
import { fetchModelInfo } from "./services/backend.js";
import { defaultModel, streamChatResponse } from "./services/backend.js";

type ChatMessage = {
	id: string;
	role: "user" | "assistant";
	content: string;
};

export default function ChatApp() {
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [userInput, setUserInput] = useState("");
	const [streaming, setStreaming] = useState<string | undefined>(undefined);
	const [isLoading, setIsLoading] = useState(false);
	const [modelInfo, setModelInfo] = useState<
		components["schemas"]["OllamaModelInfo"] | null
	>(null);
	const streamingRef = useRef("");

	useEffect(() => {
		fetchModelInfo(defaultModel)
			.then(setModelInfo)
			.catch(() => {});
	}, []);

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

		const history = [
			...messages.map(({ role, content }) => ({ role, content })),
			{ role: "user" as const, content: trimmed },
		];

		try {
			await streamChatResponse(history, {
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
			<WelcomeBanner info={modelInfo} />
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
