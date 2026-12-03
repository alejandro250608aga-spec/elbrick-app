/**
 * Utilidades de test: carga los módulos del núcleo y del motor en Node (sin DOM)
 * y genera un canal sintético con un patrón conocido.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const ENGINE = ['js/core/config.js', 'js/core/util.js', 'js/core/text.js', 'js/engine/model.js', 'js/engine/analysis.js', 'js/engine/explorer.js'];

function loadEngine() {
  const ctx = { console };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ENGINE) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return ctx.EB;
}

/**
 * Canal sintético. Patrón escondido:
 *  - P0 + diseño 1 (Cinemático): ~3× vistas; P1 + diseño 3 (HUD): ~0,4× vistas
 *  - segunda persona: +18 puntos de % visto
 *  - P1 convierte el doble
 */
function syntheticChannel(n = 40, seed = 7) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const temas = { P0: ['la Luna', 'Marte', 'Saturno', 'una estrella', 'la ISS', 'el Sol'], P1: ['tu cerebro', 'el GPS', 'la relatividad', 'la gravedad'], P2: ['Júpiter', 'el top 5 de misterios', 'Minecraft'] };
  const ganchos = [t => `¿Qué te pasaría si cayeras en ${t}?`, t => `Así es ${t} por dentro`, t => `Nunca verás ${t} igual`, t => `${t}: parte 2`, t => `Lo que nadie sabe de ${t}`];
  const out = [];
  for (let i = 0; i < n; i++) {
    const perfil = ['P0', 'P1', 'P2'][i % 3];
    const title = ganchos[Math.floor(rnd() * ganchos.length)](temas[perfil][Math.floor(rnd() * temas[perfil].length)]);
    const diseno = String(Math.floor(rnd() * 7)), dur = 20 + Math.floor(rnd() * 40);
    let lr = (rnd() - 0.5) * 0.2;
    if (perfil === 'P0' && diseno === '1') lr += 0.5;
    if (perfil === 'P1' && diseno === '3') lr -= 0.4;
    const views = Math.round(800 * 10 ** lr);
    const second = /te |tu |verás/.test(title.toLowerCase());
    out.push({
      id: 'v' + i, title, desc: '', dur, views, likes: 10, aViews: views,
      pct: 60 + (second ? 18 : 0) + (rnd() - 0.5) * 6, subs: Math.round(views * (perfil === 'P1' ? 0.006 : 0.003)),
      date: new Date(Date.now() - (10 + i * 3) * 864e5).toISOString().slice(0, 10), perfil, diseno
    });
  }
  return out;
}

module.exports = { loadEngine, syntheticChannel, ROOT };
