/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import * as z from 'zod';
import { contract } from '../../common/utils/contract.util';

export enum DeploymentKind {
	DEPLOY = 'deploy',
	REDEPLOY = 'redeploy',
	ROLLBACK = 'rollback',
	RELOCATE = 'relocate',
	PREVIEW = 'preview',
	BACKUP = 'backup',
	RESTORE = 'restore',
	VOLUME_ARCHIVE = 'volume_archive',
	VOLUME_RESTORE = 'volume_restore',
	SCHEDULE = 'schedule',
}

export const QUEUED_DEPLOYMENT_KINDS = [
	DeploymentKind.DEPLOY,
	DeploymentKind.REDEPLOY,
	DeploymentKind.ROLLBACK,
	DeploymentKind.RELOCATE,
	DeploymentKind.PREVIEW,
] as const;

export type QueuedDeploymentKind = (typeof QUEUED_DEPLOYMENT_KINDS)[number];

export const RECORDED_DEPLOYMENT_KINDS = [
	DeploymentKind.BACKUP,
	DeploymentKind.RESTORE,
	DeploymentKind.VOLUME_ARCHIVE,
	DeploymentKind.VOLUME_RESTORE,
	DeploymentKind.SCHEDULE,
] as const;

export type RecordedDeploymentKind = (typeof RECORDED_DEPLOYMENT_KINDS)[number];

export const deploymentKindSchema = contract(
	'DeploymentKind',
	z.enum(DeploymentKind).meta({
		description:
			'What the deployment does: deploy, redeploy, rollback, relocate and preview run through the per-service queue; the other kinds record backup, restore, volume archive and schedule runs',
	})
);
