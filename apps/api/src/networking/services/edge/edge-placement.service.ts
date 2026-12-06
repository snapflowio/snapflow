/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { addMilliseconds } from '../../../common/utils/time.util';
import { predatesMinimumRelease } from '../../../machine/utils/machine-release-gate.util';
import { SettingsService } from '../../../settings/services/settings.service';
import { EDGE_REACHABILITY } from '../../constants/edge.constants';
import { NETWORKING_RECONCILIATION } from '../../constants/networking.constants';
import { Edge } from '../../entities/edge.entity';
import type { Exposure } from '../../entities/exposure.entity';
import {
	findReportedEdgeVersions,
	selectEdgeId,
} from '../../queries/edge-placement.query';

@Injectable()
export class EdgePlacementService {
	constructor(private readonly settings: SettingsService) {}

	async select(
		manager: EntityManager,
		exposure: Exposure,
		machineId: string,
		observedAt: Date,
		preferredEdgeId?: string
	): Promise<Edge | null> {
		const edgeId = await selectEdgeId(manager, {
			machineId,
			protocol: exposure.protocol,
			observedAt,
			heartbeatAfter: addMilliseconds(
				observedAt,
				-NETWORKING_RECONCILIATION.edgeHeartbeatMaximumAgeMilliseconds
			),
			reachableAfter: addMilliseconds(
				observedAt,
				-EDGE_REACHABILITY.maximumAgeMilliseconds
			),
			preferredEdgeId: preferredEdgeId ?? null,
			excludedEdgeIds: await this.outdatedEdgeIds(manager),
		});
		return edgeId
			? manager.findOne(Edge, { id: edgeId }, { refresh: true })
			: null;
	}

	private async outdatedEdgeIds(manager: EntityManager): Promise<string[]> {
		const { minimumMachineReleaseVersion } = await this.settings.get();
		if (minimumMachineReleaseVersion === null) return [];
		const edges = await findReportedEdgeVersions(manager);
		return edges
			.filter(({ version }) =>
				predatesMinimumRelease(version, minimumMachineReleaseVersion)
			)
			.map(({ id }) => id);
	}
}
