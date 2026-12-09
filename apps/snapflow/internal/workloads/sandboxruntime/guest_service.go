// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandboxruntime

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"

	"github.com/snapflowio/microvm-go"
)

const (
	contentTypeHeader         = "Content-Type"
	jsonMediaType             = "application/json"
	maximumGuestResponseBytes = 1 << 20
)

func CallGuestService(
	ctx context.Context,
	target microvm.ProxyTarget,
	method, path string,
	in, out any,
) (resultErr error) {
	var body io.Reader
	if in != nil {
		encoded, err := json.Marshal(in)
		if err != nil {
			return fmt.Errorf("encode the guest service request: %w", err)
		}
		body = bytes.NewReader(encoded)
	}
	endpoint := target.URL.ResolveReference(&url.URL{Path: path})
	request, err := http.NewRequestWithContext(ctx, method, endpoint.String(), body)
	if err != nil {
		return fmt.Errorf("create the guest service request: %w", err)
	}
	target.ApplyHeaders(request.Header)
	if in != nil {
		request.Header.Set(contentTypeHeader, jsonMediaType)
	}
	response, err := (&http.Client{Transport: target.Transport}).Do(request)
	if err != nil {
		return fmt.Errorf("call the guest service: %w", err)
	}
	defer func() {
		if closeErr := response.Body.Close(); closeErr != nil {
			resultErr = errors.Join(resultErr, fmt.Errorf("close the guest service response: %w", closeErr))
		}
	}()
	if target.ObserveResponse != nil {
		if err := target.ObserveResponse(ctx, response.StatusCode); err != nil {
			return fmt.Errorf("record the guest service response: %w", err)
		}
	}
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("the guest service returned HTTP %d", response.StatusCode)
	}
	payload, err := io.ReadAll(io.LimitReader(response.Body, maximumGuestResponseBytes+1))
	if err != nil {
		return fmt.Errorf("read the guest service response: %w", err)
	}
	if len(payload) > maximumGuestResponseBytes {
		return fmt.Errorf("the guest service response exceeds %d bytes", maximumGuestResponseBytes)
	}
	if err := json.Unmarshal(payload, out); err != nil {
		return fmt.Errorf("decode the guest service response: %w", err)
	}
	return nil
}
