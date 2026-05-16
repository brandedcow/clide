import { Text, useStdout } from "ink";
import { useEffect, useState } from "react";

export default function Divider() {
	const { stdout } = useStdout();
	const [cols, setCols] = useState(Math.max(4, (stdout.columns ?? 80) - 2));
	const inputRule = "─".repeat(cols);

	useEffect(() => {
		const onResize = () => {
			setCols(stdout.columns - 2);
		};

		stdout.on("resize", onResize);

		return () => {
			stdout.off("resize", onResize);
		};
	}, [stdout]);

	return <Text dimColor>{inputRule}</Text>;
}
