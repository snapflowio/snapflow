/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const PROBE_ATTEMPTS = 3;
const PROBE_RETRY_DELAY_MILLISECONDS = 10_000;
const PROBE_TIMEOUT_MILLISECONDS = 20_000;
const USER_AGENT = 'snapflow-uptime';
const MINUTE_PRECISION_TIMESTAMP_LENGTH = 16;
const MILLISECONDS_PER_MINUTE = 60_000;
const STATE_WRITE_ATTEMPTS = 3;
const STATE_WRITE_RETRY_DELAY_MILLISECONDS = 1_000;

export default {
	async scheduled(controller, env, context) {
		context.waitUntil(probeAll(env, new Date(controller.scheduledTime)));
	},
};

async function probeAll(env, scheduledAt) {
	const outcomes = await Promise.allSettled(
		env.TARGETS.map((target) => probeAndAlert(env, target, scheduledAt))
	);
	const failures = outcomes.filter((outcome) => outcome.status === 'rejected');
	if (failures.length > 0) {
		throw new AggregateError(
			failures.map((failure) => failure.reason),
			`Uptime alerting failed for ${failures.length} of ${env.TARGETS.length} targets`
		);
	}
}

async function probeAndAlert(env, target, scheduledAt) {
	const result = await probe(target);
	console.log(
		JSON.stringify({ target: target.name, url: target.url, ...result })
	);
	const downSince = await env.OUTAGES.get(target.name);
	if (result.up) {
		if (downSince === null) return;
		const recoveredAt = new Date();
		const minutes = Math.round(
			(recoveredAt.getTime() - new Date(downSince).getTime()) /
				MILLISECONDS_PER_MINUTE
		);
		await alert(
			env,
			`Recovered: Snapflow ${target.name} is back up`,
			`${target.url} answered ${result.status} at ${formatTime(recoveredAt)} after about ${minutes} minutes down (since ${formatTime(new Date(downSince))}).`
		);
		await writeState(() => env.OUTAGES.delete(target.name));
		return;
	}
	if (downSince !== null) return;
	await alert(
		env,
		`Down: Snapflow ${target.name} is unreachable`,
		`${target.url} failed ${PROBE_ATTEMPTS} checks in a row at ${formatTime(scheduledAt)}: ${result.error ?? `it answered ${result.status}`}. You will get one more email when it recovers.`
	);
	await writeState(() =>
		env.OUTAGES.put(target.name, scheduledAt.toISOString())
	);
}

async function writeState(write) {
	for (let attempt = 1; ; attempt += 1) {
		try {
			return await write();
		} catch (error) {
			if (attempt >= STATE_WRITE_ATTEMPTS) throw error;
			await delay(STATE_WRITE_RETRY_DELAY_MILLISECONDS);
		}
	}
}

async function alert(env, subject, text) {
	const recipients = JSON.parse(env.ALERT_RECIPIENTS);
	const outcomes = await Promise.allSettled(
		recipients.map((to) =>
			env.ALERTS.send({ from: env.ALERT_SENDER, to, subject, text })
		)
	);
	const delivered = outcomes.filter(
		(outcome) => outcome.status === 'fulfilled'
	);
	const failed = outcomes.filter((outcome) => outcome.status === 'rejected');
	console.log(
		JSON.stringify({
			alerted: subject,
			messageIds: delivered.map((outcome) => outcome.value.messageId),
			failed: failed.map((outcome) => String(outcome.reason)),
		})
	);
	if (delivered.length === 0) {
		throw new AggregateError(
			failed.map((outcome) => outcome.reason),
			`No alert recipient accepted "${subject}"`
		);
	}
}

async function probe(target) {
	let last = { up: false, status: null, error: 'not probed' };
	for (let attempt = 1; attempt <= PROBE_ATTEMPTS; attempt += 1) {
		const startedAt = Date.now();
		try {
			const response = await fetch(target.url, {
				redirect: 'manual',
				signal: AbortSignal.timeout(PROBE_TIMEOUT_MILLISECONDS),
				headers: { 'user-agent': USER_AGENT },
			});
			await response.body?.cancel();
			last = {
				up: target.accept.includes(response.status),
				status: response.status,
				error: null,
				attempt,
				milliseconds: Date.now() - startedAt,
			};
		} catch (error) {
			last = {
				up: false,
				status: null,
				error: error instanceof Error ? error.message : String(error),
				attempt,
				milliseconds: Date.now() - startedAt,
			};
		}
		if (last.up) return last;
		if (attempt < PROBE_ATTEMPTS) await delay(PROBE_RETRY_DELAY_MILLISECONDS);
	}
	return last;
}

function delay(milliseconds) {
	return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function formatTime(date) {
	return `${date.toISOString().slice(0, MINUTE_PRECISION_TIMESTAMP_LENGTH).replace('T', ' ')} UTC`;
}
