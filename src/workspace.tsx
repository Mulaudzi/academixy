import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { installApiFetchBase } from "./lib/installApiFetchBase.ts";

installApiFetchBase();

createRoot(document.getElementById("root")!).render(<App />);
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
