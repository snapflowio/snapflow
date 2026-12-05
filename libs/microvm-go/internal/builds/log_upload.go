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

package builds

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go/internal/transfer"
	"github.com/snapflowio/tunnel-go/reconnect"
	"github.com/snapflowio/tunnel-go/stallwatch"
)

const (
	buildLogContentType       = "text/plain; charset=utf-8"
	contentTypeHeader         = "Content-Type"
	maximumUploadResponseSize = 64 << 10

	buildLogUploadAttempts     = 6
	buildLogUploadRetryInitial = time.Second
	buildLogUploadRetryMaximum = 30 * time.Second
	buildLogUploadRetryFactor  = 2
	buildLogUploadRetryJitter  = 0.5
)

func uploadBuildLog(ctx context.Context, transfers transfer.Policy, value string, content []byte) error {
	if strings.TrimSpace(value) == "" {
		return nil
	}
	target, err := transfers.Parse(value)
	if err != nil {
		return fmt.Errorf("build log upload URL: %w", err)
	}
	transport := stallwatch.DefaultTransport()
	transport.DisableKeepAlives = true
	client := &http.Client{
		Transport: stallwatch.Transport(transport),
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return errors.New("build log upload redirects are not allowed")
		},
	}
	schedule := reconnect.Backoff{Minimum: buildLogUploadRetryInitial, Maximum: buildLogUploadRetryMaximum, Factor: buildLogUploadRetryFactor, Jitter: buildLogUploadRetryJitter}
	_, err = reconnect.Retry(ctx, buildLogUploadAttempts, schedule.Next, func() (struct{}, error) {
		return struct{}{}, putBuildLog(ctx, client, target, content)
	})
	return err
}

func putBuildLog(ctx context.Context, client *http.Client, target *url.URL, content []byte) error {
	request, err := http.NewRequestWithContext(ctx, http.MethodPut, target.String(), bytes.NewReader(content))
	if err != nil {
		return reconnect.Permanent(fmt.Errorf("create build log upload request: %w", err))
	}
	request.Header.Set(contentTypeHeader, buildLogContentType)
	response, err := client.Do(request)
	if err != nil {
		return fmt.Errorf("upload build log: %w", err)
	}
	_, readErr := io.Copy(io.Discard, io.LimitReader(response.Body, maximumUploadResponseSize))
	closeErr := response.Body.Close()
	if readErr != nil {
		return errors.Join(fmt.Errorf("read build log upload response: %w", readErr), closeErr)
	}
	if closeErr != nil {
		return fmt.Errorf("close build log upload response: %w", closeErr)
	}
	if response.StatusCode >= http.StatusOK && response.StatusCode < http.StatusMultipleChoices {
		return nil
	}
	failure := fmt.Errorf("build log upload returned %s", response.Status)
	if retryableUploadStatus(response.StatusCode) {
		return failure
	}
	return reconnect.Permanent(failure)
}

func retryableUploadStatus(status int) bool {
	return status >= http.StatusInternalServerError || status == http.StatusRequestTimeout || status == http.StatusTooManyRequests
}
