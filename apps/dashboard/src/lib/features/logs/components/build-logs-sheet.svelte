<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { LogLines } from '@snapflow/api-client';
import type { CreateQueryResult } from '@tanstack/svelte-query';
import {
	type ModalOptions,
	ModalSize,
} from '#lib/components/ui/modal/modal-entry.svelte.ts';

export const BUILD_LOGS_SHEET: ModalOptions = { size: ModalSize.WideSheet };

interface BuildLogsSheetProps {
	title: string;
	filename: string;
	query: CreateQueryResult<LogLines, unknown>;
	building: () => boolean;
}
</script>

<script lang="ts">
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import BuildLogViewer from './build-log-viewer.svelte';

let { title, filename, query, building }: BuildLogsSheetProps = $props();
</script>

<ModalHeader>{title}</ModalHeader>
<ModalBody class="overflow-hidden">
	<BuildLogViewer
		{query}
		building={building()}
		{filename}
		class="min-h-0 flex-1"
	/>
</ModalBody>
