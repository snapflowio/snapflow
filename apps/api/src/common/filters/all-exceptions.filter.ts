/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ArgumentsHost, Catch, ExceptionFilter, Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import { redactUrl } from '../../infra/logging/utils/secret-redaction.util';
import { RETRY_AFTER_HEADER } from '../constants/header.constants';
import { classifyException } from '../utils/error/classify-exception.util';
import { errorMessage } from '../utils/error/error.util';
import { apiErrorBody } from '../utils/error/http-exception-response.util';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
	private readonly logger = new Logger(AllExceptionsFilter.name);

	catch(thrown: unknown, host: ArgumentsHost): void {
		const classified = classifyException(thrown);
		const { exception } = classified;
		const ctx = host.switchToHttp();
		const response = ctx.getResponse<Response>();
		const request = ctx.getRequest<Request>();
		if (response.headersSent) {
			this.logger.error(exception);
			response.end();
			return;
		}
		if (request.socket.destroyed) {
			this.logger.warn(
				`${request.method} ${redactUrl(request.originalUrl)} ended after the client disconnected: ${errorMessage(exception)}`
			);
			return;
		}

		if (classified.log) {
			this.logger[classified.log.level](classified.log.payload);
		}
		if (classified.retryAfterSeconds !== undefined) {
			response.setHeader(RETRY_AFTER_HEADER, classified.retryAfterSeconds);
		}
		response
			.status(classified.statusCode)
			.json(
				apiErrorBody(
					request.originalUrl,
					classified.statusCode,
					classified.body
				)
			);
	}
}
