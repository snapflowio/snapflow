/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { TEMPLATE_DEPLOYMENT_PHASE } from '../enums/template-deployment-phase.enum';
import { TEMPLATE_SECRET_ORIGIN } from '../enums/template-secret-origin.enum';
import { TEMPLATE_DEPLOYMENT_SLUG_PATTERN } from './template.constants';

export const TEMPLATE_DATABASE_CHECK = {
	versionVerification: '("verifiedAt" is null) = ("verificationRunId" is null)',
	deploymentPhase: `"phase" IN (${sqlValueList(TEMPLATE_DEPLOYMENT_PHASE)})`,
	deploymentSlug: `"slug" ~ '${TEMPLATE_DEPLOYMENT_SLUG_PATTERN.source}'`,
	deploymentError: '("errorCode" is null) = ("errorReason" is null)',
	deploymentPreviousVersion:
		'"previousVersionKey" is null or "previousVersionKey" <> "versionKey"',
	deploymentExternalProbe:
		'("externalProbeAt" is null) = ("externalProbeOk" is null)',
	secretOrigin: `"origin" IN (${sqlValueList(TEMPLATE_SECRET_ORIGIN)})`,
} as const;
