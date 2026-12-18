import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./styles/app.css";
import "./styles/launcher.css";
import "./styles/ember-ui.css";
import { App } from "./App";
import { startLiquidGlass } from "./lib/liquid";

startLiquidGlass();

createRoot(document.getElementById("root")!).render(<App />);
