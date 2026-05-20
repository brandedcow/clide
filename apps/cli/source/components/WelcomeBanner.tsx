import { Box, Text } from "ink";
import type { components } from "@clide/schema";
import LabelBox from "./LabelBox.js";

type Props = {
	info: components["schemas"]["OllamaModelInfo"] | null;
};

export default function WelcomeBanner({ info }: Props) {
	return (
		<LabelBox title="Clide">
			<Text>Welcome! Type a message to start.</Text>
			{info && (
				<Box gap={1}>
					<Text dimColor>{info.name}</Text>
					{info.parameter_size && <Text dimColor>{info.parameter_size}</Text>}
					{info.quantization_level && (
						<Text dimColor>{info.quantization_level}</Text>
					)}
					{info.context_length != null && (
						<Text dimColor>
							{info.context_length >= 1000
								? `${Math.round(info.context_length / 1000)}k ctx`
								: `${info.context_length} ctx`}
						</Text>
					)}
					{info.size_bytes != null && (
						<Text dimColor>{(info.size_bytes / 1e9).toFixed(1)} GB</Text>
					)}
				</Box>
			)}
		</LabelBox>
	);
}
