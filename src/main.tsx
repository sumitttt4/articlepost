import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import App from "./App"

/* Follow the viewer's theme: an explicit data-theme wins, otherwise the system setting. */
const root = document.documentElement
const media = window.matchMedia("(prefers-color-scheme: dark)")
function applyTheme() {
  const t = root.getAttribute("data-theme")
  root.classList.toggle("dark", t ? t === "dark" : media.matches)
}
applyTheme()
media.addEventListener("change", applyTheme)
new MutationObserver(applyTheme).observe(root, { attributes: true, attributeFilter: ["data-theme"] })

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>)
