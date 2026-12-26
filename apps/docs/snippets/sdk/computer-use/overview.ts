import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const CLICK_X = 400;
const CLICK_Y = 300;
const SCALE = 0.5;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({
	image: IMAGE,
	capabilities: ['desktop'],
});

await sandbox.computerUse.start();
console.log((await sandbox.computerUse.getStatus()).status);

await sandbox.computerUse.mouse.click(CLICK_X, CLICK_Y);
await sandbox.computerUse.keyboard.type('hello');
await sandbox.computerUse.keyboard.hotkey('ctrl+a');

const { screenshot, sizeBytes } =
	await sandbox.computerUse.screenshot.takeCompressed({
		format: 'jpeg',
		scale: SCALE,
	});
console.log(sizeBytes, screenshot?.length);

const { url } = await sandbox.computerUse.getDesktopLink();
console.log(url);
