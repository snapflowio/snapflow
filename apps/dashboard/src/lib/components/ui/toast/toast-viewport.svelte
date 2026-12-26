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
		'pointer-events-auto w-(--width) overflow-hidden font-sans rounded-xl border border-border bg-surface-3 text-(--text-body) shadow-(--shadow-raised)',
};
</script>

<script lang="ts">
import { Toaster } from 'svelte-sonner';
import { onNavigate } from '$app/navigation';
import { modals } from '../modal/modal-stack.svelte.ts';
import {
	DRAWER_FOOTER_CLEARANCE_PX,
	MOBILE_VIEWPORT_INSET_PX,
	SHEET_FOOTER_CLEARANCE_PX,
	STACK_LIMIT,
	TOAST_GAP_PX,
	VIEWPORT_INSET_PX,
} from './toast-model.ts';
import { toasts } from './toasts.svelte.ts';

onNavigate(({ from, to }) => {
	if (from?.url.pathname !== to?.url.pathname) toasts.leaveRoute();
});
</script>

<Toaster
	position="bottom-right"
	visibleToasts={STACK_LIMIT}
	gap={TOAST_GAP_PX}
	offset={{
		right: VIEWPORT_INSET_PX,
		bottom: modals.sheet ? SHEET_FOOTER_CLEARANCE_PX : VIEWPORT_INSET_PX,
	}}
	mobileOffset={{
		left: MOBILE_VIEWPORT_INSET_PX,
		right: MOBILE_VIEWPORT_INSET_PX,
		bottom: modals.shown
			? DRAWER_FOOTER_CLEARANCE_PX
			: MOBILE_VIEWPORT_INSET_PX,
	}}
	pauseWhenPageIsHidden
	containerAriaLabel="Notifications"
	style="z-index: var(--z-toast)"
	toastOptions={{ unstyled: true, classes: TOAST_CLASSES }}
/>
