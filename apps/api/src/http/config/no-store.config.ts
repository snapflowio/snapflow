/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { NextFunction, Request, Response } from 'express';

const CACHE_CONTROL_HEADER = 'Cache-Control';
const NO_STORE = 'no-store';

export function noStoreResponses(
	_request: Request,
	response: Response,
	next: NextFunction
): void {
	response.setHeader(CACHE_CONTROL_HEADER, NO_STORE);
	next();
}
