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

export enum DeploymentTrigger {
	MANUAL = 'manual',
	API = 'api',
	DEPLOY_WEBHOOK = 'deploy_webhook',
	GIT_PROVIDER = 'git_provider',
	SYSTEM = 'system',
}

export const AUTOMATIC_DEPLOYMENT_TRIGGERS = [
	DeploymentTrigger.DEPLOY_WEBHOOK,
	DeploymentTrigger.GIT_PROVIDER,
] as const;

export type AutomaticDeploymentTrigger =
	(typeof AUTOMATIC_DEPLOYMENT_TRIGGERS)[number];

export const deploymentTriggerSchema = contract(
	'DeploymentTrigger',
	z.enum(DeploymentTrigger).meta({
		description:
			'What started the deployment: a request for this service, a deploy by tag with an API key, its deploy webhook URL, a push its git provider reported, or Snapflow itself, such as a move away from an offline machine',
	})
);
