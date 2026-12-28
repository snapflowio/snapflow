<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Notice from '#lib/components/ui/notice.svelte';
</script>

<Notice
	announce={false}
	title="Credentials are hidden"
	description="Your role can't read variables. Ask an owner or admin of your team for access."
/>
