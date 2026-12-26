/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { UnprocessableEntityException } from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { SECRET_PROBLEM_CODE } from '../constants/secret.constants';
import { revokedSecretBinding } from '../queries/secret-binding.query';

export async function assertBoundSecretsUsable(
	manager: EntityManager,
	workloadId: string
): Promise<void> {
	const revoked = await revokedSecretBinding(manager, workloadId);
	if (!revoked) return;
	throw new UnprocessableEntityException(
		apiError(
			SECRET_PROBLEM_CODE.VERSION_REVOKED,
			`The variable ${revoked.environmentName} uses version ${revoked.secretVersion} of the secret ${revoked.secretName}, which was revoked. Save the secret variables of the sandbox again to use the current version, then start it.`
		)
	);
}
