<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const IDENTITY_COLUMNS = 3;
</script>

<script lang="ts">
import type { Service } from '@snapflow/api-client';
import CopyIdChip from '#lib/components/page/copy-id-chip.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup from '#lib/components/stat/stat-group.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import { APP_NAME_INFO } from '#lib/features/services/lib/service-details.ts';

let { service }: { service: Service } = $props();
</script>

<StatGroup variant="plain" columns={IDENTITY_COLUMNS} label="Service identity">
	<Stat size="sm" label="App name" info={APP_NAME_INFO}>
		<CopyIdChip value={service.appName} label="Copy app name" class="-ml-3" />
	</Stat>
	<Stat size="sm" label="Service ID">
		<CopyIdChip
			value={service.id}
			label="Copy service ID"
			class="-ml-3 max-w-full"
		/>
	</Stat>
	<Stat size="sm" label="Created">
		<Timestamp value={service.createdAt} />
	</Stat>
</StatGroup>
