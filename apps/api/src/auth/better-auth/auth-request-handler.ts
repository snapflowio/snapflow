/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException } from '@nestjs/common';
import { toNodeHandler } from 'better-auth/node';
import type { Request, Response } from 'express';
import { CommonErrorCode } from '../../common/enums/common-error-code.enum';
import { isDatabaseDataException } from '../../infra/database/utils/serializable-transaction.util';
import type { Auth } from './better-auth.config';

const MALFORMED_AUTH_VALUE_MESSAGE =
	'The request holds a value in the wrong format, for example an ID that is not a UUID.';

export function authRequestHandler(
	auth: Auth
): (request: Request, response: Response) => Promise<void> {
	const handle = toNodeHandler(auth);
	return async (request, response) => {
		try {
			await handle(request, response);
		} catch (error) {
			if (isMalformedValue(error)) {
				throw new BadRequestException({
					code: CommonErrorCode.BAD_REQUEST,
					message: MALFORMED_AUTH_VALUE_MESSAGE,
				});
			}
			throw error;
		}
	};
}

function isMalformedValue(error: unknown): boolean {
	return (
		isDatabaseDataException(error) ||
		(error instanceof Error && isDatabaseDataException(error.cause))
	);
}
