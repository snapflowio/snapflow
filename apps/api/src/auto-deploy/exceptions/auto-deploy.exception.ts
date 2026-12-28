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
	NotFoundException,
	PayloadTooLargeException,
	UnauthorizedException,
} from '@nestjs/common';
import { SERVICE_BULK_LIMITS } from '@snapflow/schemas/service/constants/service-bulk.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { AutoDeployErrorCode } from '../enums/auto-deploy-error-code.enum';

export const AUTO_DEPLOY_ERRORS = {
	webhookNotFound: () =>
		new NotFoundException(
			apiError(
				AutoDeployErrorCode.WEBHOOK_NOT_FOUND,
				'No service uses this deploy webhook. Copy the current webhook URL from the service.'
			)
		),
	payloadInvalid: () =>
		new BadRequestException(
			apiError(
				AutoDeployErrorCode.PAYLOAD_INVALID,
				'The webhook payload cannot be read. Send the unchanged payload of the provider as JSON, or send no body to the deploy webhook to deploy right away.'
			)
		),
	payloadTooLarge: () =>
		new PayloadTooLargeException(
			apiError(
				AutoDeployErrorCode.PAYLOAD_TOO_LARGE,
				'The webhook payload is larger than the 25 MB GitHub sends at most. Deploy the service yourself.'
			)
		),
	signatureInvalid: () =>
		new UnauthorizedException(
			apiError(
				AutoDeployErrorCode.SIGNATURE_INVALID,
				'The webhook signature does not match a connected GitHub App. Set the webhook secret of the app back to the one it was created with, or add the provider again.'
			)
		),
	noTaggedServices: () =>
		new NotFoundException(
			apiError(
				AutoDeployErrorCode.NO_TAGGED_SERVICES,
				'No application or Compose project this API key can access has this tag. Add the tag to one, then try again.'
			)
		),
	tooManyTaggedServices: () =>
		new BadRequestException(
			apiError(
				AutoDeployErrorCode.TOO_MANY_TAGGED_SERVICES,
				`A tag can deploy at most ${SERVICE_BULK_LIMITS.MAXIMUM_SERVICES} services at once. Split them over several tags.`
			)
		),
} as const;
