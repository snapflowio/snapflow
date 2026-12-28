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
	"fmt"
	"io/fs"
	"log/slog"
	"net"
	"os"
	"path/filepath"
	"sync"

	"github.com/gliderlabs/ssh"
	"github.com/snapflowio/guest/internal/guestenv"
	gossh "golang.org/x/crypto/ssh"
)

const (
	streamLocalForwardRequest       = "streamlocal-forward@openssh.com"
	cancelStreamLocalForwardRequest = "cancel-streamlocal-forward@openssh.com"
	forwardedStreamLocalChannel     = "forwarded-streamlocal@openssh.com"
	directStreamLocalChannel        = "direct-streamlocal@openssh.com"
	unixNetwork                     = "unix"
	socketDirectoryMode             = 0o700
)

type streamLocalForwardPayload struct {
	SocketPath string
}

type forwardedStreamLocalPayload struct {
	SocketPath string
	Reserved   uint32
}

type directStreamLocalPayload struct {
	SocketPath string
	Reserved1  string
	Reserved2  uint32
}

type forwardKey struct {
	sessionID string
	addr      string
}

type forwardedUnixHandler struct {
	logger   *slog.Logger
	mu       sync.Mutex
	forwards map[forwardKey]net.Listener
}

func newForwardedUnixHandler(logger *slog.Logger) *forwardedUnixHandler {
	return &forwardedUnixHandler{logger: logger, forwards: make(map[forwardKey]net.Listener)}
}

func (h *forwardedUnixHandler) HandleSSHRequest(ctx ssh.Context, server *ssh.Server, request *gossh.Request) (bool, []byte) {
	conn, ok := ctx.Value(ssh.ContextKeyConn).(*gossh.ServerConn)
	if !ok {
		h.logger.Warn("SSH unix forward request without an SSH connection", "server", server.Addr)
		return false, nil
	}
	var payload streamLocalForwardPayload
	if err := gossh.Unmarshal(request.Payload, &payload); err != nil {
		h.logger.Warn("Failed to parse the SSH unix forward request", "type", request.Type, "error", err)
		return false, nil
	}
	key := forwardKey{sessionID: ctx.SessionID(), addr: payload.SocketPath}
	switch request.Type {
	case streamLocalForwardRequest:
		return h.handleForward(ctx, conn, key), nil
	case cancelStreamLocalForwardRequest:
		h.handleCancel(key)
		return true, nil
	default:
		return false, nil
	}
}

func (h *forwardedUnixHandler) handleForward(ctx context.Context, conn *gossh.ServerConn, key forwardKey) bool {
	user, err := guestenv.DefaultUser()
	if err != nil {
		h.logger.Warn("Refused SSH unix forward without a sandbox user", "socketPath", key.addr, "error", err)
		return false
	}
	if err := allowedSocketPath(key.addr, user); err != nil {
		h.logger.Warn("Refused SSH unix forward", "socketPath", key.addr, "error", err)
		return false
	}
	if !h.reserve(key) {
		h.logger.Warn("SSH unix forward is already active on this session", "socketPath", key.addr)
		return true
	}
	listener, err := listenInContainer(ctx, key.addr, user)
	if err != nil {
		h.release(key, nil)
		h.logger.Warn("Failed to listen for SSH unix forward", "socketPath", key.addr, "error", err)
		return false
	}
	if !h.store(key, listener) {
		h.closeListener(listener, key.addr)
		return true
	}
	go h.serveForward(ctx, conn, key, listener)
	return true
}

func (h *forwardedUnixHandler) handleCancel(key forwardKey) {
	h.mu.Lock()
	listener, ok := h.forwards[key]
	delete(h.forwards, key)
	h.mu.Unlock()
	if !ok {
		h.logger.Warn("SSH unix forward to cancel was not found", "socketPath", key.addr)
		return
	}
	if listener != nil {
		h.closeListener(listener, key.addr)
	}
}

func (h *forwardedUnixHandler) reserve(key forwardKey) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	if _, exists := h.forwards[key]; exists {
		return false
	}
	h.forwards[key] = nil
	return true
}

func (h *forwardedUnixHandler) store(key forwardKey, listener net.Listener) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	if _, reserved := h.forwards[key]; !reserved {
		return false
	}
	h.forwards[key] = listener
	return true
}

func (h *forwardedUnixHandler) release(key forwardKey, listener net.Listener) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if current, ok := h.forwards[key]; ok && current == listener {
		delete(h.forwards, key)
	}
}

func (h *forwardedUnixHandler) serveForward(ctx context.Context, conn *gossh.ServerConn, key forwardKey, listener net.Listener) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	stop := context.AfterFunc(ctx, func() { h.closeListener(listener, key.addr) })
	defer stop()
	for {
		accepted, err := listener.Accept()
		if err != nil {
			if !errors.Is(err, net.ErrClosed) {
				h.logger.Warn("SSH unix forward accept failed", "socketPath", key.addr, "error", err)
			}
			break
		}
		go h.forwardConnection(ctx, conn, key.addr, accepted)
	}
	h.release(key, listener)
	h.closeListener(listener, key.addr)
}

