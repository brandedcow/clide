// Mirrors Pydantic models in the FastAPI server. Update both when the schema changes.

export interface ModelInfo {
	name: string;
	digest: string;
	family: string | null;
	parameter_size: string | null;
	quantization_level: string | null;
	context_length: number | null;
	size_bytes: number | null;
}
