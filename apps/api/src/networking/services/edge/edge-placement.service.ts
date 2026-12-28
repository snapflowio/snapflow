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
import { EDGE_STATUS } from '../../enums/edge-status.enum';
import {
	NETWORK_PROTOCOL,
	type NetworkProtocol,
} from '../../enums/network-protocol.enum';
import {
	findReportedEdgeVersions,
	selectEdgeId,
} from '../../queries/edge-placement.query';
import { servesReservedPorts } from '../../utils/edge/edge-port-inventory.util';
import { PublicPortReservationService } from '../exposure/public-port-reservation.service';

@Injectable()
export class EdgePlacementService {
	constructor(
		private readonly settings: SettingsService,
		private readonly reservations: PublicPortReservationService
	) {}

	async select(
		manager: EntityManager,
		exposure: Exposure,
		machineId: string,
		observedAt: Date,
		preferredEdgeIds: string[]
	): Promise<Edge | null> {
		const edgeId = await selectEdgeId(manager, {
			exposureId: exposure.id,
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
			preferredEdgeIds,
			excludedEdgeIds: [
				...(await this.outdatedEdgeIds(manager)),
				...(await this.edgesWithoutReservedPorts(manager, exposure.protocol)),
			],
		});
		return edgeId
			? manager.findOne(Edge, { id: edgeId }, { refresh: true })
			: null;
	}

	private async edgesWithoutReservedPorts(
		manager: EntityManager,
		protocol: NetworkProtocol
	): Promise<string[]> {
		if (protocol === NETWORK_PROTOCOL.HTTP) return [];
		const edges = await manager.find(
			Edge,
			{ status: EDGE_STATUS.ACTIVE },
			{
				fields: ['id', 'portInventory', 'supportedProtocols'],
				disableIdentityMap: true,
			}
		);
		return edges
			.filter(
				(edge) => !servesReservedPorts(edge, this.reservations.reservedRanges)
			)
			.map(({ id }) => id);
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
