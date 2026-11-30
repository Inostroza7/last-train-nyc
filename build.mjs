// Inlines src/, map data, vendor Three.js and tests into a single offline index.html.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const tpl = readFileSync('src/index.template.html', 'utf8');
const out = tpl.replace(/<!--INLINE:([^>]+?)-->/g, (_, p) => {
  if (!existsSync(p)) throw new Error('build: missing ' + p);
  const t = readFileSync(p, 'utf8');
  if (p.endsWith('.css')) return `<style>\n${t}\n</style>`;
  if (p.endsWith('.json')) return `<script type="application/json" id="${p.includes('switchboard') ? 'map-classic' : 'map-data'}">${t}</script>`;
  if (p.endsWith('.svg')) return `<template id="map-svg">${t}</template>`;
  if (p.endsWith('.js')) return `<script>\n${t.replace(/<\/script/gi, '<\\/script')}\n</script>`;
  throw new Error('build: unknown type ' + p);
});
writeFileSync('index.html', out);
console.log('built index.html', (out.length / 1024).toFixed(0) + ' KB');
