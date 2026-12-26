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
import type { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';

interface SandboxPageFrameProps {
	page: SandboxPage;
	actions?: Snippet;
	children: Snippet;
}
</script>

<script lang="ts">
import ResourcePageFrame from '#lib/components/resource/resource-page-frame.svelte';
import { SANDBOX_PAGE_META } from '#lib/features/sandboxes/lib/sandbox-navigation.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';

let { page, actions, children }: SandboxPageFrameProps = $props();

const detail = getSandboxDetail();
const meta = $derived(SANDBOX_PAGE_META[page]);
</script>

<ResourcePageFrame
	label={meta.label}
	description={meta.description}
	name={detail.sandbox.name}
	{actions}
	{children}
/>
