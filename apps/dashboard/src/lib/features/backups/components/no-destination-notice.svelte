<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { Path } from '#lib/routing/paths.ts';
import { resolve } from '$app/paths';

let { canWrite }: { canWrite: boolean } = $props();
</script>

{#snippet action()}
	<Chip
		variant="secondary"
		size="compact"
		href={resolve(Path.SETTINGS_DESTINATIONS)}
	>
		Add destination
	</Chip>
{/snippet}

<Notice
	tone="info"
	title="No destination yet"
	description="Backups are uploaded to an S3 bucket you own. Add one in the settings first."
	action={canWrite ? action : undefined}
/>
