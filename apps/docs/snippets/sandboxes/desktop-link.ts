import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'desktop-agent';
const SESSION_LIFETIME_SECONDS = 60 * 60;
const VIEWER_PATH = '/vnc.html';

const snapflow = new Snapflow();
const { computerUse } = snapflow.sandbox(SANDBOX_NAME);

await computerUse.start();
const link = await computerUse.getDesktopLink({
	sessionLifetimeSeconds: SESSION_LIFETIME_SECONDS,
});

const viewer = new URL(link.url);
viewer.pathname = VIEWER_PATH;
viewer.searchParams.set('autoconnect', 'true');
viewer.searchParams.set('resize', 'remote');

console.log(`open before ${link.expiresAt}: ${viewer}`);
