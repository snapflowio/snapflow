/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { PreviewOutcome } from '../enums/preview-outcome.enum';
import type { PullRequestAction } from '../enums/pull-request-action.enum';

export interface PullRequestEvent {
	action: PullRequestAction;
	repository: string;
	id: string;
	number: number;
	title: string;
	url: string;
	author: string;
	authorId: string | null;
	sender: string | null;
	baseBranch: string;
	branch: string;
	commit: string;
	fromFork: boolean;
	labels: readonly string[];
}

export type PullRequestIdentity = Pick<
	PullRequestEvent,
	'action' | 'repository' | 'id' | 'number'
>;

export interface PreviewResult {
	applicationId: string;
	previewDeploymentId: string | null;
	deploymentId: string | null;
	outcome: PreviewOutcome;
	message: string;
}

export type PreviewVerdict = Omit<PreviewResult, 'applicationId' | 'message'>;
