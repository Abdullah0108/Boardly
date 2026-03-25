// Run with: node create_icons.js
const fs = require('fs');
const path = require('path');

// Minimal 1x1 transparent PNG base64 - we'll use this as placeholder
// In production, replace with proper icons
const png1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

const sizes = [16, 48, 128];
const iconsDir = path.join(__dirname, 'icons');
if (!fs.existsSync(iconsDir)) fs.mkdirSync(iconsDir);
sizes.forEach(s => fs.writeFileSync(path.join(iconsDir, `icon${s}.png`), png1x1));
console.log('Icons created');
