<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TOAST_CLASSES = {
	toast:
		'pointer-events-auto overflow-hidden rounded-xl border border-border bg-surface-1 shadow-(--shadow-overlay)',
};
</script>

<script lang="ts">
import { Toaster } from 'svelte-sonner';
import { onNavigate } from '$app/navigation';
import { STACK_LIMIT, TOAST_GAP_PX, VIEWPORT_INSET_PX } from './toast-model.ts';
import { toasts } from './toasts.svelte.ts';

onNavigate(({ from, to }) => {
	if (from?.url.pathname !== to?.url.pathname) toasts.leaveRoute();
});
</script>

<Toaster
	position="bottom-right"
	visibleToasts={STACK_LIMIT}
	gap={TOAST_GAP_PX}
	offset={VIEWPORT_INSET_PX}
	pauseWhenPageIsHidden
	containerAriaLabel="Notifications"
	style="z-index: var(--z-toast)"
	toastOptions={{ unstyled: true, classes: TOAST_CLASSES }}
/>
