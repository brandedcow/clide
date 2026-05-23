import type { components } from "@clide/schema";
import { Box, Text } from "ink";
import type { AsyncState } from "../types.js";
import LabelBox from "./LabelBox.js";

type ModelInfo = components["schemas"]["OllamaModelInfo"];

type Props = {
	modelState: AsyncState<ModelInfo | null>;
};

export default function WelcomeBanner({ modelState }: Props) {
	return (
		<LabelBox title="Clide">
			<Text>Welcome! Type a message to start.</Text>
			{modelState.status === "error" ? (
				<Text color="yellow">⚠ {modelState.message}</Text>
			) : modelState.status === "success" && modelState.data ? (
				<Box gap={1}>
					<Text dimColor>{modelState.data.name}</Text>
					{modelState.data.parameter_size && (
						<Text dimColor>{modelState.data.parameter_size}</Text>
					)}
					{modelState.data.quantization_level && (
						<Text dimColor>{modelState.data.quantization_level}</Text>
					)}
					{modelState.data.context_length != null && (
						<Text dimColor>
							{modelState.data.context_length >= 1000
								? `${Math.round(modelState.data.context_length / 1000)}k ctx`
								: `${modelState.data.context_length} ctx`}
						</Text>
					)}
					{modelState.data.size_bytes != null && (
						<Text dimColor>
							{(modelState.data.size_bytes / 1e9).toFixed(1)} GB
						</Text>
					)}
				</Box>
			) : modelState.status === "loading" ? (
				<Text dimColor>Loading model info…</Text>
			) : (
				<Text dimColor>Model info unavailable</Text>
			)}
		</LabelBox>
	);
}
