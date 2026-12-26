<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ConfirmOptions } from '#lib/components/ui/modal/confirm.ts';

const UNSAVED_CHANGES: ConfirmOptions = {
	title: 'Unsaved changes',
	text: 'You have unsaved changes. Are you sure you want to discard them?',
	confirmLabel: 'Discard changes',
	cancelLabel: 'Keep editing',
};
</script>

<script lang="ts">
import type { Snippet } from 'svelte';
import { confirm } from '#lib/components/ui/modal/confirm.ts';
import { beforeNavigate, goto } from '$app/navigation';
import { setUnsavedChanges, UnsavedChanges } from './unsaved-changes.svelte.ts';

let { children }: { children: Snippet } = $props();

const changes = setUnsavedChanges(new UnsavedChanges());

let bypass = false;

beforeNavigate((navigation) => {
	if (bypass || !changes.dirty) return;
	if (navigation.type === 'leave') {
		navigation.cancel();
		return;
	}
	if (!navigation.to) return;
	navigation.cancel();
	void confirmLeave(navigation.to.url);
});

async function confirmLeave(target: URL): Promise<void> {
	if (!(await confirm(UNSAVED_CHANGES))) return;
	changes.discard();
	bypass = true;
	try {
		await goto(target);
	} finally {
		bypass = false;
	}
}
</script>

{@render children()}
