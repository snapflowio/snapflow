<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Snippet } from 'svelte';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import PatchFileHeader from './patch-file-header.svelte';

interface PatchFileMessageProps {
	path: string;
	message: string;
	canMark?: boolean;
	action?: Snippet;
}

let { path, message, canMark, action }: PatchFileMessageProps = $props();
</script>

<PatchFileHeader {path} {canMark} />
<FeedbackState class="flex-1" {message} {action} />
