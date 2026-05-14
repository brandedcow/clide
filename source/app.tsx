import {useState} from 'react';
import {Box, Text} from 'ink';
import TextInput from 'ink-text-input';

const ChatApp = () => {
	const [messages, setMessages] = useState<string[]>(['Welcome o the chat!']);
	const [userInput, setUserInput] = useState('');

	const handleSubmit = (value: string) => {
		if (value.trim()) {
			setMessages(prev => [...prev, value]);
			setUserInput('')
		}
	};

	return (
		<Box flexDirection="column" padding={1}>
			<Box flexDirection="column">
				{messages.map((msg, idx) => (
					<Text key={idx}>
						<Text color="gray">{new Date().toLocaleTimeString()}</Text> {msg}
					</Text>
				))}
			</Box>
			<Box>
				<Text>{'>'}</Text>
				<TextInput
					value={userInput}
					onChange={setUserInput}
					onSubmit={handleSubmit}
				/>
			</Box>
		</Box>
	);
};

export default ChatApp;
