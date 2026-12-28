/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HostProfile, UpdateHostProfile } from '@snapflow/api-client';
import { isSafeDisplayString } from '@snapflow/schemas/common/utils/safe-display-string.util';
import { HOST_PROFILE_LIMITS } from '@snapflow/schemas/marketplace/constants/host-profile.constants';

export type HostProfileValues = Record<keyof UpdateHostProfile, string>;

type HostProfileErrors = Partial<HostProfileValues>;

const UNSAFE_TEXT = 'Leave out HTML tags and links.';

function singleLine(text: string): string {
	return text.trim().replace(/\s+/g, ' ');
}

function unsafeText(text: string): string | undefined {
	return isSafeDisplayString(singleLine(text)) ? undefined : UNSAFE_TEXT;
}

export function hostProfileValues(profile: HostProfile): HostProfileValues {
	return {
		displayName: profile.displayName,
		description: profile.description ?? '',
	};
}

export function hostProfileErrors(
	values: HostProfileValues
): HostProfileErrors {
	const {
		DISPLAY_NAME_MIN_LENGTH,
		DISPLAY_NAME_MAX_LENGTH,
		DESCRIPTION_MAX_LENGTH,
	} = HOST_PROFILE_LIMITS;
	const nameLength = values.displayName.trim().length;
	return {
		displayName:
			nameLength < DISPLAY_NAME_MIN_LENGTH ||
			nameLength > DISPLAY_NAME_MAX_LENGTH
				? `Use ${DISPLAY_NAME_MIN_LENGTH} to ${DISPLAY_NAME_MAX_LENGTH} characters.`
				: unsafeText(values.displayName),
		description:
			values.description.trim().length > DESCRIPTION_MAX_LENGTH
				? `Use at most ${DESCRIPTION_MAX_LENGTH} characters.`
				: unsafeText(values.description),
	};
}

export function toUpdateHostProfile(
	values: HostProfileValues
): UpdateHostProfile {
	const description = singleLine(values.description);
	return {
		displayName: singleLine(values.displayName),
		description: description === '' ? null : description,
	};
}
