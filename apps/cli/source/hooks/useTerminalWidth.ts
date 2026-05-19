import { useStdout } from "ink";
import { useEffect, useState } from "react";

export function useTerminalWidth(): number {
	const { stdout } = useStdout();
	const [width, setWidth] = useState(Math.max(4, stdout.columns ?? 80));

	useEffect(() => {
		const onResize = () => {
			setWidth(Math.max(4, stdout.columns ?? 80));
		};
		stdout.on("resize", onResize);
		return () => {
			stdout.off("resize", onResize);
		};
	}, [stdout]);

	return width;
}
