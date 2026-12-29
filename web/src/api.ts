import "@fontsource-variable/figtree";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./style.css";
import "./api.css";

// Show this site's real address in the examples, wherever it is hosted.
const site = new URL("../", location.href).href;
for (const part of document.querySelectorAll(".address")) if (site.startsWith("http")) part.textContent = site;
