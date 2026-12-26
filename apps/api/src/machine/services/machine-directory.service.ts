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
import { Injectable } from '@nestjs/common';
import type { CursorPage } from '../../common/dto/cursor-page.dto';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { locationWhere } from '../../location/utils/location-constraint.util';
import { MachineMarketplaceService } from '../../marketplace/services/machine-marketplace.service';
import { Organization } from '../../organization/entities/organization.entity';
import { isSuspensionActive } from '../../organization/utils/organization-suspension.util';
import { retiringVolumeCounts } from '../../volume/queries/volume-retirement.query';
import type { MachineListQueryDto } from '../dto/machine.dto';
import { type MachineFullDto, toMachineFullDto } from '../dto/machine-full.dto';
import { toMachineRevocationStatusDto } from '../dto/machine-revocation.dto';
import { Machine } from '../entities/machine.entity';
import { openRevocations } from '../utils/machine-revocation.util';
import { MachineService } from './machine.service';

@Injectable()
export class MachineDirectoryService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly marketplace: MachineMarketplaceService,
		private readonly machines: MachineService
	) {}

	async findAllFull(
		limit: number,
		cursor?: string,
		location?: string
	): Promise<CursorPage<MachineFullDto>> {
		const page = await findCursorPage(this.entityManager, Machine, {
			where: locationWhere(location),
			orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC },
			limit,
			cursor,
		});
		return { ...page, items: await this.toFullDtos(page.items) };
	}

	async findAllByOrganization(
		organizationId: string,
		query: MachineListQueryDto
	): Promise<CursorPage<MachineFullDto>> {
		const page = await findCursorPage(this.entityManager, Machine, {
			where: {
				organizationId,
				...locationWhere(query.location),
				...(query.enrollmentKeyId !== undefined && {
					enrollmentKeyId: query.enrollmentKeyId,
				}),
			},
			orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC },
			limit: query.limit,
			cursor: query.cursor,
		});
		return {
			...page,
			items: await this.forHost(
				organizationId,
				await this.toFullDtos(page.items)
			),
		};
	}

	async findOneFullOrFail(id: string): Promise<MachineFullDto> {
		const machine = await this.machines.findOneOrFail(id);
		const [full] = await this.forHost(
			machine.organizationId,
			await this.toFullDtos([machine])
		);
		return full;
	}

	async toFullDto(machine: Machine): Promise<MachineFullDto> {
		const [full] = await this.toFullDtos([machine]);
		return full;
	}

	private async forHost(
		organizationId: string | null,
		machines: MachineFullDto[]
	): Promise<MachineFullDto[]> {
		if (organizationId === null) return machines;
		const organization = await this.entityManager.findOne(
			Organization,
			organizationId
		);
		return organization && isSuspensionActive(organization)
			? machines.map((machine) => ({ ...machine, paymentHolds: null }))
			: machines;
	}

	private async toFullDtos(
		machines: readonly Machine[]
	): Promise<MachineFullDto[]> {
		const statuses = await this.marketplace.statuses(machines);
		const retiringVolumes = await retiringVolumeCounts(
			this.entityManager,
			machines
				.filter((machine) => machine.withdrawnAt !== null)
				.map((machine) => machine.id)
		);
		const revocations = await openRevocations(
			this.entityManager,
			machines.map((machine) => machine.id)
		);
		return machines.map((machine) => {
			const revocation = revocations.get(machine.id);
			return toMachineFullDto(
				machine,
				statuses.get(machine.id) ?? null,
				retiringVolumes.get(machine.id) ?? 0,
				revocation ? toMachineRevocationStatusDto(revocation) : null
			);
		});
	}
}
