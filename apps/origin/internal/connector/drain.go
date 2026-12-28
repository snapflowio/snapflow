// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package connector

import (
	"context"
	"time"

	"github.com/snapflowio/tunnel-go/protocol"
	"github.com/snapflowio/tunnel-go/transport"
)

const drainPollInterval = 100 * time.Millisecond

func (connector *Connector) serveSession(ctx context.Context, session *transport.Session, edge string) error {
	sessionContext, cancelSession := context.WithCancel(context.WithoutCancel(ctx))
	defer cancelSession()
	accepted := make(chan error, 1)
	go func() { accepted <- connector.acceptStreams(ctx, sessionContext, session) }()
	select {
	case err := <-accepted:
		return err
	case <-ctx.Done():
	}
	if ended, err := connector.drain(accepted, edge); ended {
		return err
	}
	cancelSession()
	return <-accepted
}

func (connector *Connector) acceptStreams(
	ctx context.Context,
	sessionContext context.Context,
	session *transport.Session,
) error {
	for {
		stream, open, err := session.AcceptOriginStream(sessionContext)
		if err != nil {
			return err
		}
		if ctx.Err() != nil {
			connector.reject(stream, protocol.StreamOpenStatusMachineDraining)
			continue
		}
		select {
		case connector.streams <- struct{}{}:
			go connector.serveStream(context.WithoutCancel(ctx), stream, open)
		default:
			connector.reject(stream, protocol.StreamOpenStatusTargetCapacity)
		}
	}
}

func (connector *Connector) drain(accepted <-chan error, edge string) (bool, error) {
	deadline := time.NewTimer(connector.drainTimeout)
	defer deadline.Stop()
	poll := time.NewTicker(drainPollInterval)
	defer poll.Stop()
	for len(connector.streams) > 0 {
		select {
		case err := <-accepted:
			return true, err
		case <-deadline.C:
			connector.logger.Warn("origin drain timed out; closing the edge tunnel", "edge", edge, "open_streams", len(connector.streams))
			return false, nil
		case <-poll.C:
		}
	}
	return false, nil
}
