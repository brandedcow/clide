import { Box, Text } from "ink";
import { useEffect, useRef, useState } from "react";

export type ChatMessage = {
	id: string;
	role: "user" | "assistant";
	content: string;
	isResponding?: boolean;
	reasoning?: string;
	reasoningDuration?: number;
	streamingReasoning?: string;
};

export default function ChatMessageItem({
	id,
	role,
	content,
	isResponding,
	reasoning,
	reasoningDuration,
	streamingReasoning,
}: ChatMessage) {
	const isUserMessage = role === "user";
	const backgroundColor = isUserMessage ? "#363636" : undefined;

	const [isDotVisible, setIsDotVisible] = useState(true);
	const [elapsedSeconds, setElapsedSeconds] = useState(0);
	const contentRef = useRef(content);
	useEffect(() => {
		contentRef.current = content;
	});

	useEffect(() => {
		if (!isResponding) {
			setIsDotVisible(true);
			return;
		}

		const interval = setInterval(() => {
			setIsDotVisible((v) => !v);
		}, 500);

		return () => {
			clearInterval(interval);
		};
	}, [isResponding]);

	useEffect(() => {
		if (!isResponding) return;
		setElapsedSeconds(0);
		const timer = setInterval(() => {
			if (!contentRef.current) setElapsedSeconds((s) => s + 1);
		}, 1000);
		return () => clearInterval(timer);
	}, [isResponding]);

	const activeReasoning = streamingReasoning ?? reasoning;
	const hasReasoning = !!activeReasoning;
	const displayDuration = isResponding
		? elapsedSeconds
		: (reasoningDuration ?? elapsedSeconds);

	return (
		<Box
			key={id}
			flexGrow={1}
			width="100%"
			backgroundColor={backgroundColor}
			flexDirection="column"
		>
			{isUserMessage ? (
				<Text color="whiteBright">
					<Text>❯ </Text>
					<Text>{content}</Text>
				</Text>
			) : (
				<Box flexDirection="column" width="100%">
					{hasReasoning && (
						<Box
							flexDirection="column"
							width="100%"
							marginBottom={content ? 1 : 0}
						>
							<Box gap={1} alignItems="center">
								<Text
									color={isResponding && isDotVisible ? "cyan" : "whiteBright"}
									dimColor={isResponding && !isDotVisible}
								>
									⏺
								</Text>
								<Text color="gray" italic>
									{isResponding
										? `Thinking (${displayDuration}s)...`
										: `Thought for ${displayDuration}s`}
								</Text>
							</Box>
							{activeReasoning && (
								<Box
									borderStyle="single"
									borderLeft={true}
									borderRight={false}
									borderTop={false}
									borderBottom={false}
									borderColor="gray"
									borderDimColor={true}
									paddingLeft={1}
									marginLeft={1}
									marginTop={1}
								>
									<Text color="gray" dimColor italic>
										{activeReasoning}
									</Text>
								</Box>
							)}
						</Box>
					)}

					{(!hasReasoning || content) && (
						<Box flexDirection="row" width="100%">
							{!hasReasoning && (
								<Text
									color={isResponding && isDotVisible ? "cyan" : "whiteBright"}
									dimColor={isResponding && !isDotVisible}
								>
									⏺{" "}
								</Text>
							)}
							{hasReasoning && <Text> </Text>}
							<Text color="whiteBright">{content}</Text>
						</Box>
					)}
				</Box>
			)}
		</Box>
	);
}
