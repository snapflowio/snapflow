/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { once } from 'node:events';
import {
	createServer,
	type IncomingMessage,
	request as requestHttp,
	type Server,
	type ServerResponse,
} from 'node:http';
import { connect, type Socket } from 'node:net';
import { type Duplex, pipeline } from 'node:stream';
import { HttpStatus } from '@nestjs/common';
import { OUTBOUND_PROTOCOL } from '../../infra/outbound/constants/outbound.constants';
import type { OutboundPolicy } from '../../infra/outbound/types/outbound.types';
import { guardedLookup } from '../../infra/outbound/utils/outbound-lookup.util';
import {
	bareHostname,
	isRejectedLiteral,
} from '../../infra/outbound/utils/outbound-url.util';
import { GIT_TRANSPORT } from '../constants/git-fetch.constants';

interface HttpsTunnel extends AsyncDisposable {
	url: string;
}

const TUNNEL_READY = `HTTP/1.1 ${HttpStatus.OK} Connection established\r\n\r\n`;
const TUNNEL_REFUSED = `HTTP/1.1 ${HttpStatus.FORBIDDEN} Address not allowed\r\n\r\n`;
const TUNNEL_FAILED = `HTTP/1.1 ${HttpStatus.BAD_GATEWAY} Connection failed\r\n\r\n`;

export async function startHttpsTunnel(
	policy: OutboundPolicy
): Promise<HttpsTunnel> {
	const connections = new Set<Duplex>();
	const track = (connection: Duplex) => {
		connections.add(connection);
		connection.once('close', () => connections.delete(connection));
	};
	const server = createServer((request, response) =>
		forwardHttp(request, response, policy)
	);
	server.on('connect', (request, client, head) => {
		track(client);
		client.on('error', () => client.destroy());
		const target = URL.parse(`https://${request.url}`);
		if (!target || isRejectedLiteral(target.hostname, policy)) {
			client.end(TUNNEL_REFUSED);
			return;
		}
		const upstream = connect({
			host: bareHostname(target.hostname),
			port: Number(target.port) || GIT_TRANSPORT.HTTPS_PORT,
			lookup: guardedLookup(policy),
		});
		track(upstream);
		joinTunnel(client, upstream, head, policy.connectTimeoutMilliseconds);
	});
	server.listen(0, GIT_TRANSPORT.LOOPBACK);
	await once(server, 'listening');
	const address = server.address();
	if (!address || typeof address === 'string') {
		throw new TypeError('The tunnel has no network address');
	}
	return {
		url: `http://${GIT_TRANSPORT.LOOPBACK}:${address.port}`,
		[Symbol.asyncDispose]: () => closeServer(server, connections),
	};
}

function forwardHttp(
	request: IncomingMessage,
	response: ServerResponse,
	policy: OutboundPolicy
): void {
	const target = policy.allowHttp ? URL.parse(request.url ?? '') : null;
	if (
		target?.protocol !== OUTBOUND_PROTOCOL.HTTP ||
		isRejectedLiteral(target.hostname, policy)
	) {
		response.writeHead(HttpStatus.FORBIDDEN).end();
		return;
	}
	const upstream = requestHttp(
		target,
		{
			method: request.method,
			headers: request.headers,
			lookup: guardedLookup(policy),
		},
		(answer) => {
			response.writeHead(
				answer.statusCode ?? HttpStatus.BAD_GATEWAY,
				answer.headers
			);
			pipeline(answer, response, () => undefined);
		}
	);
	pipeline(request, upstream, (error) => {
		if (error) response.destroy();
	});
}

async function closeServer(
	server: Server,
	connections: Iterable<Duplex>
): Promise<void> {
	const closed = once(server, 'close');
	server.close();
	for (const connection of connections) connection.destroy();
	await closed;
}

function joinTunnel(
	client: Duplex,
	upstream: Socket,
	head: Buffer,
	connectTimeoutMilliseconds: number
): void {
	let established = false;
	upstream.setTimeout(connectTimeoutMilliseconds, () => upstream.destroy());
	upstream.once('connect', () => {
		established = true;
		upstream.setTimeout(0);
		client.write(TUNNEL_READY);
		upstream.write(head);
		upstream.pipe(client).pipe(upstream);
	});
	upstream.on('error', () => upstream.destroy());
	upstream.once('close', () => {
		if (established) client.destroy();
		else client.end(TUNNEL_FAILED);
	});
	client.once('close', () => upstream.destroy());
}
