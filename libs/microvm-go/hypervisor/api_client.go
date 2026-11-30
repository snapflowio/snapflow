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

package hypervisor

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"

	"github.com/snapflowio/microvm-go/internal/socketdial"
)

const (
	vmmAPIBaseURL                    = "http://localhost"
	maxVMMResponseBytes              = 1 << 20
	minimumMemoryTransferBytesPerSec = 64 << 20
	vmmContentTypeJSON               = "application/json"
	acceptHeader                     = "Accept"
	contentTypeHeader                = "Content-Type"
)

type FaultDecoder func(statusCode int, body []byte) error

type APIClient struct {
	name           string
	requestTimeout time.Duration
	decodeFault    FaultDecoder
	client         *http.Client
}

func NewAPIClient(name, socketPath string, requestTimeout time.Duration, decodeFault FaultDecoder) *APIClient {
	return &APIClient{
		name:           name,
		requestTimeout: requestTimeout,
		decodeFault:    decodeFault,
		client:         &http.Client{Transport: socketdial.HTTPTransport(socketdial.Unix(socketPath))},
	}
}

func (c *APIClient) MemoryTransferTimeout(memoryBytes int64) time.Duration {
	if memoryBytes <= 0 {
		return c.requestTimeout
	}
	return c.requestTimeout + time.Duration(memoryBytes/minimumMemoryTransferBytesPerSec)*time.Second
}

func (c *APIClient) Do(ctx context.Context, method, path string, requestBody any, expectedStatus ...int) ([]byte, error) {
	return c.DoWithin(ctx, c.requestTimeout, method, path, requestBody, expectedStatus...)
}

func (c *APIClient) DoWithin(
	ctx context.Context,
	timeout time.Duration,
	method, path string,
	requestBody any,
	expectedStatus ...int,
) ([]byte, error) {
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	req, err := c.newRequest(ctx, method, path, requestBody)
	if err != nil {
		return nil, err
	}
	resp, err := c.client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("%s %s %s: %w", c.name, method, path, err)
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxVMMResponseBytes+1))
	if err != nil {
		return nil, fmt.Errorf("read %s response: %w", c.name, err)
	}
	if len(data) > maxVMMResponseBytes {
		return nil, fmt.Errorf("%s response exceeds %d byte limit", c.name, maxVMMResponseBytes)
	}
	for _, status := range expectedStatus {
		if resp.StatusCode == status {
			return data, nil
		}
	}
	if c.decodeFault != nil {
		if faultErr := c.decodeFault(resp.StatusCode, data); faultErr != nil {
			return nil, faultErr
		}
	}
	return nil, fmt.Errorf("status %d: %s", resp.StatusCode, string(data))
}

func (c *APIClient) newRequest(ctx context.Context, method, path string, requestBody any) (*http.Request, error) {
	var body io.Reader
	if requestBody != nil {
		data, err := json.Marshal(requestBody)
		if err != nil {
			return nil, fmt.Errorf("marshal request body: %w", err)
		}
		body = bytes.NewReader(data)
	}
	req, err := http.NewRequestWithContext(ctx, method, vmmAPIBaseURL+path, body)
	if err != nil {
		return nil, fmt.Errorf("create %s request: %w", c.name, err)
	}
	req.Header.Set(acceptHeader, vmmContentTypeJSON)
	if requestBody != nil {
		req.Header.Set(contentTypeHeader, vmmContentTypeJSON)
	}
	return req, nil
}
