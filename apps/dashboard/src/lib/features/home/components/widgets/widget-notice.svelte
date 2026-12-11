<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
interface WidgetNoticeProps {
	title: string;
	description?: string;
}

let { title, description }: WidgetNoticeProps = $props();
</script>

<div role="status" class="flex flex-1 flex-col justify-end gap-1 pb-4 text-sm">
	<p class="text-pretty text-(--text-primary)">{title}</p>
	{#if description}
		<p class="text-pretty text-(--text-muted)">{description}</p>
	{/if}
</div>
