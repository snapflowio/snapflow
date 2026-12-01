// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package http

import (
	"errors"
	"io"
	"net/http"
	"sync"
	"time"
)

const clientStallWindow = time.Minute

type stallGuardedBody struct {
	io.ReadCloser
	controller *http.ResponseController
	mu         sync.Mutex
	released   bool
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
	return body.controller.SetReadDeadline(deadline)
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
	if clearErr := setDeadline(time.Time{}); clearErr != nil {
		return transferred, errors.Join(operationErr, clearErr)
	}
	return transferred, operationErr
}
