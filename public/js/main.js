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

// ---------- Blog posts: reading progress ----------
const sync = document.querySelector('.sync');
if (sync) {
  const post = document.querySelector('.post');
  const value = sync.querySelector('b');
  const update = () => {
    const end = post.offsetTop + post.offsetHeight - window.innerHeight;
    const v = end > 0 ? Math.min(Math.max(window.scrollY / end, 0), 1) : 1;
    sync.style.setProperty('--v', v);
    value.textContent = `${Math.round(v * 100)}%`;
  };
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
}

// ---------- Footer year ----------
const year = document.getElementById('year');
if (year) year.textContent = String(new Date().getFullYear());

// ---------- 3D logo (the flat SVG stays visible if WebGL or the model is unavailable) ----------
const canvas = document.getElementById('logo-canvas');
if (canvas) {
  mountLogo(canvas, { reduceMotion }).catch((err) => console.info('3D logo unavailable:', err.message));
}
