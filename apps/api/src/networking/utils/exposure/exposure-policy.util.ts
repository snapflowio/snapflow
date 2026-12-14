/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Exposure } from '../../entities/exposure.entity';
import { NETWORK_PROTOCOL } from '../../enums/network-protocol.enum';
import { PublicIngressDisabledException } from '../../exceptions/public-ingress-disabled.exception';
import type {
	ExposurePolicy,
	TcpOrUdpExposurePolicy,
} from '../../types/networking.types';
import { isPublicExposurePolicy } from './public-ingress-policy.util';

export function normalizeExposurePolicy(
	policy: ExposurePolicy
): ExposurePolicy {
	if (policy.protocol !== NETWORK_PROTOCOL.HTTP) return { ...policy };
	return {
		...policy,
		allowedOrigins: [
			...new Set(policy.allowedOrigins.map((origin) => new URL(origin).origin)),
		].sort(),
	};
}

export function assertPublicIngressAllowed(
	policy: ExposurePolicy,
	publicIngressEnabled: boolean
): void {
	if (isPublicExposurePolicy(policy) && !publicIngressEnabled) {
		throw new PublicIngressDisabledException();
	}
}

export function policyReservesPublicPort(
	policy: ExposurePolicy
): policy is TcpOrUdpExposurePolicy {
	return (
		policy.protocol !== NETWORK_PROTOCOL.HTTP &&
		policy.reservePublicPort === true
	);
}

export function reservesPublicPort(
	exposure: Exposure
): exposure is Exposure & { policy: TcpOrUdpExposurePolicy } {
	return policyReservesPublicPort(exposure.policy);
}
