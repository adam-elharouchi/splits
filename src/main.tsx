import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "@fontsource/schibsted-grotesk/400.css";
import "@fontsource/schibsted-grotesk/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/anton/400.css";
import "@fontsource/source-serif-4/400-italic.css";

import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/shell.css";

import { App } from "./App";

const root = document.getElementById("root");
if (!root) throw new Error("#root missing from index.html");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
