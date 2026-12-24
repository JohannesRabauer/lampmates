import '@fontsource/shrikhand'; import '@fontsource/josefin-sans/400.css'; import '@fontsource/josefin-sans/600.css'; import './style.css';
import { Game } from './game/game';
import { setLang } from './game/i18n';
import { readSave } from './game/save';
const save = readSave(); await setLang(save.lang);
try { const g = new Game(save); if (import.meta.env.DEV) (window as unknown as { lm: Game }).lm = g; }
catch (e) { console.error(e); document.getElementById('ui')!.innerHTML = '<div class="scr mid"><div class="panel"><h2>Kein Licht</h2><p>Lampmates braucht WebGL 2. Aktualisiere den Browser oder schalte die Hardwarebeschleunigung ein und lade die Seite neu.</p><p>Lampmates needs WebGL 2. Update your browser or turn on hardware acceleration, then reload.</p></div></div>'; }
