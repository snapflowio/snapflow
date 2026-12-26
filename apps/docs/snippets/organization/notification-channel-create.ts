import { NotificationChannelType, Snapflow } from '@snapflow/sdk';

const CHANNEL_NAME = 'Production alerts';
const SLACK_WEBHOOK_URL = process.env.SLACK_WEBHOOK_URL;

if (!SLACK_WEBHOOK_URL) {
	throw new Error('Set SLACK_WEBHOOK_URL to the Slack incoming webhook URL');
}

const snapflow = new Snapflow();

const channel = await snapflow.notificationChannels.create({
	name: CHANNEL_NAME,
	channel: {
		type: NotificationChannelType.Slack,
		webhookUrl: SLACK_WEBHOOK_URL,
	},
	appBuildError: true,
	serviceCrashed: true,
	billingLowBalance: true,
});

await snapflow.notificationChannel(channel.id).test();
console.log(channel.id, channel.enabled);
