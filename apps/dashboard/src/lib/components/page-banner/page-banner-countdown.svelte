<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	MILLISECONDS_PER_SECOND,
	MINUTES_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';

const TICK_MS = MILLISECONDS_PER_SECOND;
const PAD_LENGTH = 2;
const PAD_CHARACTER = '0';

function pad(value: number): string {
	return String(value).padStart(PAD_LENGTH, PAD_CHARACTER);
}

function formatRemaining(milliseconds: number): string {
	const totalSeconds = Math.max(
		0,
		Math.floor(milliseconds / MILLISECONDS_PER_SECOND)
	);
	const seconds = totalSeconds % SECONDS_PER_MINUTE;
	const totalMinutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
	const minutes = totalMinutes % MINUTES_PER_HOUR;
	const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
	return hours > 0
		? `${hours}:${pad(minutes)}:${pad(seconds)}`
		: `${minutes}:${pad(seconds)}`;
}
</script>

<script lang="ts">
import { Clock } from '#lib/utils/clock.svelte.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import type { PageBannerCountdown } from './page-banner-state.svelte.ts';

let { countdown }: { countdown: PageBannerCountdown } = $props();

const clock = new Clock(TICK_MS);
</script>

<span aria-hidden="true" class="font-mono text-xs tabular-nums">
	{formatRemaining(countdown.endsAt - clock.now)}
	{countdown.suffix}
</span>
<span class="sr-only">Ends {formatDateTime(new Date(countdown.endsAt))}</span>
