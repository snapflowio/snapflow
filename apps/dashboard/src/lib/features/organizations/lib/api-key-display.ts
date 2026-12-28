/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import type { ApiKeyListItem } from '#lib/api/organizations/api-keys.ts';
import type { BadgeVariant } from '#lib/components/ui/badge.svelte';
import { pluralize } from '#lib/utils/text.ts';

export const API_KEY_EXPIRING_SOON_DAYS = 14;

const MASK = '••••';
const PROJECT_NAME_SEPARATOR = ', ';

export type ApiKeyStatus = 'active' | 'expiring' | 'expired' | 'disabled';

interface ApiKeyStatusDisplay {
	label: string;
	badge: BadgeVariant;
}

export const API_KEY_STATUS_DISPLAY: Record<ApiKeyStatus, ApiKeyStatusDisplay> =
	{
		active: { label: 'Active', badge: 'success' },
		expiring: { label: 'Expires soon', badge: 'warning' },
		expired: { label: 'Expired', badge: 'neutral' },
		disabled: { label: 'Disabled', badge: 'neutral' },
	};

export function apiKeyStatus(
	apiKey: ApiKeyListItem,
	now = Date.now()
): ApiKeyStatus {
	if (apiKey.expiresAt) {
		const remaining = new Date(apiKey.expiresAt).getTime() - now;
		if (remaining <= 0) return 'expired';
		if (!apiKey.enabled) return 'disabled';
		return remaining < API_KEY_EXPIRING_SOON_DAYS * MILLISECONDS_PER_DAY
			? 'expiring'
			: 'active';
	}
	return apiKey.enabled ? 'active' : 'disabled';
}

export function apiKeyInactive(status: ApiKeyStatus): boolean {
	return status === 'expired' || status === 'disabled';
}

export function apiKeyPrefix(apiKey: ApiKeyListItem): string {
	return `${apiKey.start ?? ''}${MASK}`;
}

export function apiKeyProjectLimit(
	projectIds: readonly string[],
	names: ReadonlyMap<string, string>
): string {
	if (projectIds.length === 0) return 'No project left';
	const known = projectIds.flatMap((id) => names.get(id) ?? []);
	return known.length === projectIds.length
		? `Only ${known.join(PROJECT_NAME_SEPARATOR)}`
		: `Only ${pluralize(projectIds.length, 'project')}`;
}
