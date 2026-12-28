/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TriggerType } from '@snapflow/schemas/service/enums/trigger-type.enum';
import type { GitOauthProviderType } from '../../git-provider/types/git-provider.types';
import type { PullRequestAction } from '../../preview-deployment/enums/pull-request-action.enum';

export enum DeployEventKind {
	GIT_PUSH = 'git_push',
	IMAGE_PUSH = 'image_push',
	PULL_REQUEST = 'pull_request',
	REQUEST = 'request',
	UNSUPPORTED = 'unsupported',
}

export interface PushedCommit {
	id: string;
	message: string | null;
}

export interface GitPush {
	refType: TriggerType;
	refName: string;
	commit: PushedCommit | null;
	previousCommitId: string | null;
	changedFiles: readonly string[] | null;
	pusher: string | null;
}

export interface ImagePush {
	name: string;
	tag: string | null;
	pusher: string | null;
}

export interface PullRequestHook {
	providerType: GitOauthProviderType;
	action: PullRequestAction | null;
	repository: string;
	id: string;
	number: number;
	sender: string | null;
}

export type DeployEvent =
	| { kind: DeployEventKind.GIT_PUSH; pushes: readonly GitPush[] }
	| { kind: DeployEventKind.IMAGE_PUSH; images: readonly ImagePush[] }
	| { kind: DeployEventKind.PULL_REQUEST; pullRequest: PullRequestHook }
	| { kind: DeployEventKind.REQUEST }
	| { kind: DeployEventKind.UNSUPPORTED };
