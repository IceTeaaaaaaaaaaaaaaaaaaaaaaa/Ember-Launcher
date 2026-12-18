import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./styles/app.css";
import "./styles/launcher.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(<App />);
