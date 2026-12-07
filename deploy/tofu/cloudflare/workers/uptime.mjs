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
const GITHUB_API = 'https://api.github.com';
const GITHUB_API_VERSION = '2022-11-28';
const USER_AGENT = 'snapflow-uptime';
const UPTIME_LABEL = 'uptime';
const UPTIME_LABEL_COLOR = 'B60205';
const LABEL_EXISTS_STATUS = 422;
const MINUTE_PRECISION_TIMESTAMP_LENGTH = 16;

export default {
	async scheduled(controller, env, context) {
		context.waitUntil(probeAll(env, new Date(controller.scheduledTime)));
	},
};

async function probeAll(env, scheduledAt) {
	const github = githubClient(env);
	const outcomes = await Promise.allSettled(
		env.TARGETS.map((target) => probeAndReport(github, target, scheduledAt))
	);
	const failures = outcomes.filter((outcome) => outcome.status === 'rejected');
	if (failures.length > 0) {
		throw new AggregateError(
			failures.map((failure) => failure.reason),
			`Uptime reporting failed for ${failures.length} of ${env.TARGETS.length} targets`
		);
	}
}

async function probeAndReport(github, target, scheduledAt) {
	const result = await probe(target);
	console.log(
		JSON.stringify({ target: target.name, url: target.url, ...result })
	);
	const label = `${UPTIME_LABEL}:${target.name}`;
	const openIssue = await github.openIssue(label);
	if (result.up) {
		if (openIssue) {
			await github.close(
				openIssue,
				`${target.url} answered ${result.status} at ${formatTime(new Date())}; closing.`
			);
		}
		return;
	}
	if (openIssue) return;
	await github.ensureLabel(
		UPTIME_LABEL,
		'Outages seen by the external uptime probe'
	);
	await github.ensureLabel(
		label,
		`Outages of ${target.name} seen by the external uptime probe`
	);
	await github.open({
		title: `Snapflow ${target.name} is down`,
		labels: [UPTIME_LABEL, label],
		body: `${target.url} failed the external uptime probe at ${formatTime(scheduledAt)}: ${result.error ?? `it answered ${result.status}`}. This issue closes itself when the probe passes again.`,
	});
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
			const up = target.accept.includes(response.status);
			last = {
				up,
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

function githubClient(env) {
	const repository = env.GITHUB_REPOSITORY;
	const request = async (method, path, body) => {
		return fetch(`${GITHUB_API}${path}`, {
			method,
			headers: {
				accept: 'application/vnd.github+json',
				authorization: `Bearer ${env.GITHUB_TOKEN}`,
				'user-agent': USER_AGENT,
				'x-github-api-version': GITHUB_API_VERSION,
				...(body ? { 'content-type': 'application/json' } : {}),
			},
			body: body ? JSON.stringify(body) : undefined,
		});
	};
	const json = async (method, path, body) => {
		const response = await request(method, path, body);
		if (!response.ok) {
			throw new Error(
				`GitHub ${method} ${path} answered ${response.status}: ${await response.text()}`
			);
		}
		return response.json();
	};
	return {
		async openIssue(label) {
			const issues = await json(
				'GET',
				`/repos/${repository}/issues?state=open&per_page=1&labels=${encodeURIComponent(label)}`
			);
			return issues[0]?.number ?? null;
		},
		async ensureLabel(name, description) {
			const response = await request('POST', `/repos/${repository}/labels`, {
				name,
				description,
				color: UPTIME_LABEL_COLOR,
			});
			if (response.ok || response.status === LABEL_EXISTS_STATUS) {
				await response.body?.cancel();
				return;
			}
			throw new Error(
				`GitHub could not create label ${name}: ${response.status} ${await response.text()}`
			);
		},
		async open(issue) {
			const created = await json('POST', `/repos/${repository}/issues`, {
				...issue,
				...(env.ISSUE_ASSIGNEE ? { assignees: [env.ISSUE_ASSIGNEE] } : {}),
			});
			console.log(
				JSON.stringify({ opened: created.number, title: issue.title })
			);
		},
		async close(number, comment) {
			await json('POST', `/repos/${repository}/issues/${number}/comments`, {
				body: comment,
			});
			await json('PATCH', `/repos/${repository}/issues/${number}`, {
				state: 'closed',
				state_reason: 'completed',
			});
			console.log(JSON.stringify({ closed: number }));
		},
	};
}

function delay(milliseconds) {
	return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function formatTime(date) {
	return `${date.toISOString().slice(0, MINUTE_PRECISION_TIMESTAMP_LENGTH).replace('T', ' ')} UTC`;
}
