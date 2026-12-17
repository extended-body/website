import { mountLogo } from './logo.js';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Mobile menu ----------
const toggle = document.querySelector('.nav__toggle');
const menu = document.getElementById('nav-menu');

function setMenu(open) {
  toggle.setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('menu-open', open);
}

if (toggle && menu) {
  toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('menu-open')) {
      setMenu(false);
      toggle.focus();
    }
  });
  window.matchMedia('(min-width: 861px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });
}

// ---------- Footer year ----------
const year = document.getElementById('year');
if (year) year.textContent = String(new Date().getFullYear());

// ---------- 3D logo (the flat SVG stays visible if WebGL or the model is unavailable) ----------
const canvas = document.getElementById('logo-canvas');
if (canvas) {
  mountLogo(canvas, { reduceMotion }).catch((err) => console.info('3D logo unavailable:', err.message));
}
