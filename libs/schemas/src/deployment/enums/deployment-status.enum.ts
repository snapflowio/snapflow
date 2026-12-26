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

export enum DeploymentStatus {
	QUEUED = 'queued',
	RUNNING = 'running',
	DONE = 'done',
	ERROR = 'error',
	CANCELLED = 'cancelled',
}

export const ACTIVE_DEPLOYMENT_STATUSES = [
	DeploymentStatus.QUEUED,
	DeploymentStatus.RUNNING,
] as const;

export const FINISHED_DEPLOYMENT_STATUSES = [
	DeploymentStatus.DONE,
	DeploymentStatus.ERROR,
	DeploymentStatus.CANCELLED,
] as const;

export type FinishedDeploymentStatus =
	(typeof FINISHED_DEPLOYMENT_STATUSES)[number];

export const deploymentStatusSchema = contract(
	'DeploymentStatus',
	z.enum(DeploymentStatus).meta({
		description:
			'queued while waiting for its turn, running while its steps run, then done, error or cancelled',
	})
);
