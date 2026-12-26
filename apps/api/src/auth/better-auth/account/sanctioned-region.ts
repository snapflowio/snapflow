/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EventEmitter2 } from '@nestjs/event-emitter';
import { APIError } from 'better-auth/api';
import { CLIENT_IP_HEADER } from '../../../common/constants/client-ip.constants';
import { LocationEvents } from '../../../location/constants/location-events.constants';
import { SanctionedRegionRefusedEvent } from '../../../location/events/sanctioned-region-refused.event';
import { UserSignInLocatedEvent } from '../../../location/events/user-sign-in-located.event';
import type { GeoIpService } from '../../../location/services/geo-ip.service';
import { AUTH_ERROR } from '../../constants/auth-errors.constants';

export interface SanctionedRegionDependencies {
	eventEmitter: EventEmitter2;
	geoIp: Pick<GeoIpService, 'place' | 'sanctionedPlace'>;
}

function clientIp(headers: Headers | undefined): string | undefined {
	return headers?.get(CLIENT_IP_HEADER) ?? undefined;
}

function sanctionedRegionError(): APIError {
	return APIError.from('FORBIDDEN', AUTH_ERROR.SANCTIONED_REGION);
}

export function assertSignUpRegionAllowed(
	{ geoIp }: Pick<SanctionedRegionDependencies, 'geoIp'>,
	headers: Headers | undefined
): void {
	if (geoIp.sanctionedPlace(clientIp(headers))) {
		throw sanctionedRegionError();
	}
}

export async function assertSignInRegionAllowed(
	{ eventEmitter, geoIp }: SanctionedRegionDependencies,
	userId: string,
	headers: Headers | undefined
): Promise<void> {
	const place = geoIp.sanctionedPlace(clientIp(headers));
	if (!place) return;
	await eventEmitter.emitAsync(
		LocationEvents.SANCTIONED_REGION_REFUSED,
		new SanctionedRegionRefusedEvent(
			null,
			userId,
			place.country,
			place.subdivision
		)
	);
	throw sanctionedRegionError();
}

export async function recordSignInCountry(
	{ eventEmitter, geoIp }: SanctionedRegionDependencies,
	userId: string,
	headers: Headers | undefined
): Promise<void> {
	const place = geoIp.place(clientIp(headers));
	if (!place) return;
	await eventEmitter.emitAsync(
		LocationEvents.USER_SIGN_IN_LOCATED,
		new UserSignInLocatedEvent(userId, place.country)
	);
}
