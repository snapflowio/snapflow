<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { PageBack } from '#lib/components/page/page-layout.ts';

interface ResourcePageFrameProps {
	label: string;
	description: string;
	name: string;
	back?: PageBack;
	actions?: Snippet;
	children: Snippet;
}
</script>

<script lang="ts">
import { useResourceWorkspacePage } from './resource-workspace-page.svelte.ts';

let {
	label,
	description,
	name,
	back,
	actions,
	children,
}: ResourcePageFrameProps = $props();

useResourceWorkspacePage(() => ({ label, description, back, actions }));
</script>

<svelte:head>
	<title>{label} · {name} · Snapflow</title>
</svelte:head>

{@render children()}
