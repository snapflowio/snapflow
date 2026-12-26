<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import PageColumn from '#lib/components/page/page-column.svelte';
import { getAttention } from '#lib/features/home/state/attention.svelte.ts';
import HomeOverview from './home-overview.svelte';
import NeedsAttentionList from './needs-attention-list.svelte';
import SetupChecklist from './setup-checklist.svelte';

const attention = getAttention();
</script>

<PageColumn
	title="Home"
	description="What needs your attention and how everything is running."
>
	<SetupChecklist steps={attention.setupSteps} />
	<NeedsAttentionList items={attention.items} />
	<HomeOverview />
</PageColumn>
