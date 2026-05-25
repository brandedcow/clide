import { randomUUID } from "node:crypto";
import { useApp } from "ink";
import { useCallback } from "react";
import type { CommandAction } from "../commands/types.js";
import type { ChatMessage } from "../types.js";

type Options = {
	isLoading: boolean;
	setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
	setModel: (model: string) => void;
	setAppMode: (mode: "chat" | "model-picker") => void;
};

export function useCommandActions({
	isLoading,
	setMessages,
	setModel,
	setAppMode,
}: Options) {
	const { exit } = useApp();

	return useCallback(
		(action: CommandAction) => {
			switch (action.type) {
				case "clear":
					if (!isLoading) setMessages([]);
					break;
				case "exit":
					if (!isLoading) exit();
					break;
				case "open-model-picker":
					setAppMode("model-picker");
					break;
				case "set-model":
					if (!isLoading) setModel(action.model);
					break;
				case "error":
					setMessages((prev) => [
						...prev,
						{ id: randomUUID(), role: "assistant", content: action.message },
					]);
					break;
			}
		},
		[isLoading, setMessages, setModel, setAppMode, exit],
	);
}
