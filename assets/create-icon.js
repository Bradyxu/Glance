// Run this to generate the tray icon: node assets/create-icon.js
// Requires: npm install sharp (already in devDependencies)
const sharp = require('sharp');

// 18x18 simple circle icon (template image for macOS)
const svg = `<svg width="18" height="18" xmlns="http://www.w3.org/2000/svg">
  <circle cx="9" cy="9" r="7" fill="none" stroke="black" stroke-width="1.5"/>
  <circle cx="9" cy="6" r="2" fill="black"/>
  <path d="M5 13c0-2.2 1.8-4 4-4s4 1.8 4 4" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round"/>
</svg>`;

sharp(Buffer.from(svg))
  .png()
  .toFile('assets/tray-icon.png')
  .then(() => console.log('Tray icon created'))
  .catch(console.error);
