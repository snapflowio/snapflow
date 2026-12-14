<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const RETRY_LABEL = 'Try again';
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';

interface WidgetErrorProps {
	resource: string;
	retrying: boolean;
	onRetry: () => void;
}

let { resource, retrying, onRetry }: WidgetErrorProps = $props();
</script>

<div
	role="alert"
	class="flex flex-1 flex-col items-start justify-end gap-2 pb-4 text-sm"
>
	<p class="text-pretty text-(--text-primary)">Couldn't load {resource}</p>
	<Chip variant="secondary" size="compact" loading={retrying} onclick={onRetry}>
		{RETRY_LABEL}
	</Chip>
</div>
