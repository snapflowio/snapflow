/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CanActivate,
	type ExecutionContext,
	ForbiddenException,
	Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Request } from 'express';
import { isOrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { apiError } from '../../common/utils/error/api-error.util';
import {
	LocationErrorCode,
	SANCTIONED_REGION_MESSAGE,
} from '../constants/location-error.constants';
import { LocationEvents } from '../constants/location-events.constants';
import { SanctionedRegionCheckApplies } from '../decorators/sanctioned-region-check.decorator';
import { SanctionedRegionRefusedEvent } from '../events/sanctioned-region-refused.event';
import { GeoIpService } from '../services/geo-ip.service';

@Injectable()
export class SanctionedRegionGuard implements CanActivate {
	constructor(
		private readonly reflector: Reflector,
		private readonly geoIp: GeoIpService,
		private readonly eventEmitter: EventEmitter2
	) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const request = context.switchToHttp().getRequest<Request>();
		const applies = this.reflector.get(
			SanctionedRegionCheckApplies,
			context.getHandler()
		);
		if (!applies(request)) return true;
		const place = this.geoIp.sanctionedPlace(request.ip);
		if (!place) return true;
		const { user } = request;
		if (isOrganizationAuthContext(user)) {
			await this.eventEmitter.emitAsync(
				LocationEvents.SANCTIONED_REGION_REFUSED,
				new SanctionedRegionRefusedEvent(
					user.organizationId,
					user.userId,
					place.country,
					place.subdivision
				)
			);
		}
		throw new ForbiddenException(
			apiError(LocationErrorCode.SANCTIONED_REGION, SANCTIONED_REGION_MESSAGE)
		);
	}
}
