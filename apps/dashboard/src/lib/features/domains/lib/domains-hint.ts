/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Domain, DomainVerificationState } from '@snapflow/api-client';
import {
	type SidebarHint,
	SidebarHintTone,
} from '#lib/components/page/sidebar-pane.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';

export function domainsHint(
	domains: readonly Domain[]
): SidebarHint | undefined {
	const count = domains.length;
	if (count === 0) return undefined;
	const failed = domains.some(
		({ verificationState }) =>
			verificationState === DomainVerificationState.Failed
	);
	return {
		tone: failed ? SidebarHintTone.Error : SidebarHintTone.Count,
		value: count,
		label: failed
			? `${pluralize(count, 'domain')}, verification failed`
			: pluralize(count, 'domain'),
	};
}
