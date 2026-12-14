/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException } from '@nestjs/common';
import { SandboxErrorCode } from '../enums/sandbox-error-code.enum';

const SANDBOX_NOT_PLACED_MESSAGE =
	'The sandbox is not placed on a machine. Start the sandbox once, then try again.';

export class SandboxNotPlacedException extends BadRequestException {
	constructor() {
		super({
			code: SandboxErrorCode.NOT_PLACED,
			message: SANDBOX_NOT_PLACED_MESSAGE,
		});
	}
}
