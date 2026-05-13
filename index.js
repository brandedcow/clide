import ollama from "ollama";

const response = await ollama.chat({
  model: "qwen3.6:27b-coding-nvfp4",
  messages: [{ role: "user", content: "Hello, how are you?" }],
});
console.log(response.message.content);
