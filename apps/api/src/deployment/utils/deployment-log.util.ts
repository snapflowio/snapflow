/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DEPLOYMENT_FAILURE_LINE,
	DEPLOYMENT_STEP_HEADER_PREFIX,
} from '../constants/deployment.constants';

export function deploymentStepHeader(title: string): string {
	return `${DEPLOYMENT_STEP_HEADER_PREFIX}${title}`;
}

export function deploymentFailureLines(message: string): string[] {
	return [message, DEPLOYMENT_FAILURE_LINE];
}

export function rollbackDeploymentDescription(version: number): string {
	return `Version ${version}`;
}
