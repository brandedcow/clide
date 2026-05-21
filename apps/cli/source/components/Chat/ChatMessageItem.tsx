import { Box, Text } from "ink";
import { useEffect, useState } from "react";

export type ChatMessage = {
	id: string;
	role: "user" | "assistant";
	content: string;
	isResponding?: boolean;
};

export default function ChatMessageItem({
	id,
	role,
	content,
	isResponding,
}: ChatMessage) {
	const isUserMessage = role === "user";
	const backgroundColor = isUserMessage ? "#363636" : undefined;

	const [isDotVisible, setIsDotVisible] = useState(true);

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

	return (
		<Box key={id} flexGrow={1} width="100%" backgroundColor={backgroundColor}>
			<Text color="whiteBright">
				{isUserMessage ? (
					<Text>❯ </Text>
				) : (
					<Text
						color={isResponding && isDotVisible ? "cyan" : "whiteBright"}
						dimColor={isResponding && !isDotVisible}
					>
						⏺{" "}
					</Text>
				)}
				<Text>{content}</Text>
			</Text>
		</Box>
	);
}
