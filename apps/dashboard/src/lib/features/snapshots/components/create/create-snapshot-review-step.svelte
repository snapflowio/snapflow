<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { gpuCardName } from '@snapflow/schemas/gpu/utils/gpu-catalog.util';
import {
	DEFAULT_WORKLOAD_CPU,
	DEFAULT_WORKLOAD_DISK_GIB,
	DEFAULT_WORKLOAD_MEMORY_GIB,
} from '@snapflow/schemas/workload/constants/workload.constants';
import type { CreateSnapshotValues } from '#lib/features/snapshots/lib/create-snapshot-form.ts';
import { ANY_GPU_MODEL_LABEL } from '#lib/features/workloads/lib/gpu.ts';

function gpuReviewLabel(values: CreateSnapshotValues): string {
	if (!values.gpu) return 'None';
	return values.gpuType ? gpuCardName(values.gpuType) : ANY_GPU_MODEL_LABEL;
}

function gibibytesReviewLabel(value: string, defaultGibibytes: number): string {
	const trimmed = value.trim();
	return `${trimmed || defaultGibibytes} GiB`;
}
</script>

<script lang="ts">
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ModalReviewSection from '#lib/components/ui/modal/modal-review-section.svelte';

interface CreateSnapshotReviewStepProps {
	values: CreateSnapshotValues;
}

let { values }: CreateSnapshotReviewStepProps = $props();
</script>

<div class="flex flex-col gap-y-8">
	<ModalReviewSection title="Source">
		<KeyValueRow label="Name" value={values.name.trim()} />
		<KeyValueRow label="Container image" value={values.imageName.trim()} />
	</ModalReviewSection>
	<ModalReviewSection title="Runtime">
		<KeyValueRow
			label="Startup command"
			value={values.entrypoint.trim() || 'Image default'}
		/>
		<KeyValueRow
			label="vCPUs"
			value={values.cpu.trim() || DEFAULT_WORKLOAD_CPU}
		/>
		<KeyValueRow
			label="Memory"
			value={gibibytesReviewLabel(values.memory, DEFAULT_WORKLOAD_MEMORY_GIB)}
		/>
		<KeyValueRow
			label="Storage"
			value={gibibytesReviewLabel(values.disk, DEFAULT_WORKLOAD_DISK_GIB)}
		/>
		<KeyValueRow label="GPU" value={gpuReviewLabel(values)} />
	</ModalReviewSection>
</div>
