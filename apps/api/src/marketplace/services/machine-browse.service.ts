/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { PlacementBillingCapacityService } from '../../billing/services/placement/placement-billing-capacity.service';
import { CommonErrorCode } from '../../common/enums/common-error-code.enum';
import { commonApiError } from '../../common/utils/error/api-error.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { GeoIpService } from '../../location/services/geo-ip.service';
import { gpuExportGate } from '../../placement/queries/gpu-export-restriction.query';
import { SettingsService } from '../../settings/services/settings.service';
import { MachineBenchmark } from '../../verification/entities/machine-benchmark.entity';
import { BenchmarkState } from '../../verification/enums/benchmark-state.enum';
import { MACHINE_BENCHMARK_HISTORY_LIMIT } from '../constants/marketplace.constants';
import {
	type ListingPageDto,
	type MachineDetailDto,
	toListingPageDto,
	toMachineDetailDto,
} from '../dto/machine.dto';
import type {
	ListListingsQueryDto,
	MachineShapeQueryDto,
} from '../dto/machine-browse-query.dto';
import { MachineUnavailableReason } from '../enums/machine-unavailable-reason.enum';
import { MarketplaceErrorCode } from '../enums/marketplace-error-code.enum';
import {
	type MachineBrowseFilter,
	type MachineBrowseRow,
	machineBrowseQuery,
} from '../queries/machine-browse.query';
import {
	type BrowseMachine,
	browseDemand,
	browseFilter,
	browseSelection,
	decodeBrowseCursor,
	hostUnavailableReason,
	machineOffer,
	selectBrowsePage,
} from '../utils/listings/machine-browse.util';

const SINGLE_MACHINE_LIMIT = 1;

@Injectable()
export class MachineBrowseService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly settings: SettingsService,
		private readonly capacity: PlacementBillingCapacityService,
		private readonly geoIp: GeoIpService,
		private readonly config: TypedConfigService
	) {}

	async list(
		query: ListListingsQueryDto,
		organizationId: string,
		callerAddress: string | undefined
	): Promise<ListingPageDto> {
		const cursor = query.cursor ? decodeBrowseCursor(query.cursor) : undefined;
		if (cursor === null) {
			throw new BadRequestException(
				commonApiError(CommonErrorCode.CURSOR_INVALID)
			);
		}
		const caller = this.geoIp.locate(callerAddress);
		const machines = await this.machines({
			...browseFilter(query, organizationId),
			order: { sort: query.sort, origin: caller },
		});
		const page = selectBrowsePage(
			machines,
			browseSelection(query, cursor, caller)
		);
		return toListingPageDto(page);
	}

	async get(
		machineId: string,
		query: MachineShapeQueryDto,
		organizationId: string
	): Promise<MachineDetailDto> {
		const [machine] = await this.machines({
			customerOrganizationId: organizationId,
			...browseDemand(query),
			machineId,
			limit: SINGLE_MACHINE_LIMIT,
		});
		if (!machine) {
			throw new NotFoundException({
				code: MarketplaceErrorCode.MACHINE_NOT_FOUND,
				message:
					'Machine not found, or too small for this shape. Try a smaller shape or another machine.',
			});
		}
		const benchmark = await this.entityManager.findOne(
			MachineBenchmark,
			{ machineId },
			{ orderBy: { issuedAt: QueryOrder.DESC } }
		);
		const passed = await this.entityManager.find(
			MachineBenchmark,
			{ machineId, state: BenchmarkState.PASSED, completedAt: { $ne: null } },
			{
				orderBy: { completedAt: QueryOrder.DESC, id: QueryOrder.DESC },
				limit: MACHINE_BENCHMARK_HISTORY_LIMIT,
			}
		);
		return toMachineDetailDto(machine, benchmark, passed);
	}

	private async machines(
		filter: MachineBrowseFilter
	): Promise<BrowseMachine[]> {
		const query = machineBrowseQuery(filter, [
			gpuExportGate(
				filter.customerOrganizationId,
				this.config.get('sanctions.gpuRestrictedCustomerCountries')
			),
		]);
		const rows = await this.entityManager.execute<MachineBrowseRow[]>(
			query.sql,
			query.bindings
		);
		const fees = await this.settings.get();
		const priced = rows.flatMap((row) => {
			const offer = machineOffer(row, filter, fees);
			return offer
				? [
						{
							row,
							offer,
							unavailableReason: hostUnavailableReason(row),
						},
					]
				: [];
		});
		const withinExposure = await this.withinExposure(priced);
		return priced.map((machine) =>
			machine.unavailableReason === null &&
			!withinExposure.has(machine.row.machine_id)
				? {
						...machine,
						unavailableReason: MachineUnavailableReason.EXPOSURE_LIMITED,
					}
				: machine
		);
	}

	private async withinExposure(
		machines: readonly BrowseMachine[]
	): Promise<Set<string>> {
		const candidates = machines
			.filter((machine) => machine.unavailableReason === null)
			.map((machine) => ({
				machineId: machine.row.machine_id,
				hostOrganizationId: machine.row.organization_id,
				hourlyGrossMicroUsd: machine.offer.hourly.priceMicroUsd,
			}));
		return new Set(
			(await this.capacity.withinExposure(this.entityManager, candidates)).map(
				({ machineId }) => machineId
			)
		);
	}
}
