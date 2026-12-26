<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { AuthOrganization } from '#lib/api/auth/organization.ts';
import { formatDate } from '#lib/utils/format.ts';

const ACTION_LABEL = 'Contact support';

function suspensionMessage({ name, suspendedUntil }: AuthOrganization): string {
	return suspendedUntil
		? `${name} is suspended until ${formatDate(suspendedUntil)}`
		: `${name} is suspended`;
}

function isSuspended({ suspended, suspendedUntil }: AuthOrganization): boolean {
	return (
		suspended === true &&
		(!suspendedUntil || new Date(suspendedUntil).getTime() > Date.now())
	);
}
</script>

<script lang="ts">
import {
	PageBannerKind,
	usePageBanner,
} from '#lib/components/page-banner/page-banner-state.svelte.ts';
import { SUPPORT_HREF } from '#lib/config/support.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';

const auth = getAuth();

usePageBanner(() => {
	const organization = auth.activeOrganization;
	if (!organization || !isSuspended(organization)) return null;
	return {
		kind: PageBannerKind.Suspension,
		tone: 'error',
		message: suspensionMessage(organization),
		description: organization.suspensionReason
			? `Reason: ${organization.suspensionReason}`
			: undefined,
		action: { label: ACTION_LABEL, href: SUPPORT_HREF },
	};
});
</script>
