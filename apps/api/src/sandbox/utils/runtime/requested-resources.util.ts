/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException } from '@nestjs/common';
import { apiError } from '../../../common/utils/error/api-error.util';
import type { ResizeSandboxDto } from '../../dto/resize-sandbox.dto';
import type { Sandbox } from '../../entities/sandbox.entity';
import { SandboxErrorCode } from '../../enums/sandbox-error-code.enum';

export type RequestedResources = Pick<Sandbox, 'cpu' | 'mem' | 'disk'>;

export function requestedResources(
	sandbox: RequestedResources,
	request: ResizeSandboxDto
): RequestedResources {
	if (request.disk !== undefined && request.disk < sandbox.disk) {
		throw new BadRequestException(
			apiError(
				SandboxErrorCode.RESIZE_INVALID,
				'The sandbox disk cannot shrink. Request a disk at least as large as the current one.'
			)
		);
	}
	return {
		cpu: request.cpu ?? sandbox.cpu,
		mem: request.memory ?? sandbox.mem,
		disk: request.disk ?? sandbox.disk,
	};
}

export function changesResources(
	sandbox: RequestedResources,
	resources: RequestedResources
): boolean {
	return (
		resources.cpu !== sandbox.cpu ||
		resources.mem !== sandbox.mem ||
		resources.disk !== sandbox.disk
	);
}
