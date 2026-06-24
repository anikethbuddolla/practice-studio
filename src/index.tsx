import { createCliRenderer } from "@opentui/core";
import { createRoot } from "@opentui/react";

import { App } from "./App";

const renderer = await createCliRenderer({
  exitOnCtrlC: false, // App handles quit so it can flush the session log first.
});
createRoot(renderer).render(<App />);
