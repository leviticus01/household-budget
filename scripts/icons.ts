// Makes the home screen icons from static/icon.svg. Run after changing it, with: npm run icons
// The picture must fill the whole square, with nothing important near the corners: phones round them.
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

const svg = readFileSync('static/icon.svg', 'utf8');
const ICONS = { 'apple-touch-icon': 180, 'icon-192': 192, 'icon-512': 512 };

const browser = await chromium.launch();
try {
	for (const [name, size] of Object.entries(ICONS)) {
		const page = await browser.newPage({ viewport: { width: size, height: size } });
		await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style>${svg}`);
		await page.screenshot({ path: `static/${name}.png` });
		await page.close();
		console.log(`static/${name}.png`);
	}
} finally {
	await browser.close();
}
