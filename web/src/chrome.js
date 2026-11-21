// Shared page chrome: the EN/中文 toggle in the header.
import { setLang, getLang } from './i18n.js';

document.querySelector('.lang')?.addEventListener('click', (e) => { const b = e.target.closest('[data-lang]'); if (b) setLang(b.dataset.lang); });
setLang(getLang());
