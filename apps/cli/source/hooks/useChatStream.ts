import { useRef, useState } from "react";
import { streamChatResponse } from "../services/backend.js";

type StreamResult = {
	content: string;
	reasoning: string | undefined;
	reasoningDuration: number;
};

export function useChatStream() {
	const [streaming, setStreaming] = useState<string | undefined>(undefined);
	const [streamingReasoning, setStreamingReasoning] = useState<
		string | undefined
	>(undefined);
	const [isLoading, setIsLoading] = useState(false);
	const streamingRef = useRef("");
	const streamingReasoningRef = useRef("");
	const thinkingStartTimeRef = useRef<number>(0);

	const submit = async (
		history: Array<{ role: "user" | "assistant"; content: string }>,
		model: string,
		systemPrompt: string,
	): Promise<StreamResult> => {
		setIsLoading(true);
		streamingRef.current = "";
		setStreaming("");
		streamingReasoningRef.current = "";
		setStreamingReasoning("");
		thinkingStartTimeRef.current = Date.now();
		try {
			await streamChatResponse(history, {
				model,
				systemPrompt,
				onDelta(delta) {
					streamingRef.current += delta;
					setStreaming(streamingRef.current);
				},
				onReasoningDelta(delta) {
					streamingReasoningRef.current += delta;
					setStreamingReasoning(streamingReasoningRef.current);
				},
			});
			const durationSeconds = Math.round(
				(Date.now() - thinkingStartTimeRef.current) / 1000,
			);
			return {
				content: streamingRef.current,
				reasoning: streamingReasoningRef.current || undefined,
				reasoningDuration: durationSeconds,
			};
		} finally {
			setStreaming(undefined);
			setStreamingReasoning(undefined);
			setIsLoading(false);
		}
	};

	return { streaming, streamingReasoning, isLoading, submit };
}
