<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { EMPTY_CELL_PLACEHOLDER } from './resource-table.ts';

let { label = EMPTY_CELL_PLACEHOLDER }: { label?: string } = $props();
</script>

<span class="truncate text-(--text-muted)">{label}</span>
