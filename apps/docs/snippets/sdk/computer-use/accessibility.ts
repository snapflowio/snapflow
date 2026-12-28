import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'desktop-agent';
const ROLE = 'push button';
const LABEL = 'OK';

const snapflow = new Snapflow();
const { computerUse } = snapflow.sandbox(SANDBOX_NAME);

const { matches = [] } = await computerUse.accessibility.findNodes({
	role: ROLE,
	name: LABEL,
});

const [button] = matches;
if (button?.id) {
	await computerUse.accessibility.invokeNode(button.id);
}
