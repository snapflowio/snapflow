// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package guestinit

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"time"

	"github.com/snapflowio/tunnel-go/stallwatch"
)

const dockerEnginePingURL = "http://docker/_ping"

func (engine *dockerEngine) awaitReady(ctx context.Context) error {
	if engine == nil {
		return nil
	}
	readyContext, watchdog := stallwatch.Watch(ctx, dockerEngineStallWindow)
	defer watchdog.Stop()
	transport := &http.Transport{DialContext: func(dialContext context.Context, _, _ string) (net.Conn, error) {
		return dialDockerEngine(dialContext)
	}}
	defer transport.CloseIdleConnections()
	client := &http.Client{Transport: transport, Timeout: dockerEngineProbeTimeout}
	retry := time.NewTicker(dockerEngineReadyInterval)
	defer retry.Stop()
	for {
		err := pingDockerEngine(readyContext, client)
		if err == nil {
			return nil
		}
		select {
		case <-readyContext.Done():
			return fmt.Errorf("wait for the Docker engine to answer: %w", errors.Join(context.Cause(readyContext), err))
		case <-engine.starting:
			watchdog.Progress()
		case <-retry.C:
		}
	}
}

func pingDockerEngine(ctx context.Context, client *http.Client) error {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, dockerEnginePingURL, http.NoBody)
	if err != nil {
		return fmt.Errorf("create the Docker ping request: %w", err)
	}
	response, err := client.Do(request)
	if err != nil {
		return fmt.Errorf("ping the Docker engine: %w", err)
	}
	if err := response.Body.Close(); err != nil {
		return fmt.Errorf("close the Docker ping response: %w", err)
	}
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("the Docker engine answered its ping with status %d", response.StatusCode)
	}
	return nil
}
