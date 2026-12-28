<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	MAXIMUM_EGRESS_BANDWIDTH_BPS,
	MINIMUM_EGRESS_BANDWIDTH_BPS,
} from '@snapflow/schemas/workload/constants/network.constants';
import type { SandboxCreation } from '#lib/features/sandboxes/state/sandbox-creation.svelte.ts';
import { formatCount } from '#lib/utils/format.ts';

const EGRESS_BANDWIDTH_HINT = `Between ${formatCount(MINIMUM_EGRESS_BANDWIDTH_BPS)} and ${formatCount(MAXIMUM_EGRESS_BANDWIDTH_BPS)}. Empty uses the organization default.`;
</script>

<script lang="ts">
let { creation }: { creation: SandboxCreation } = $props();

const form = $derived(creation.form);
</script>

<form.AppField name="networkBlockAll">
	{#snippet children(field)}
		<field.SwitchField
			label="Block outbound internet"
			description="Prevents all outbound connections."
		/>
	{/snippet}
</form.AppField>
<form.AppField name="networkAllowList">
	{#snippet children(field)}
		<field.TextField
			label="CIDR allow list (optional)"
			placeholder="8.8.8.0/24, 1.1.1.1/32"
			hint="Comma-separated public IPv4 networks."
		/>
	{/snippet}
</form.AppField>
<form.AppField name="domainAllowList">
	{#snippet children(field)}
		<field.TextField
			label="Domain allow list (optional)"
			placeholder="registry.npmjs.org, github.com"
			hint="Comma-separated exact domain names."
		/>
	{/snippet}
</form.AppField>
<form.AppField name="egressBandwidthBps">
	{#snippet children(field)}
		<field.TextField
			label="Egress bandwidth (bits per second)"
			inputmode="numeric"
			hint={EGRESS_BANDWIDTH_HINT}
		/>
	{/snippet}
</form.AppField>
