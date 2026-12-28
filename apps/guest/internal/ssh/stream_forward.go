// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package ssh

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net"
	"strconv"

	"github.com/gliderlabs/ssh"
	"github.com/snapflowio/tunnel-go/streamio"
	gossh "golang.org/x/crypto/ssh"
)

const (
	directTCPIPChannel = "direct-tcpip"
	tcpNetwork         = "tcp"
)

type directTCPIPPayload struct {
	DestinationAddress string
	DestinationPort    uint32
	OriginAddress      string
	OriginPort         uint32
}

func directTCPIPHandler(logger *slog.Logger) ssh.ChannelHandler {
	return func(server *ssh.Server, _ *gossh.ServerConn, newChannel gossh.NewChannel, ctx ssh.Context) {
		var payload directTCPIPPayload
		if err := gossh.Unmarshal(newChannel.ExtraData(), &payload); err != nil {
			rejectChannel(logger, newChannel, gossh.ConnectionFailed, "could not parse "+directTCPIPChannel+" channel payload")
			return
		}
		if server.LocalPortForwardingCallback == nil || !server.LocalPortForwardingCallback(ctx, payload.DestinationAddress, payload.DestinationPort) {
			rejectChannel(logger, newChannel, gossh.Prohibited, "port forwarding is disabled")
			return
		}
		address := net.JoinHostPort(payload.DestinationAddress, strconv.FormatUint(uint64(payload.DestinationPort), 10))
		var dialer net.Dialer
		dialed, err := dialer.DialContext(ctx, tcpNetwork, address)
		if err != nil {
			rejectChannel(logger, newChannel, gossh.ConnectionFailed, err.Error())
			return
		}
		channel, requests, err := newChannel.Accept()
		if err != nil {
			closeStream(logger, dialed)
			return
		}
		go gossh.DiscardRequests(requests)
		proxyStreams(ctx, logger, channel, dialed)
	}
}

func proxyStreams(ctx context.Context, logger *slog.Logger, first, second io.ReadWriteCloser) {
	stop := context.AfterFunc(ctx, func() {
		closeStream(logger, first)
		closeStream(logger, second)
	})
	if err := streamio.ProxyBidirectional(first, second); err != nil && !closedStreamError(err) {
		logger.Debug("SSH forwarding stream ended with an error", "error", err)
	}
	if stop() {
		closeStream(logger, first)
		closeStream(logger, second)
	}
}

func closeStream(logger *slog.Logger, stream io.Closer) {
	if err := stream.Close(); err != nil && !closedStreamError(err) {
		logger.Debug("Failed to close an SSH forwarding stream", "error", err)
	}
}

func closedStreamError(err error) bool {
	return errors.Is(err, net.ErrClosed) || errors.Is(err, io.EOF)
}

func rejectChannel(logger *slog.Logger, newChannel gossh.NewChannel, reason gossh.RejectionReason, message string) {
	if err := newChannel.Reject(reason, message); err != nil {
		logger.Debug("Failed to reject the SSH channel", "type", newChannel.ChannelType(), "error", err)
	}
}
