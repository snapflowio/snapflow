/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { PlacementRequestDto } from '../../workload/dto/placement.dto';
import type { ServiceRelease } from '../schemas/service-release.schema';

export function rentedPlacement(
	request: PlacementRequestDto,
	{ interruptible }: Pick<ServiceRelease['resources'], 'interruptible'>
): PlacementRequestDto {
	return interruptible && !request.wholeMachine
		? { ...request, interruptible }
		: request;
}
