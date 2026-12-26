<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { AuthOrganization } from '#lib/api/auth/organization.ts';
import DeletionBlockers from '#lib/components/settings/deletion-blockers.svelte';
import type { DeletionCheck } from '#lib/components/settings/deletion-check.svelte.ts';
import IdentityTile from '#lib/components/ui/avatar/identity-tile.svelte';
import { formatDate } from '#lib/utils/format.ts';

interface OrganizationDeletionDetailsProps {
	organization: AuthOrganization;
	check: DeletionCheck;
}

let { organization, check }: OrganizationDeletionDetailsProps = $props();
</script>

<div
	class="flex items-center gap-3 rounded-xl border border-border bg-surface-3 px-4 py-3"
>
	<IdentityTile name={organization.name} size="md" />
	<div class="flex min-w-0 flex-col">
		<span class="truncate text-(--text-primary) text-sm">
			{organization.name}
		</span>
		<span class="truncate text-(--text-muted) text-xs">
			<span class="font-mono">{organization.slug}</span>
			· created {formatDate(organization.createdAt)}
		</span>
	</div>
</div>
<DeletionBlockers {check} />
