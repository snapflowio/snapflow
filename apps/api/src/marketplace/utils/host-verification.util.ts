/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { addDays } from '../../common/utils/time.util';
import {
	HOST_VERIFICATION_VALIDITY_DAYS,
	HostProfileErrorCode,
} from '../constants/host-profile.constants';
import type { HostProfile } from '../entities/host-profile.entity';
import { HostVerificationStatus } from '../enums/host-verification-status.enum';

type VerificationState = Pick<
	HostProfile,
	'verificationStatus' | 'verificationExpiresAt'
>;

interface VerificationRequestBlocker {
	code: (typeof HostProfileErrorCode)[keyof typeof HostProfileErrorCode];
	message: string;
}

export function isVerificationCurrent(
	profile: VerificationState,
	now: Date
): boolean {
	return (
		profile.verificationStatus === HostVerificationStatus.VERIFIED &&
		profile.verificationExpiresAt !== null &&
		profile.verificationExpiresAt > now
	);
}

export function verificationRequestBlocker(
	profile: VerificationState,
	now: Date
): VerificationRequestBlocker | null {
	if (profile.verificationStatus === HostVerificationStatus.PENDING) {
		return {
			code: HostProfileErrorCode.VERIFICATION_ALREADY_REQUESTED,
			message:
				'Verification is already requested. Staff will contact the organization owners by email.',
		};
	}
	if (isVerificationCurrent(profile, now)) {
		return {
			code: HostProfileErrorCode.VERIFICATION_ALREADY_GRANTED,
			message:
				'The host is already verified. Request a new check after the verification expires.',
		};
	}
	return null;
}

export function verificationExpiry(verifiedAt: Date): Date {
	return addDays(verifiedAt, HOST_VERIFICATION_VALIDITY_DAYS);
}
