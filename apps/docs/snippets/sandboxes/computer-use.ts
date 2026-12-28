import { writeFile } from 'node:fs/promises';
import { GuestCapability, Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const SCREENSHOT_FILE = 'desktop.jpg';
const JPEG_QUALITY = 80;
const TREE_DEPTH = 3;
const CLICK_X = 100;
const CLICK_Y = 100;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({
	image: IMAGE,
	capabilities: [GuestCapability.Desktop],
});
const { computerUse } = sandbox;

await computerUse.start();
const { displays = [] } = await computerUse.display.getInfo();
for (const { width, height } of displays) {
	console.log(`display ${width}x${height}`);
}

await computerUse.mouse.click(CLICK_X, CLICK_Y);
await computerUse.keyboard.type('Hello from Snapflow');
await computerUse.keyboard.hotkey('ctrl+a');

const { screenshot } = await computerUse.screenshot.takeCompressed({
	format: 'jpeg',
	quality: JPEG_QUALITY,
});
if (screenshot) {
	await writeFile(SCREENSHOT_FILE, Buffer.from(screenshot, 'base64'));
}

const tree = await computerUse.accessibility.getTree({ maxDepth: TREE_DEPTH });
console.log(JSON.stringify(tree, null, 2));
