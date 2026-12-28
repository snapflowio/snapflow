<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { GitProviderType } from '@snapflow/api-client';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import {
	GIT_PROVIDER_ICON,
	GIT_PROVIDER_LABEL,
} from '#lib/features/git-providers/lib/git-provider-types.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';

let { type }: { type: GitProviderType } = $props();

const permission = getOrganizationPermission();
const label = $derived(GIT_PROVIDER_LABEL[type]);
const canAdd = $derived(permission.can({ git_providers: ['write'] }));
</script>

{#snippet actions()}
	<Chip
		variant="secondary"
		size="compact"
		href={resolvePath(Path.SETTINGS_GIT_PROVIDERS)}
	>
		Open git providers
	</Chip>
{/snippet}

<EmptyState
	icon={GIT_PROVIDER_ICON[type]}
	title={`No ${label} account yet`}
	description={canAdd
		? `Connect ${label} in the settings to choose a repository here.`
		: `Ask an owner or admin of the organization to connect ${label} and share it.`}
	size="sm"
	actions={canAdd ? actions : undefined}
/>
