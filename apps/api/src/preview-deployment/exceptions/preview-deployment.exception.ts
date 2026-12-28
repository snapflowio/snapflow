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
	GatewayTimeoutException,
	NotFoundException,
} from '@nestjs/common';
import { SUPPORT_EMAIL } from '@snapflow/schemas/common/constants/support.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { PreviewDeploymentErrorCode } from '../enums/preview-deployment-error-code.enum';

export const PREVIEW_DEPLOYMENT_ERRORS = {
	notFound: () =>
		new NotFoundException(
			apiError(
				PreviewDeploymentErrorCode.NOT_FOUND,
				'Preview deployment not found'
			)
		),
	sourceChanged: () =>
		new BadRequestException(
			apiError(
				PreviewDeploymentErrorCode.SOURCE_CHANGED,
				'The application no longer deploys the repository of this pull request. Set that repository as its source again, or delete the preview.'
			)
		),
	removed: () =>
		new ConflictException(
			apiError(
				PreviewDeploymentErrorCode.REMOVED,
				'The preview was removed or a newer deployment replaced this one. Check the list of previews for its current state.'
			)
		),
	routingTimeout: (seconds: number) =>
		new GatewayTimeoutException(
			apiError(
				PreviewDeploymentErrorCode.ROUTING_TIMEOUT,
				`The preview host did not route to the new version within ${seconds} seconds. Redeploy the preview; if it keeps failing, contact ${SUPPORT_EMAIL}.`
			)
		),
} as const;
