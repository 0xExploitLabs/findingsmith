import "./memory";

// The page's theme, before the first paint.
const page = window.parent.document.documentElement;
document.documentElement.dataset.scheme = page.dataset.scheme ?? "light";

// The app is loaded only now, with its storage already in memory.
void import("./Frame");
