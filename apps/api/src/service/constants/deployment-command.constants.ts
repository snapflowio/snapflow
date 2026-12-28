/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { DEPLOYMENT_COMMAND_LIMITS } from '@snapflow/schemas/service/constants/deployment-command.constants';
import { DeploymentCommandPhase } from '../../deployment/enums/deployment-command-phase.enum';

const TIMEOUT_MINUTES =
	DEPLOYMENT_COMMAND_LIMITS.TIMEOUT_SECONDS / SECONDS_PER_MINUTE;

export const DEPLOYMENT_COMMAND_SHELL = ['sh', '-c'] as const;
export const DEPLOYMENT_COMMAND_GRACE_SECONDS = 5 * SECONDS_PER_MINUTE;
export const DEPLOYMENT_COMMAND_ABANDONED_REASON =
	'The deployment stopped waiting for the command';

export const DEPLOYMENT_COMMAND_NAME: Readonly<
	Record<DeploymentCommandPhase, string>
> = {
	[DeploymentCommandPhase.PRE_DEPLOY]: 'pre-deployment command',
	[DeploymentCommandPhase.POST_DEPLOY]: 'post-deployment command',
};

export const DEPLOYMENT_COMMAND_LOG = {
	waitingStarted: (name: string) =>
		`Waiting for the new version to start before the ${name}`,
	started: (name: string) =>
		`Running the ${name} in the first replica of the new version. It may take up to ${TIMEOUT_MINUTES} minutes`,
	reattached: (name: string) =>
		`The ${name} started before the interruption. Waiting for its result instead of running it again`,
	alreadySucceeded: (name: string) =>
		`The ${name} finished before the interruption, so it does not run again`,
	succeeded: (name: string) => `The ${name} finished successfully`,
	dataKept:
		'The data volume keeps every change the pre-deployment command made',
	postDeployIgnored: 'The new version stays in place',
	skippedOnRollback: 'A rollback does not run the deployment commands',
} as const;

export const DEPLOYMENT_COMMAND_FAILURE = {
	failed: (name: string, exitCode: number) =>
		`The ${name} failed with exit code ${exitCode}.`,
	timedOut: (name: string) =>
		`The ${name} did not finish within ${TIMEOUT_MINUTES} minutes and was stopped.`,
	unknown: (name: string, reason: string) =>
		`Snapflow cannot tell whether the ${name} finished: ${reason}. It may have run in part, so it is not run again. Check what it changed before you deploy again.`,
	noResult: 'the machine did not report a result in time',
	noReplica: (name: string) =>
		`The ${name} did not run because the service has no replica.`,
} as const;
