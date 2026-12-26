/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException } from '@nestjs/common';
import { EXPOSURE_PROVISIONING_LOCK_NAMESPACE } from '../../../common/constants/advisory-lock.constants';
import { apiError } from '../../../common/utils/error/api-error.util';
import { lockAdvisoryKey } from '../../../infra/database/utils/advisory-lock.util';
import { NETWORKING_LIMITS } from '../../constants/networking.constants';
import { Exposure } from '../../entities/exposure.entity';
import { EXPOSURE_DESIRED_STATE } from '../../enums/exposure-desired-state.enum';
import { EXPOSURE_KIND } from '../../enums/exposure-kind.enum';
import { NetworkingErrorCode } from '../../enums/networking-error-code.enum';

const { maximumExposuresPerOrganization, maximumExposuresPerSandbox } =
	NETWORKING_LIMITS;

const LOCK_FREE_EXPOSURES =
	maximumExposuresPerOrganization - maximumExposuresPerSandbox;

const EXPOSURE_POOL = {
	ROUTES: {
		kind: { $ne: EXPOSURE_KIND.SYSTEM },
		message: `Your team has reached its limit of ${maximumExposuresPerOrganization} routes. Delete a domain, port or preview you no longer need, then try again.`,
	},
	SESSIONS: {
		kind: EXPOSURE_KIND.SYSTEM,
		message: `Your team has reached its limit of ${maximumExposuresPerOrganization} open sessions. Wait until a terminal, desktop, file or log session ends, then try again.`,
	},
} as const;

export async function assertOrganizationExposureRoom(
	manager: EntityManager,
	organizationId: string,
	pool: keyof typeof EXPOSURE_POOL
): Promise<void> {
	const { kind, message } = EXPOSURE_POOL[pool];
	const countRouted = () =>
		manager.count(Exposure, {
			organizationId,
			kind,
			desiredState: {
				$in: [EXPOSURE_DESIRED_STATE.ACTIVE, EXPOSURE_DESIRED_STATE.DELETING],
			},
		});
	if ((await countRouted()) < LOCK_FREE_EXPOSURES) return;
	await lockAdvisoryKey(
		manager,
		organizationId,
		EXPOSURE_PROVISIONING_LOCK_NAMESPACE
	);
	if ((await countRouted()) < maximumExposuresPerOrganization) return;
	throw new ConflictException(
		apiError(NetworkingErrorCode.EXPOSURE_LIMIT_REACHED, message)
	);
}
