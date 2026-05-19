import { expect, test } from "vitest";
import { render } from "ink-testing-library";
import Divider from "../../source/components/Divider.js";

test("renders a non-empty line of dash characters", () => {
	const { lastFrame } = render(<Divider />);
	expect(lastFrame()).toMatch(/^─+$/);
});
