<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import NameCell from '#lib/components/resource/table/name-cell.svelte';
import Badge from '#lib/components/ui/badge.svelte';

interface MemberRowProps {
	name: string;
	email: string;
	self?: boolean;
}

let { name, email, self = false }: MemberRowProps = $props();
</script>

{#snippet youBadge()}
	<Badge size="sm">You</Badge>
{/snippet}

<NameCell
	{name}
	avatar
	secondary={email === name ? null : email}
	badge={self ? youBadge : undefined}
/>
