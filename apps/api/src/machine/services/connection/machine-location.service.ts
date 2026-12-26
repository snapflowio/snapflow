/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { apiError } from '../../../common/utils/error/api-error.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	LocationErrorCode,
	SANCTIONED_REGION_MESSAGE,
} from '../../../location/constants/location-error.constants';
import { LocationEvents } from '../../../location/constants/location-events.constants';
import { SanctionedRegionRefusedEvent } from '../../../location/events/sanctioned-region-refused.event';
import { GeoIpService } from '../../../location/services/geo-ip.service';
import { MachineListingService } from '../../../marketplace/services/machine-listing.service';
import { HostNoticeKind } from '../../../notification/constants/notice.constants';
import { HostNoticeEvent } from '../../../notification/events/host-notice.event';
import {
	enqueueHostNotice,
	noticeKey,
} from '../../../notification/utils/notice-outbox.util';
import type { Machine } from '../../entities/machine.entity';
import { MachineNotFoundException } from '../../exceptions/machine-not-found.exception';
import { lockMachineForUpdate } from '../../utils/machine-lock.util';
import { MachineAdministrationService } from '../machine-administration.service';

type LocatedMachine = Pick<
	Machine,
	'country' | 'continent' | 'region' | 'city' | 'latitude' | 'longitude'
>;

@Injectable()
export class MachineLocationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly geoIp: GeoIpService,
		private readonly eventEmitter: EventEmitter2,
		private readonly machineAdministration: MachineAdministrationService,
		private readonly listings: MachineListingService
	) {}

	locate(machine: LocatedMachine, address: string | undefined): void {
		const location = this.geoIp.locate(address);
		if (!location) return;
		machine.country = location.country;
		machine.continent = location.continent;
		machine.region = location.region;
		machine.city = location.city;
		machine.latitude = location.latitude;
		machine.longitude = location.longitude;
	}

	async assertEnrollmentAllowed(
		organizationId: string,
		address: string | undefined
	): Promise<void> {
		const place = this.geoIp.sanctionedPlace(address);
		if (!place) return;
		await this.eventEmitter.emitAsync(
			LocationEvents.SANCTIONED_REGION_REFUSED,
			new SanctionedRegionRefusedEvent(
				organizationId,
				null,
				place.country,
				place.subdivision
			)
		);
		throw new ForbiddenException(
			apiError(LocationErrorCode.SANCTIONED_REGION, SANCTIONED_REGION_MESSAGE)
		);
	}

	async withdrawIfSanctioned(
		machineId: string,
		address: string
	): Promise<void> {
		if (!this.geoIp.sanctionedPlace(address)) return;
		await this.entityManager.transactional(async (manager) => {
			const locked = await lockMachineForUpdate(manager, machineId);
			if (!locked) throw new MachineNotFoundException();
			const withdrawn = locked.withdrawnAt !== null;
			const unlisted = await this.listings.unlist(machineId);
			if (withdrawn && !unlisted) return;
			const machine = await this.machineAdministration.withdraw(machineId);
			const kind = HostNoticeKind.MACHINE_REGION_BLOCKED;
			await enqueueHostNotice(
				manager,
				new HostNoticeEvent(
					machine.organizationId,
					noticeKey(kind, machineId, address),
					{ kind, machineId, machineName: machine.name },
					await databaseNow(manager)
				)
			);
		});
	}
}
