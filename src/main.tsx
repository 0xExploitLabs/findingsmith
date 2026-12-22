import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { App, loadHome } from "./App";
import { enter } from "./data/localLink";
import { isLocal } from "./data/localMode";
import { listen } from "./data/localServer";
import { watchAgents } from "./state/agents";
import { answerPresses, dropLanding, landingStays } from "./state/landing";
import { currentRoute } from "./state/router";
import "./app.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

const app = (
  <StrictMode>
    <App />
  </StrictMode>
);

/** Whether the landing page in the site's HTML is on screen, and is where the address still points. */
const onLanding = () =>
  root.firstElementChild !== null && landingStays() && currentRoute().name === "home";

const start = async () => {
  if (isLocal) {
    await enter();
    watchAgents();
    listen();
  }
  if (onLanding()) {
    // The page is on screen already. The app attaches to it once the page's
    // code is here: until then it is plain HTML, which nothing can redraw.
    await loadHome();
    // A link followed in the meantime leads elsewhere.
    if (onLanding()) {
      answerPresses();
      hydrateRoot(root, app);
      return;
    }
  }
  dropLanding(root);
  answerPresses();
  createRoot(root).render(app);
};

void start();