func (h *forwardedUnixHandler) forwardConnection(ctx context.Context, conn *gossh.ServerConn, socketPath string, accepted net.Conn) {
	payload := gossh.Marshal(&forwardedStreamLocalPayload{SocketPath: socketPath})
	channel, requests, err := conn.OpenChannel(forwardedStreamLocalChannel, payload)
	if err != nil {
		h.logger.Warn("Failed to open the SSH unix forward channel", "socketPath", socketPath, "error", err)
		if closeErr := accepted.Close(); closeErr != nil {
			h.logger.Debug("Failed to close the SSH unix forward connection", "socketPath", socketPath, "error", closeErr)
		}
		return
	}
	go gossh.DiscardRequests(requests)
	proxyStreams(ctx, h.logger, channel, accepted)
}

func (h *forwardedUnixHandler) handleDirect(server *ssh.Server, connection *gossh.ServerConn, newChannel gossh.NewChannel, ctx ssh.Context) {
	var payload directStreamLocalPayload
	if err := gossh.Unmarshal(newChannel.ExtraData(), &payload); err != nil {
		h.reject(newChannel, "could not parse "+directStreamLocalChannel+" channel payload")
		return
	}
	dialed, err := dialInContainer(ctx, payload.SocketPath)
	if err != nil {
		h.reject(newChannel, fmt.Sprintf("dial unix socket %q: %v", payload.SocketPath, err))
		return
	}
	channel, requests, err := newChannel.Accept()
	if err != nil {
		if closeErr := dialed.Close(); closeErr != nil {
			h.logger.Debug("Failed to close the unaccepted SSH unix connection", "socketPath", payload.SocketPath, "error", closeErr)
		}
		return
	}
	h.logger.Debug("Handling SSH direct unix stream", "server", server.Addr, "remote", connection.RemoteAddr())
	go gossh.DiscardRequests(requests)
	proxyStreams(ctx, h.logger, channel, dialed)
}

func (h *forwardedUnixHandler) reject(newChannel gossh.NewChannel, message string) {
	rejectChannel(h.logger, newChannel, gossh.ConnectionFailed, message)
}

func (h *forwardedUnixHandler) closeListener(listener net.Listener, socketPath string) {
	if err := closeInContainer(listener.Close); err != nil && !errors.Is(err, net.ErrClosed) {
		h.logger.Debug("Failed to close the SSH unix forward listener", "socketPath", socketPath, "error", err)
	}
}

func allowedSocketPath(socketPath string, user guestenv.User) error {
	if !filepath.IsAbs(socketPath) {
		return errors.New("the socket path must be absolute")
	}
	cleaned := filepath.Clean(socketPath)
	for _, root := range []string{user.Home, os.TempDir()} {
		if guestenv.Within(root, cleaned) {
			return nil
		}
	}
	return errors.New("the socket path must be inside the home or temporary directory")
}

func listenUnix(ctx context.Context, socketPath string, user guestenv.User) (net.Listener, error) {
	if err := user.MkdirAll(filepath.Dir(socketPath), socketDirectoryMode); err != nil {
		return nil, fmt.Errorf("create the socket directory: %w", err)
	}
	info, err := os.Lstat(socketPath)
	switch {
	case errors.Is(err, fs.ErrNotExist):
	case err != nil:
		return nil, fmt.Errorf("inspect the existing socket path: %w", err)
	case info.Mode()&fs.ModeSocket == 0:
		return nil, errors.New("the socket path exists and is not a socket")
	default:
		if err := os.Remove(socketPath); err != nil && !errors.Is(err, fs.ErrNotExist) {
			return nil, fmt.Errorf("remove the stale socket: %w", err)
		}
	}
	listener, err := new(net.ListenConfig).Listen(ctx, unixNetwork, socketPath)
	if err != nil {
		return nil, err
	}
	if err := user.Own(socketPath); err != nil {
		return nil, errors.Join(err, listener.Close())
	}
	return listener, nil
}

func listenInContainer(ctx context.Context, socketPath string, user guestenv.User) (net.Listener, error) {
	var listener net.Listener
	err := guestenv.Enter(func() error {
		opened, err := listenUnix(ctx, socketPath, user)
		listener = opened
		return err
	})
	return listener, err
}

func dialInContainer(ctx context.Context, socketPath string) (net.Conn, error) {
	var connection net.Conn
	err := guestenv.Enter(func() error {
		var dialer net.Dialer
		dialed, err := dialer.DialContext(ctx, unixNetwork, socketPath)
		connection = dialed
		return err
	})
	return connection, err
}

func closeInContainer(closeSocket func() error) error {
	entered := false
	err := guestenv.Enter(func() error {
		entered = true
		return closeSocket()
	})
	if entered {
		return err
	}
	return errors.Join(err, closeSocket())
}

func removeAgentSocket(listener net.Listener) error {
	return errors.Join(listener.Close(), os.Remove(filepath.Dir(listener.Addr().String())))
}

func listenAgent(user guestenv.User) (net.Listener, error) {
	var listener net.Listener
	err := guestenv.Enter(func() error {
		opened, err := ssh.NewAgentListener()
		if err != nil {
			return fmt.Errorf("start agent listener: %w", err)
		}
		socketPath := opened.Addr().String()
		if err := errors.Join(user.Own(filepath.Dir(socketPath)), user.Own(socketPath)); err != nil {
			return errors.Join(err, removeAgentSocket(opened))
		}
		listener = opened
		return nil
	})
	return listener, err
}
