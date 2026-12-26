// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package doctor

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"time"
)

const dateHeader = "Date"

func clockSynchronized(ctx context.Context, apiURL string) (resultErr error) {
	endpoint, err := url.JoinPath(apiURL, healthEndpoint)
	if err != nil {
		return fmt.Errorf("locate the Snapflow API clock: %w", err)
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodHead, endpoint, nil)
	if err != nil {
		return fmt.Errorf("prepare the Snapflow API clock request: %w", err)
	}
	started := time.Now()
	response, err := (&http.Client{Timeout: diagnosticHTTPTimeout}).Do(request)
	if err != nil {
		return fmt.Errorf("compare the clock with the Snapflow API: %w", err)
	}
	finished := time.Now()
	defer func() { resultErr = errors.Join(resultErr, response.Body.Close()) }()
	reference, err := http.ParseTime(response.Header.Get(dateHeader))
	if err != nil {
		return fmt.Errorf("read the Snapflow API clock: %w", err)
	}
	if reference.Before(started.Add(-maximumClockError)) || reference.After(finished.Add(maximumClockError)) {
		return fmt.Errorf("the system clock is %s away from the Snapflow API clock", finished.Sub(reference).Abs().Round(time.Second))
	}
	return nil
}
