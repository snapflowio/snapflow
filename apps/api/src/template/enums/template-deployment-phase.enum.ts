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

export const TEMPLATE_DEPLOYMENT_PHASE = {
	PROVISIONING: 'provisioning',
	STARTING: 'starting',
	READY: 'ready',
	UNREACHABLE: 'unreachable',
	STOPPED: 'stopped',
	RESPECIFYING: 'respecifying',
	RESPEC_FAILED: 'respec-failed',
	FAILED: 'failed',
	DELETING: 'deleting',
} as const;

export type TemplateDeploymentPhase =
	(typeof TEMPLATE_DEPLOYMENT_PHASE)[keyof typeof TEMPLATE_DEPLOYMENT_PHASE];

export const templateDeploymentPhaseSchema = contract(
	'TemplateDeploymentPhase',
	z.enum(TEMPLATE_DEPLOYMENT_PHASE)
);
