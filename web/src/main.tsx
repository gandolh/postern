import "./styles/index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { registerWorker } from "./push/install";

const root = document.getElementById("root");
if (!root) throw new Error("#root is missing from index.html");

registerWorker();

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
