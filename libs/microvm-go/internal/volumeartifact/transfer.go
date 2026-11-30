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

package volumeartifact

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"

	"github.com/snapflowio/microvm-go/internal/objectupload"
	"github.com/snapflowio/microvm-go/internal/resourcecleanup"
	"github.com/snapflowio/microvm-go/internal/retry"
	"github.com/snapflowio/microvm-go/internal/stallwatch"
	"github.com/snapflowio/microvm-go/internal/transferpolicy"
)

const (
	backupContentType = "application/vnd.snapflow.volume-backup"
	contentTypeHeader = "Content-Type"
)

type Remote struct {
	policy   transferpolicy.Policy
	client   *http.Client
	uploader objectupload.Uploader
}

func NewRemote(policy transferpolicy.Policy) Remote {
	return Remote{policy: policy, client: transferClient(), uploader: objectupload.New(policy)}
}

func transferClient() *http.Client {
	return &http.Client{
		Transport: stallwatch.Transport(stallwatch.DefaultTransport()),
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
}

func (r Remote) Put(ctx context.Context, rawURL string, body io.ReaderAt, sizeBytes int64) error {
	target, err := r.policy.Parse(rawURL)
	if err != nil {
		return fmt.Errorf("backup upload URL: %w", err)
	}
	_, err = retryTransfer(ctx, func() (struct{}, error) {
		return struct{}{}, r.putOnce(ctx, target, io.NewSectionReader(body, 0, sizeBytes), sizeBytes)
	})
	return err
}

func (r Remote) putOnce(ctx context.Context, target *url.URL, body io.Reader, sizeBytes int64) error {
	request, err := http.NewRequestWithContext(ctx, http.MethodPut, target.String(), io.NopCloser(body))
	if err != nil {
		return retry.Permanent(fmt.Errorf("create backup upload request: %w", err))
	}
	request.ContentLength = sizeBytes
	if sizeBytes == 0 {
		request.Body = http.NoBody
	}
	request.Header.Set(contentTypeHeader, backupContentType)
	response, err := r.client.Do(request)
	if err != nil {
		return fmt.Errorf("upload backup object: %w", err)
	}
	if response.StatusCode < http.StatusOK || response.StatusCode >= http.StatusMultipleChoices {
		return statusError(response, "upload backup object")
	}
	return resourcecleanup.Close(response.Body, "backup upload response")
}

func (r Remote) Get(ctx context.Context, rawURL string, limitBytes int64) ([]byte, error) {
	target, err := r.policy.Parse(rawURL)
	if err != nil {
		return nil, fmt.Errorf("backup download URL: %w", err)
	}
	return retryTransfer(ctx, func() ([]byte, error) {
		return r.getOnce(ctx, target, limitBytes)
	})
}

func (r Remote) getOnce(ctx context.Context, target *url.URL, limitBytes int64) (_ []byte, returnErr error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, target.String(), nil)
	if err != nil {
		return nil, retry.Permanent(fmt.Errorf("create backup download request: %w", err))
	}
	response, err := r.client.Do(request)
	if err != nil {
		return nil, fmt.Errorf("download backup object: %w", err)
	}
	if response.StatusCode != http.StatusOK {
		return nil, statusError(response, "download backup object")
	}
	defer func() {
		returnErr = errors.Join(returnErr, resourcecleanup.Close(response.Body, "backup download"))
	}()
	if response.ContentLength > limitBytes {
		return nil, retry.Permanent(fmt.Errorf("download backup object: %d bytes exceeds the %d byte limit", response.ContentLength, limitBytes))
	}
	data, err := io.ReadAll(io.LimitReader(response.Body, limitBytes+1))
	if err != nil {
		return nil, fmt.Errorf("download backup object: %w", err)
	}
	if int64(len(data)) > limitBytes {
		return nil, retry.Permanent(fmt.Errorf("download backup object: exceeds the %d byte limit", limitBytes))
	}
	return data, nil
}

func (r Remote) Ranges(rawURL string) (RangeReader, error) {
	target, err := r.policy.Parse(rawURL)
	if err != nil {
		return nil, fmt.Errorf("backup pack URL: %w", err)
	}
	return remoteRanges{client: r.client, target: target}, nil
}

type remoteRanges struct {
	client *http.Client
	target *url.URL
}

func (r remoteRanges) ReadRange(ctx context.Context, offset, length int64) (io.ReadCloser, error) {
	if offset < 0 || length <= 0 {
		return nil, retry.Permanent(fmt.Errorf("invalid pack range %d+%d", offset, length))
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, r.target.String(), nil)
	if err != nil {
		return nil, retry.Permanent(fmt.Errorf("create pack range request: %w", err))
	}
	request.Header.Set("Range", fmt.Sprintf("bytes=%d-%d", offset, offset+length-1))
	response, err := r.client.Do(request)
	if err != nil {
		return nil, fmt.Errorf("download pack range: %w", err)
	}
	if response.StatusCode != http.StatusPartialContent {
		return nil, statusError(response, "download pack range")
	}
	if response.ContentLength >= 0 && response.ContentLength != length {
		return nil, retry.Permanent(errors.Join(
			fmt.Errorf("download pack range: expected %d bytes, got %d", length, response.ContentLength),
			resourcecleanup.Close(response.Body, "pack range"),
		))
	}
	return rangeBody{Reader: io.LimitReader(response.Body, length), Closer: response.Body}, nil
}

type rangeBody struct {
	io.Reader
	io.Closer
}

func statusError(response *http.Response, action string) error {
	return classifyStatus(response.StatusCode, errors.Join(
		fmt.Errorf("%s: object store returned %s", action, response.Status),
		resourcecleanup.Close(response.Body, action+" response"),
	))
}
