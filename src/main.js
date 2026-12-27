import { Game } from './game.js';

window.addEventListener('DOMContentLoaded', () => {
  try {
    window.__littleWorld = new Game();
  } catch (err) {
    console.error(err);
  }
});
