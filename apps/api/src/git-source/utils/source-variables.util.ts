/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SERVICE_VARIABLE } from '../../service/constants/service.constants';

export function sourceVariables(
	branch: string,
	commit: string | null
): Readonly<Record<string, string>> {
	return {
		[SERVICE_VARIABLE.BRANCH]: branch,
		...(commit && { [SERVICE_VARIABLE.COMMIT]: commit }),
	};
}
