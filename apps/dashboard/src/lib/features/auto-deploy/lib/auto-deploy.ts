/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ApplicationSourceType,
	CancelPreviousDeployments,
	ComposeSourceType,
	TriggerType,
	type UpdateApplication,
	type UpdateCompose,
} from '@snapflow/api-client';
import * as z from 'zod';

type ServiceSourceType = ApplicationSourceType | ComposeSourceType;

export type SaveAutoDeploy = (
	change: Pick<
		UpdateApplication & UpdateCompose,
		'autoDeploy' | 'triggerType' | 'cancelPreviousDeployments'
	>
) => Promise<unknown>;

export const autoDeployFormSchema = z.object({
	autoDeploy: z.boolean(),
	triggerType: z.enum(TriggerType),
	cancelPreviousDeployments: z.enum(CancelPreviousDeployments),
});

export const TRIGGER_TYPE_OPTIONS = [
	{
		value: TriggerType.Push,
		label: 'A commit is pushed',
		hint: 'Only pushes to the branch of the source deploy.',
	},
	{
		value: TriggerType.Tag,
		label: 'A tag is pushed',
		hint: 'Any new tag deploys the latest commit of the branch.',
	},
];

export const CANCEL_PREVIOUS_OPTIONS = [
	{
		value: CancelPreviousDeployments.Queued,
		label: 'Skip waiting deployments',
		hint: 'Only the newest push waits in the queue. A running deployment finishes first.',
	},
	{
		value: CancelPreviousDeployments.Building,
		label: 'Also stop a running build',
		hint: 'The newest push starts right away. A version that already rolls out still finishes.',
	},
	{
		value: CancelPreviousDeployments.None,
		label: 'Deploy every push',
		hint: 'Each push deploys in order.',
	},
];

const WEBHOOK_SETUP: Readonly<Record<ServiceSourceType, string>> = {
	[ApplicationSourceType.Github]:
		'Your GitHub App already reports pushes, so you only need this URL to deploy from other tools.',
	[ApplicationSourceType.Gitlab]:
		'In GitLab, open Settings > Webhooks of the project and add this URL with push, tag push and merge request events.',
	[ApplicationSourceType.Gitea]:
		'In Gitea, open Settings > Webhooks of the repository and add this URL with push and pull request events, sent as JSON.',
	[ApplicationSourceType.Bitbucket]:
		'In Bitbucket, open Repository settings > Webhooks and add this URL with the push trigger and the pull request created, updated, merged and declined triggers.',
	[ApplicationSourceType.Git]:
		'Add this URL as a push webhook in the settings of your repository, sent as JSON.',
	[ApplicationSourceType.Docker]:
		'Add this URL as a webhook in your image registry. A push of the image and tag of this application deploys it.',
	[ApplicationSourceType.Dockerfile]:
		'Send a POST request to this URL to deploy.',
	[ComposeSourceType.Raw]: 'Send a POST request to this URL to deploy.',
	[ApplicationSourceType.Drop]: 'Send a POST request to this URL to deploy.',
};

export function webhookSetup(sourceType: ServiceSourceType): string {
	return WEBHOOK_SETUP[sourceType];
}
