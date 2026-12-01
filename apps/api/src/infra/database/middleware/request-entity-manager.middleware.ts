/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MikroORM, RequestContext } from '@mikro-orm/core';
import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { RequestAbortedError } from '../../../common/exceptions/request-aborted.exception';
import { runWithAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import {
	CANCELLABLE_REQUEST_METHODS,
	DISCONNECTED_CLIENT_QUERY_ABORT,
	RESPONSE_CLOSE_EVENT,
} from '../constants/query-cancellation.constants';

@Injectable()
export class RequestEntityManagerMiddleware implements NestMiddleware {
	constructor(private readonly orm: MikroORM) {}

	use(request: Request, response: Response, next: NextFunction): void {
		if (!CANCELLABLE_REQUEST_METHODS.has(request.method)) {
			RequestContext.create(this.orm.em, next);
			return;
		}
		const disconnected = new AbortController();
		response.once(RESPONSE_CLOSE_EVENT, () => {
			if (response.writableFinished) return;
			disconnected.abort(
				new RequestAbortedError(request.method, request.originalUrl)
			);
		});
		RequestContext.create(
			this.orm.em,
			() => runWithAbortSignal(disconnected.signal, next),
			{ signal: disconnected.signal, ...DISCONNECTED_CLIENT_QUERY_ABORT }
		);
	}
}
