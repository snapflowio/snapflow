<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import PageColumn from '#lib/components/page/page-column.svelte';
import {
	CREATE_COMMANDS,
	CreateCommandId,
	createCommandHref,
} from '#lib/features/dashboard/lib/create-commands.ts';
import { getAttention } from '#lib/features/home/state/attention.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import AppWindowTerminal from '~icons/keyline-icons/app-window-terminal-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';
import HomeOverview from './home-overview.svelte';
import NeedsAttentionList from './needs-attention-list.svelte';
import SetupChecklist from './setup-checklist.svelte';

const attention = getAttention();
const permission = getOrganizationPermission();
const newSandbox = CREATE_COMMANDS[CreateCommandId.Sandbox];
const newProject = CREATE_COMMANDS[CreateCommandId.Project];
const actions: readonly HeaderAction[] = $derived([
	{
		id: newSandbox.id,
		label: newSandbox.label,
		icon: AppWindowTerminal,
		mobileIconOnly: true,
		href: createCommandHref(newSandbox),
		visible: permission.can(newSandbox.permission),
	},
	{
		id: newProject.id,
		kind: 'primary',
		label: newProject.label,
		icon: Plus,
		href: createCommandHref(newProject),
		visible: permission.can(newProject.permission),
	},
]);
</script>

<PageColumn
	title="Home"
	description="What needs your attention and how everything is running."
	{actions}
>
	<SetupChecklist steps={attention.setupSteps} />
	<NeedsAttentionList items={attention.items} />
	<HomeOverview />
</PageColumn>
