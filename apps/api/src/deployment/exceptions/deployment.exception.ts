/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BadRequestException,
	ConflictException,
	HttpException,
	HttpStatus,
	NotFoundException,
} from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { DEPLOYMENT_QUEUE_MAXIMUM_QUEUED } from '../constants/deployment.constants';
import { DeploymentErrorCode } from '../enums/deployment-error-code.enum';

export const DEPLOYMENT_ERRORS = {
	notFound: () =>
		new NotFoundException(
			apiError(DeploymentErrorCode.NOT_FOUND, 'Deployment not found')
		),
	notQueued: () =>
		new ConflictException(
			apiError(
				DeploymentErrorCode.NOT_QUEUED,
				'Only a queued deployment can be cancelled. Kill it instead if it is already running.'
			)
		),
	notRunning: () =>
		new BadRequestException(
			apiError(DeploymentErrorCode.NOT_RUNNING, 'Deployment is not running')
		),
	stillActive: () =>
		new ConflictException(
			apiError(
				DeploymentErrorCode.STILL_ACTIVE,
				'A queued or running deployment cannot be deleted. Cancel or kill it first.'
			)
		),
	queueFull: () =>
		new HttpException(
			apiError(
				DeploymentErrorCode.QUEUE_FULL,
				`This service already has ${DEPLOYMENT_QUEUE_MAXIMUM_QUEUED} queued deployments. Wait until some of them ran, or clean the queue.`
			),
			HttpStatus.TOO_MANY_REQUESTS
		),
	rollbackNotFound: () =>
		new NotFoundException(
			apiError(DeploymentErrorCode.ROLLBACK_NOT_FOUND, 'Rollback not found')
		),
	rollbackContextNotFound: () =>
		new NotFoundException(
			apiError(
				DeploymentErrorCode.ROLLBACK_CONTEXT_NOT_FOUND,
				'Rollback context not found. Deploy the service again to create a new rollback.'
			)
		),
	rollbackOutdated: () =>
		new ConflictException(
			apiError(
				DeploymentErrorCode.ROLLBACK_OUTDATED,
				'This version was saved in a format that can no longer be restored. Roll back to a newer version, or deploy the service again to create one.'
			)
		),
	rollbackImageMissing: (image: string) =>
		new ConflictException(
			apiError(
				DeploymentErrorCode.ROLLBACK_IMAGE_MISSING,
				`The platform registry no longer has ${image}. Deploy again to save this version.`
			)
		),
} as const;
