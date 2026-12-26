// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package access

import (
	"fmt"
	"net/http"
	"time"

	"github.com/cenkalti/backoff/v5"
)

const (
	keySetAttemptTimeout = 3 * time.Second
	keySetRetryInterval  = 250 * time.Millisecond
	keySetRetryCeiling   = 2 * time.Second
)

type retryingTransport struct {
	base http.RoundTripper
}

func newKeySetClient() *http.Client {
	transport := &http.Transport{
		Proxy:                 http.ProxyFromEnvironment,
		ResponseHeaderTimeout: keySetAttemptTimeout,
		TLSHandshakeTimeout:   keySetAttemptTimeout,
		ForceAttemptHTTP2:     true,
		IdleConnTimeout:       keySetRefreshInterval,
	}
	return &http.Client{Transport: retryingTransport{base: transport}}
}

func (transport retryingTransport) RoundTrip(request *http.Request) (*http.Response, error) {
	schedule := backoff.NewExponentialBackOff()
	schedule.InitialInterval = keySetRetryInterval
	schedule.MaxInterval = keySetRetryCeiling
	return backoff.Retry(request.Context(), func() (*http.Response, error) {
		response, err := transport.base.RoundTrip(request)
		if err != nil {
			return nil, err
		}
		if response.StatusCode < http.StatusInternalServerError {
			return response, nil
		}
		if err := response.Body.Close(); err != nil {
			return nil, fmt.Errorf("close registry token keys response: %w", err)
		}
		return nil, fmt.Errorf("registry token keys returned %s", response.Status)
	}, backoff.WithBackOff(schedule), backoff.WithMaxElapsedTime(0))
}
