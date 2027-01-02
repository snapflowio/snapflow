/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { DeployTarget } from '@snapflow/schemas/environment/enums/deploy-target.enum';
import { Machine } from '../../machine/entities/machine.entity';
import { isolatesWithContainers } from '../../machine/utils/machine-tenancy.util';
import { MachineListing } from '../../marketplace/entities/machine-listing.entity';
import { machineOpenTo } from '../../marketplace/utils/listings/listing-offer.util';
import { ENVIRONMENT_ERRORS } from '../exceptions/environment-rule.exception';

export interface DeployTargetState {
	deployTarget: DeployTarget | null;
	machineId: string | null;
	acceptsContainerIsolation: boolean;
}

export interface DeployTargetChange {
	deployTarget?: DeployTarget | null;
	machineId?: string | null;
}

async function isDeployable(
	manager: EntityManager,
	organizationId: string,
	machine: Machine
): Promise<boolean> {
	const listing = await manager.findOne(MachineListing, {
		machineId: machine.id,
	});
	return machineOpenTo(machine, listing, organizationId);
}

export async function changeDeployTarget(
	manager: EntityManager,
	organizationId: string,
	state: DeployTargetState,
	{ deployTarget, machineId }: DeployTargetChange
): Promise<DeployTargetState> {
	const next =
		deployTarget !== undefined && deployTarget !== state.deployTarget
			? { deployTarget, machineId: null, acceptsContainerIsolation: false }
			: {
					deployTarget: state.deployTarget,
					machineId: state.machineId,
					acceptsContainerIsolation: state.acceptsContainerIsolation,
				};
	const pinned = next.deployTarget === DeployTarget.MACHINE;
	if (!machineId) {
		if (pinned && (machineId === null || next.machineId === null)) {
			throw ENVIRONMENT_ERRORS.machineRequired();
		}
		return next;
	}
	if (!pinned) throw ENVIRONMENT_ERRORS.machineNotAllowed();
	const machine = await manager.findOne(Machine, { id: machineId });
	const kept = machineId === next.machineId;
	if (
		!machine ||
		!(kept || (await isDeployable(manager, organizationId, machine)))
	) {
		throw ENVIRONMENT_ERRORS.machineNotFound();
	}
	return {
		...next,
		machineId,
		acceptsContainerIsolation:
			isolatesWithContainers(machine) ||
			(kept && next.acceptsContainerIsolation),
	};
}
