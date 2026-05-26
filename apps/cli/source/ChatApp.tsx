import { randomUUID } from "node:crypto";
import { Box } from "ink";
import { useMemo, useState } from "react";
import "./commands/builtins.js";
import { parseInput } from "./commands/parseInput.js";
import { dispatch, getCommands } from "./commands/registry.js";
import ChatHistory from "./components/Chat/ChatHistory.js";
import ChatInput from "./components/ChatInput.js";
import CommandPicker from "./components/CommandPicker.js";
import ModelPickerPanel from "./components/ModelPickerPanel.js";
import WelcomeBanner from "./components/WelcomeBanner.js";
import { useChatStream } from "./hooks/useChatStream.js";
import { useCommandActions } from "./hooks/useCommandActions.js";
import { useModelInfo } from "./hooks/useModelInfo.js";
import { useModelList } from "./hooks/useModelList.js";
import { defaultModel } from "./services/backend.js";
import type { ChatMessage } from "./types.js";

export default function ChatApp({
	systemPrompt = "",
}: {
	systemPrompt?: string;
}) {
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [userInput, setUserInput] = useState("");
	const [model, setModel] = useState<string>(defaultModel);
	const [appMode, setAppMode] = useState<"chat" | "model-picker">("chat");
	const [completionVersion, setCompletionVersion] = useState(0);

	const modelState = useModelInfo(model);
	const { streaming, streamingReasoning, isLoading, submit } = useChatStream();
	const modelListState = useModelList(appMode === "model-picker");

	const executeAction = useCommandActions({
		isLoading,
		setMessages,
		setModel,
		setAppMode,
	});

	const pickerQuery =
		appMode === "chat" && userInput.startsWith("/") ? userInput.slice(1) : null;
	const commandItems = useMemo(
		() =>
			pickerQuery !== null
				? [...getCommands().entries()]
						.filter(([name]) => name.startsWith(pickerQuery))
						.map(([name, def]) => ({
							label: name,
							description: def.description,
						}))
				: [],
		[pickerQuery],
	);

	const handleSubmit = async (value: string) => {
		const trimmed = value.trim();
		if (!trimmed || isLoading) return;

		const parsed = parseInput(trimmed);
		if (parsed.type === "command") {
			setUserInput("");
			executeAction(dispatch(parsed.name, parsed.args));
			return;
		}

		setUserInput("");
		setMessages((prev) => [
			...prev,
			{ id: randomUUID(), role: "user", content: trimmed },
		]);

		const history = [
			...messages.map(({ role, content }) => ({ role, content })),
			{ role: "user" as const, content: trimmed },
		];

		try {
			const result = await submit(history, model, systemPrompt);
			setMessages((prev) => [
				...prev,
				{ id: randomUUID(), role: "assistant", ...result },
			]);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			setMessages((prev) => [
				...prev,
				{ id: randomUUID(), role: "assistant", content: `Error: ${message}` },
			]);
		}
	};

	return (
		<Box flexDirection="column" padding={1}>
			<WelcomeBanner modelState={modelState} />
			<ChatHistory
				messages={messages}
				streaming={streaming}
				streamingReasoning={streamingReasoning}
			/>
			{appMode === "model-picker" ? (
				<ModelPickerPanel
					state={modelListState}
					onSelect={(m) => {
						setModel(m);
						setAppMode("chat");
					}}
					onCancel={() => setAppMode("chat")}
				/>
			) : (
				<Box flexDirection="column">
					<CommandPicker
						items={commandItems}
						onSelect={(item) => {
							setUserInput("");
							executeAction(dispatch(item.label, []));
						}}
						onCancel={() => setUserInput("")}
						onTab={(label) => {
							setUserInput(`/${label}`);
							setCompletionVersion((v) => v + 1);
						}}
					/>
					<ChatInput
						value={userInput}
						onChange={setUserInput}
						onSubmit={(v) => {
							void handleSubmit(v);
						}}
						isLoading={isLoading}
						suppressSubmit={commandItems.length > 0}
						completionVersion={completionVersion}
					/>
				</Box>
			)}
		</Box>
	);
}
