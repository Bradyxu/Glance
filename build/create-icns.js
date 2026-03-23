#!/usr/bin/env node
// Generate a 1024x1024 PNG icon and convert to .icns via macOS iconutil
const sharp = require('sharp');
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const SIZE = 1024;
const buildDir = __dirname;

async function main() {
  // Create a gradient blue rounded-rect with a magnifying glass
  const svg = `
  <svg width="${SIZE}" height="${SIZE}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" style="stop-color:#89B4FA"/>
        <stop offset="100%" style="stop-color:#74C7EC"/>
      </linearGradient>
      <linearGradient id="glass" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" style="stop-color:#1E1E2E"/>
        <stop offset="100%" style="stop-color:#313244"/>
      </linearGradient>
    </defs>
    <!-- Rounded rect background -->
    <rect x="0" y="0" width="${SIZE}" height="${SIZE}" rx="220" ry="220" fill="url(#bg)"/>
    <!-- Inner shadow/highlight -->
    <rect x="40" y="40" width="${SIZE-80}" height="${SIZE-80}" rx="190" ry="190" fill="none" stroke="white" stroke-opacity="0.2" stroke-width="4"/>
    <!-- Magnifying glass circle -->
    <circle cx="440" cy="420" r="200" fill="none" stroke="url(#glass)" stroke-width="60" stroke-opacity="0.85"/>
    <!-- Magnifying glass handle -->
    <line x1="590" y1="570" x2="740" y2="720" stroke="url(#glass)" stroke-width="60" stroke-linecap="round" stroke-opacity="0.85"/>
    <!-- Screen lines inside glass -->
    <rect x="340" y="360" width="200" height="12" rx="6" fill="#1E1E2E" opacity="0.4"/>
    <rect x="340" y="400" width="150" height="12" rx="6" fill="#1E1E2E" opacity="0.3"/>
    <rect x="340" y="440" width="170" height="12" rx="6" fill="#1E1E2E" opacity="0.25"/>
    <!-- AI sparkle -->
    <text x="260" y="320" font-size="120" fill="white" opacity="0.9">✦</text>
  </svg>`;

  const pngPath = path.join(buildDir, 'icon.png');
  await sharp(Buffer.from(svg)).png().toFile(pngPath);
  console.log('Created icon.png');

  // Create iconset
  const iconsetDir = path.join(buildDir, 'icon.iconset');
  if (fs.existsSync(iconsetDir)) fs.rmSync(iconsetDir, { recursive: true });
  fs.mkdirSync(iconsetDir);

  const sizes = [16, 32, 64, 128, 256, 512, 1024];
  for (const s of sizes) {
    await sharp(pngPath).resize(s, s).png().toFile(path.join(iconsetDir, `icon_${s}x${s}.png`));
    if (s <= 512) {
      await sharp(pngPath).resize(s * 2, s * 2).png().toFile(path.join(iconsetDir, `icon_${s}x${s}@2x.png`));
    }
  }

  // Use iconutil to create .icns
  const icnsPath = path.join(buildDir, 'icon.icns');
  execSync(`iconutil -c icns "${iconsetDir}" -o "${icnsPath}"`);
  console.log('Created icon.icns');

  // Cleanup
  fs.rmSync(iconsetDir, { recursive: true });
  console.log('Done!');
}

main().catch(console.error);
