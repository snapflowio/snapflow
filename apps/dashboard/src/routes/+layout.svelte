<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import '#lib/styles/global.css';
import { setLucideProps } from '@lucide/svelte/context';
import { QueryClientProvider } from '@tanstack/svelte-query';
import RequestProgressBar from '#lib/components/app/request-progress-bar.svelte';
import SnapflowStaticOverlay from '#lib/components/brand/snapflow-static-overlay.svelte';
import { ICON_STROKE_WIDTH } from '#lib/components/icons/icon-component.ts';
import LiveAnnouncer from '#lib/components/ui/announcer/live-announcer.svelte';
import ToastViewport from '#lib/components/ui/toast/toast-viewport.svelte';
import TooltipProvider from '#lib/components/ui/tooltip/tooltip-provider.svelte';
import type { LayoutProps } from './$types';

let { data, children }: LayoutProps = $props();

setLucideProps({ strokeWidth: ICON_STROKE_WIDTH, nonScalingStroke: true });
</script>

<QueryClientProvider client={data.queryClient}>
	<RequestProgressBar />
	<TooltipProvider>
		{@render children()}
		<ToastViewport />
	</TooltipProvider>
	<LiveAnnouncer />
	<SnapflowStaticOverlay />
</QueryClientProvider>
