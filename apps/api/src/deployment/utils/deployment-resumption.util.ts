/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { WorkInterruptedError } from '../../common/exceptions/work-interrupted.exception';
import { isTransientInfrastructureError } from '../../common/utils/error/classify-exception.util';

export function isDeploymentResumable(
	error: unknown,
	interruption: AbortSignal
): boolean {
	return (
		interruption.aborted ||
		error instanceof WorkInterruptedError ||
		isTransientInfrastructureError(error)
	);
}
