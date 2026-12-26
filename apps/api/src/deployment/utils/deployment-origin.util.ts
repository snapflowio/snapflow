/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DeploymentTrigger } from '@snapflow/schemas/deployment/enums/deployment-trigger.enum';
import {
	AUTH_CREDENTIAL_TYPES,
	type AuthCredential,
} from '../../common/types/organization-auth-context.types';
import type { DeploymentOrigin } from '../services/deployment-queue.service';

export const MANUAL_ORIGIN: DeploymentOrigin = {
	trigger: DeploymentTrigger.MANUAL,
	triggeredBy: null,
};

export function credentialOrigin(credential: AuthCredential): DeploymentOrigin {
	return credential.type === AUTH_CREDENTIAL_TYPES.API_KEY
		? {
				trigger: DeploymentTrigger.API,
				triggeredBy: credential.name,
				apiKeyId: credential.id,
			}
		: MANUAL_ORIGIN;
}
