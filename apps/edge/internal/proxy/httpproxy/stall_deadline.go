// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpproxy

import (
	"errors"
	"io"
	"net"
	"net/http"
	"os"
	"sync"
	"time"

	"github.com/snapflowio/tunnel-go/streamio"
)

const (
	clientStallWindow  = time.Minute
	upgradedIdleWindow = 10 * time.Minute
)

type idleDeadlineConn struct {
	net.Conn
}

func (connection idleDeadlineConn) Read(destination []byte) (int, error) {
	if err := connection.SetDeadline(time.Now().Add(upgradedIdleWindow)); err != nil {
		return 0, err
	}
	return connection.Conn.Read(destination)
}

func (connection idleDeadlineConn) Write(payload []byte) (int, error) {
	if err := connection.SetDeadline(time.Now().Add(upgradedIdleWindow)); err != nil {
		return 0, err
	}
	return connection.Conn.Write(payload)
}

func (connection idleDeadlineConn) CloseWrite() error {
	return streamio.CloseWrite(connection.Conn)
}

type stallGuardedBody struct {
	io.ReadCloser
	controller *http.ResponseController
	mu         sync.Mutex
	released   bool
	deadline   time.Time
}

func (body *stallGuardedBody) Read(destination []byte) (int, error) {
	return withProgressDeadline(body.setReadDeadline, clientStallWindow, func() (int, error) {
		return body.ReadCloser.Read(destination)
	})
}

func (body *stallGuardedBody) setReadDeadline(deadline time.Time) error {
	body.mu.Lock()
	defer body.mu.Unlock()
	if body.released {
		return nil
	}
	body.deadline = deadline
	return body.controller.SetReadDeadline(deadline)
}

func (body *stallGuardedBody) stalled() bool {
	body.mu.Lock()
	defer body.mu.Unlock()
	return !body.deadline.IsZero() && !time.Now().Before(body.deadline)
}

func (body *stallGuardedBody) release() {
	body.mu.Lock()
	defer body.mu.Unlock()
	body.released = true
}

func withProgressDeadline(
	setDeadline func(time.Time) error,
	window time.Duration,
	operation func() (int, error),
) (int, error) {
	if err := setDeadline(time.Now().Add(window)); err != nil {
		return 0, err
	}
	transferred, operationErr := operation()
	if errors.Is(operationErr, os.ErrDeadlineExceeded) {
		return transferred, operationErr
	}
	if clearErr := setDeadline(time.Time{}); clearErr != nil {
		return transferred, errors.Join(operationErr, clearErr)
	}
	return transferred, operationErr
}
