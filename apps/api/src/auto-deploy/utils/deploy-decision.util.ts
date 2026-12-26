/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApplicationSourceType } from '@snapflow/schemas/application/enums/application-source-type.enum';
import { DeployWebhookIgnoredReason } from '@snapflow/schemas/deployment/enums/deploy-webhook-ignored-reason.enum';
import { LATEST_IMAGE_TAG } from '@snapflow/schemas/registry/constants/image-reference.constants';
import { ImageReference } from '@snapflow/schemas/registry/values/image-reference.value';
import { TriggerType } from '@snapflow/schemas/service/enums/trigger-type.enum';
import { Application } from '../../application/entities/application.entity';
import { commitDescription } from '../../git-source/constants/git-source.constants';
import type { GitSourcedService } from '../../git-source/entities/git-sourced-service.entity';
import { commitSubject } from '../../git-source/utils/commit-subject.util';
import { activeGitSource } from '../../git-source/utils/git-source.util';
import { asksToSkip } from '../../git-source/utils/skip-keyword.util';
import { SERVICE_DEPLOYMENT_TITLES } from '../../service/constants/service.constants';
import {
	AUTO_DEPLOY_TITLES,
	IGNORED_MESSAGES,
} from '../constants/auto-deploy.constants';
import type { DeployWebhookResultDto } from '../dto/auto-deploy.dto';
import type { GitPush, ImagePush } from '../types/deploy-event.types';

export interface DeployDecision {
	title: string;
	description?: string;
	commit: string | null;
	pusher: string | null;
}

export type DeployVerdict = DeployDecision | DeployWebhookIgnoredReason;

export const REQUESTED_DEPLOY: DeployDecision = {
	title: SERVICE_DEPLOYMENT_TITLES.WEBHOOK,
	commit: null,
	pusher: null,
};

export function isIgnored(
	verdict: DeployVerdict
): verdict is DeployWebhookIgnoredReason {
	return typeof verdict === 'string';
}

export function ignoredDeploy(
	reason: DeployWebhookIgnoredReason
): DeployWebhookResultDto {
	return {
		deploymentId: null,
		ignored: { reason, message: IGNORED_MESSAGES[reason] },
		preview: null,
	};
}

export function judgeGitPush(
	sourced: GitSourcedService,
	{ refType, refName, commit, pusher }: GitPush
): DeployVerdict {
	const source = activeGitSource(sourced);
	if (!source) return DeployWebhookIgnoredReason.SOURCE_MISMATCH;
	if (refType !== sourced.triggerType) {
		return DeployWebhookIgnoredReason.TRIGGER_MISMATCH;
	}
	const isBranch = refType === TriggerType.PUSH;
	if (isBranch && refName !== source.branch) {
		return DeployWebhookIgnoredReason.BRANCH_MISMATCH;
	}
	if (!commit) return DeployWebhookIgnoredReason.REF_DELETED;
	const message = commit.message ?? '';
	if (isBranch && asksToSkip(message)) {
		return DeployWebhookIgnoredReason.SKIPPED_BY_COMMIT;
	}
	return {
		title: isBranch
			? commitSubject(message) || SERVICE_DEPLOYMENT_TITLES.WEBHOOK
			: AUTO_DEPLOY_TITLES.tag(refName),
		description: commitDescription(commit.id),
		commit: commit.id,
		pusher,
	};
}

export function judgeImagePush(
	sourced: GitSourcedService,
	{ name, tag, pusher }: ImagePush
): DeployVerdict {
	const dockerImage = deployedDockerImage(sourced);
	if (!dockerImage) return DeployWebhookIgnoredReason.SOURCE_MISMATCH;
	const image = ImageReference.tryParse(dockerImage);
	if (
		!image ||
		image.digest ||
		image.name !== name ||
		(image.tag ?? LATEST_IMAGE_TAG) !== tag
	) {
		return DeployWebhookIgnoredReason.IMAGE_MISMATCH;
	}
	return {
		title: AUTO_DEPLOY_TITLES.image(`${name}:${tag}`),
		commit: null,
		pusher,
	};
}

function deployedDockerImage(sourced: GitSourcedService): string | null {
	return sourced instanceof Application &&
		sourced.sourceType === ApplicationSourceType.DOCKER
		? sourced.dockerImage
		: null;
}
