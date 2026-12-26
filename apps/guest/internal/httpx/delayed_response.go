// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpx

import (
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"github.com/labstack/echo/v5"
)

const heartbeat = "\n"

func RespondAfter[T any](c *echo.Context, run func() T) error {
	response := c.Response()
	response.Header().Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	response.WriteHeader(http.StatusOK)
	if err := writeHeartbeat(response); err != nil {
		return err
	}
	stop := keepResponseAlive(response)
	defer stop()
	result := run()
	stop()
	if err := json.NewEncoder(response).Encode(result); err != nil {
		return fmt.Errorf("write the delayed response: %w", err)
	}
	return nil
}

func keepResponseAlive(response http.ResponseWriter) (stop func()) {
	finished := make(chan struct{})
	var running sync.WaitGroup
	running.Go(func() {
		ticker := time.NewTicker(keepAliveInterval)
		defer ticker.Stop()
		for {
			select {
			case <-finished:
				return
			case <-ticker.C:
				if err := writeHeartbeat(response); err != nil {
					slog.Debug("Failed to keep the response alive", "error", err)
					return
				}
			}
		}
	})
	return sync.OnceFunc(func() {
		close(finished)
		running.Wait()
	})
}

func writeHeartbeat(response http.ResponseWriter) error {
	_, writeErr := response.Write([]byte(heartbeat))
	return errors.Join(writeErr, http.NewResponseController(response).Flush())
}
