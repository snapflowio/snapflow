/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Controller, Get, HttpStatus, StreamableFile } from '@nestjs/common';
import {
	ApiOperation,
	ApiProduces,
	ApiResponse,
	ApiTags,
} from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Request } from 'express';
import { Audit } from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { RequireFreshSession } from '../../auth/decorators/require-fresh-session.decorator';
import { SanctionedPersonAccess } from '../../auth/decorators/sanctioned-person-access.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import {
	isOrganizationAuthContext,
	type OrganizationAuthContext,
} from '../../common/types/organization-auth-context.types';
import { DATA_EXPORT } from '../constants/data-export.constants';
import { DataExportService } from '../services/data-export.service';
import { jsonDownload } from '../utils/json-download.util';

const signedInUserId = (request: Request): string | null =>
	isOrganizationAuthContext(request.user) ? request.user.userId : null;

@Controller('users/me')
@ApiTags(OpenApiTag.USERS)
@AllowAuthMethods([AuthMethod.SESSION])
@SanctionedPersonAccess()
export class AccountDataExportController {
	constructor(private readonly exports: DataExportService) {}

	@Get('export')
	@ApiOperation({
		summary: 'Download the personal data Snapflow holds about you',
		operationId: 'exportAccountData',
	})
	@ApiProduces(DATA_EXPORT.CONTENT_TYPE)
	@ApiResponse({
		status: HttpStatus.OK,
		schema: { type: 'string', format: 'binary' },
	})
	@RequireFreshSession()
	@Audit({
		action: AuditAction.EXPORT,
		targetType: AuditTarget.USER,
		targetIdFromRequest: signedInUserId,
	})
	async exportAccountData(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<StreamableFile> {
		return jsonDownload(
			await this.exports.account(authContext.userId),
			DATA_EXPORT.ACCOUNT_FILENAME
		);
	}
}
