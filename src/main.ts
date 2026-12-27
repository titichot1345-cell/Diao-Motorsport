import "./ui/styles.css";
import { Game } from "./game";

function requireElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

const canvas = requireElement<HTMLCanvasElement>("view");
const hudRoot = requireElement<HTMLDivElement>("hud-root");
const touchRoot = requireElement<HTMLDivElement>("touch-root");
const garageRoot = requireElement<HTMLDivElement>("garage-root");

try {
  const game = new Game(canvas, hudRoot, touchRoot, garageRoot);
  game.start();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  const panel = document.createElement("div");
  panel.className = "hud";
  const text = document.createElement("p");
  text.textContent = `Unable to start the prototype: ${message}`;
  panel.appendChild(text);
  hudRoot.replaceChildren(panel);
  console.error(error);
}
