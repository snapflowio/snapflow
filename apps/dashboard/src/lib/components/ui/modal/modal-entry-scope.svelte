<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { setContext, untrack } from 'svelte';
import { type ModalEntry, setModalEntry } from './modal-entry.svelte.ts';

interface ModalEntryScopeProps {
	entry: ModalEntry;
}

let { entry }: ModalEntryScopeProps = $props();

const scoped = untrack(() => entry);
for (const [key, value] of scoped.contexts) setContext(key, value);
setModalEntry(scoped);
const Flow = scoped.component;
</script>

<Flow {...scoped.props} />
