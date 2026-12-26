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
import SectionCard from '#lib/components/detail/section-card.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';

interface AdminDetailCardProps {
	title: string;
	info?: string;
	children: Snippet;
}

let { title, info, children }: AdminDetailCardProps = $props();
</script>

<SectionCard {title} {info} body="flush">
	<SettingsRows> {@render children()} </SettingsRows>
</SectionCard>
