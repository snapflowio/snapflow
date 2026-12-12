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

import type {
	DeployTemplate,
	ListTemplateDeploymentsData,
	TemplateQuoteRequest,
	UpdateTemplateDeployment,
	UpgradeTemplateDeployment,
} from '@snapflow/api-client';
import type { Placement } from './snapflow.types.js';
import type { AbortOptions } from './utils/async.js';
import type { IdempotentOperationOptions } from './utils/idempotency.js';

export const TemplateDeployWaitFor = {
	READY: 'ready',
	CREATED: 'created',
} as const;

export type TemplateDeployWaitFor =
	(typeof TemplateDeployWaitFor)[keyof typeof TemplateDeployWaitFor];

export type QuoteTemplateParams = Omit<TemplateQuoteRequest, 'placement'> & {
	placement?: Placement;
};

export type DeployTemplateParams = Omit<DeployTemplate, 'placement'> & {
	placement?: Placement;
};

export interface TemplateWaitOptions extends AbortOptions {
	timeout?: number;
}

export interface DeployTemplateOptions
	extends TemplateWaitOptions,
		IdempotentOperationOptions {
	waitFor?: TemplateDeployWaitFor;
}

export type UpdateTemplateDeploymentParams = UpdateTemplateDeployment;

export type UpgradeTemplateDeploymentParams = UpgradeTemplateDeployment;

export interface DeleteTemplateDeploymentOptions extends AbortOptions {
	deleteData?: boolean;
}

export type ListTemplateDeploymentsQuery = Omit<
	NonNullable<ListTemplateDeploymentsData['query']>,
	'cursor'
>;
