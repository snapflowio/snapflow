<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { ServicePatchType } from '@snapflow/api-client';
import Badge from '#lib/components/ui/badge.svelte';
import {
	PATCH_TYPE_BADGE,
	PATCH_TYPE_LABEL,
} from '#lib/features/patches/lib/patch.ts';

let { type }: { type: ServicePatchType } = $props();
</script>

<Badge size="sm" variant={PATCH_TYPE_BADGE[type]}>
	{PATCH_TYPE_LABEL[type]}
</Badge>
