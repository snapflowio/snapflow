/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DriverException } from '@mikro-orm/core';
import { isTransientInfrastructureError } from '../../common/utils/error/classify-exception.util';
import { DEPLOYMENT_ERROR_FALLBACK } from '../constants/deployment.constants';

export function isPlatformFailure(error: unknown): boolean {
	return (
		error instanceof DriverException || isTransientInfrastructureError(error)
	);
}

export function deploymentErrorMessage(error: unknown): string {
	return error instanceof Error && error.message && !isPlatformFailure(error)
		? error.message
		: DEPLOYMENT_ERROR_FALLBACK;
}
