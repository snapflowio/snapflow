/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ForbiddenException, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { apiError } from '../../common/utils/error/api-error.util';
import {
	LocationErrorCode,
	SANCTIONED_REGION_MESSAGE,
} from '../constants/location-error.constants';
import { LocationEvents } from '../constants/location-events.constants';
import { SanctionedRegionRefusedEvent } from '../events/sanctioned-region-refused.event';
import { GeoIpService } from './geo-ip.service';

@Injectable()
export class DeclaredCountryService {
	constructor(
		private readonly geoIp: GeoIpService,
		private readonly events: EventEmitter2
	) {}

	async refuseSanctioned(
		{ organizationId, userId }: OrganizationAuthContext,
		countries: readonly string[]
	): Promise<void> {
		const country = countries.find((declared) =>
			this.geoIp.sanctionsCountry(declared)
		);
		if (country === undefined) return;
		await this.events.emitAsync(
			LocationEvents.SANCTIONED_REGION_REFUSED,
			new SanctionedRegionRefusedEvent(organizationId, userId, country, null)
		);
		throw new ForbiddenException(
			apiError(LocationErrorCode.SANCTIONED_REGION, SANCTIONED_REGION_MESSAGE)
		);
	}
}
