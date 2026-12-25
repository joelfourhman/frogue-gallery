// External bootstrap permits a script policy without inline/eval exceptions.
const canvas = document.getElementById('game');
const fallback = document.getElementById('fallback');
try {
  const { Game } = await import('./game.js');
  canvas.hidden = false;
  fallback.hidden = true;
  const game = new Game(canvas);
  game.start();
  if (['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)) window.__game = game;
} catch (e) {
  console.error('Frogue Gallery failed to boot', e);
  canvas.hidden = true;
  document.getElementById('loading').textContent = 'The game could not start. Try reloading to fetch the latest version.';
  fallback.hidden = false;
}
