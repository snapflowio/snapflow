/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { NotFoundException } from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { TemplateErrorCode } from '../enums/template-error-code.enum';

export class TemplateDeploymentNotFoundException extends NotFoundException {
	constructor(deploymentId: string) {
		super(
			apiError(
				TemplateErrorCode.DEPLOYMENT_NOT_FOUND,
				`Template deployment ${deploymentId} was not found. List the template deployments to see the available IDs.`
			)
		);
	}
}
