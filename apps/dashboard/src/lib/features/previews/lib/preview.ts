/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Application,
	ApplicationSourceType,
	type Deployment,
	DeploymentStatus,
	type PreviewDeployment,
} from '@snapflow/api-client';
import * as z from 'zod';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';

export const PREVIEW_PANEL_PARAM = 'preview';

export const PreviewView = { Settings: 'settings' } as const;

export const previewsSearchSchema = z.object({
	view: z.enum(PreviewView).optional().catch(undefined),
});

type PreviewSourceKey = 'github' | 'gitlab' | 'gitea' | 'bitbucket';

const PREVIEW_SOURCES: Readonly<
	Partial<Record<ApplicationSourceType, PreviewSourceKey>>
> = {
	[ApplicationSourceType.Github]: 'github',
	[ApplicationSourceType.Gitlab]: 'gitlab',
	[ApplicationSourceType.Gitea]: 'gitea',
	[ApplicationSourceType.Bitbucket]: 'bitbucket',
};

export interface PullRequestTerms {
	one: string;
	many: string;
	manyTitle: string;
}

const PULL_REQUEST_TERMS: PullRequestTerms = {
	one: 'pull request',
	many: 'pull requests',
	manyTitle: 'Pull requests',
};

const MERGE_REQUEST_TERMS: PullRequestTerms = {
	one: 'merge request',
	many: 'merge requests',
	manyTitle: 'Merge requests',
};

export function previewSource(
	application: Application
): Application[PreviewSourceKey] {
	const key = PREVIEW_SOURCES[application.sourceType];
	return key ? application[key] : null;
}

export function supportsPreviews(application: Application): boolean {
	return previewSource(application) !== null;
}

export function receivesPullRequestsByWebhook({
	sourceType,
}: Pick<Application, 'sourceType'>): boolean {
	return sourceType !== ApplicationSourceType.Github;
}

export function supportsPullRequestLabels({
	sourceType,
}: Pick<Application, 'sourceType'>): boolean {
	return sourceType !== ApplicationSourceType.Bitbucket;
}

export function pullRequestTerms({
	sourceType,
}: Pick<Application, 'sourceType'>): PullRequestTerms {
	return sourceType === ApplicationSourceType.Gitlab
		? MERGE_REQUEST_TERMS
		: PULL_REQUEST_TERMS;
}

export function previewName({
	pullRequestNumber,
	pullRequestTitle,
}: PreviewDeployment): string {
	return `#${pullRequestNumber} ${pullRequestTitle}`;
}

export function latestPreviewDeployment({
	deployments,
}: PreviewDeployment): Deployment | null {
	return deployments.at(0) ?? null;
}

export function previewDeployedAt({
	deployments,
}: PreviewDeployment): string | null {
	return (
		deployments.find(({ status }) => status === DeploymentStatus.Done)
			?.finishedAt ?? null
	);
}

export function deletePreviewCopy(preview: PreviewDeployment): ConfirmCopy {
	return {
		title: 'Delete preview',
		text: [
			'Stop and delete the preview of ',
			{ text: previewName(preview), bold: true },
			' with its address and deployments? The next push to the pull request creates a new one.',
		],
		confirmLabel: 'Delete preview',
	};
}
