/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export const TEMPLATE_DEPLOYMENT_FAILURE = {
	SANDBOX_FAILED: 'sandbox_failed',
	SANDBOX_DELETED: 'sandbox_deleted',
	RESTART_LIMIT_REACHED: 'restart_limit_reached',
	WORKLOAD_FAILED: 'workload_failed',
	BACKUP_FAILED: 'backup_failed',
	RESPEC_FAILED: 'respec_failed',
} as const;

export type TemplateDeploymentFailure =
	(typeof TEMPLATE_DEPLOYMENT_FAILURE)[keyof typeof TEMPLATE_DEPLOYMENT_FAILURE];

export const templateDeploymentFailureSchema = contract(
	'TemplateDeploymentFailure',
	z.enum(TEMPLATE_DEPLOYMENT_FAILURE)
);
