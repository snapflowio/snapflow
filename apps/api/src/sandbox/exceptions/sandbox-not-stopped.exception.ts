/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ConflictException } from '@nestjs/common';
import { SandboxErrorCode } from '../enums/sandbox-error-code.enum';

const SANDBOX_NOT_STOPPED_MESSAGE =
	'The sandbox must be stopped for this change. Stop the sandbox, wait until it is stopped, then try again.';

export class SandboxNotStoppedException extends ConflictException {
	constructor() {
		super({
			code: SandboxErrorCode.STATE_INVALID,
			message: SANDBOX_NOT_STOPPED_MESSAGE,
		});
	}
}
