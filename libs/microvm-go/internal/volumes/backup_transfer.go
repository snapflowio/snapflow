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

package volumes

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/transfer"
	"github.com/snapflowio/tunnel-go/reconnect"
)

const (
	backupContentType = "application/vnd.snapflow.volume-backup"
	contentTypeHeader = "Content-Type"
)

type backupRemote struct {
	hostMounted bool
	policy      transfer.Policy
	client      *http.Client
	uploader    transfer.Uploader
}

func newBackupRemote(policy transfer.Policy, hostMounted bool) backupRemote {
	return backupRemote{hostMounted: hostMounted, policy: policy, client: transfer.NewClient(), uploader: transfer.NewUploader(policy)}
}

func (r backupRemote) Put(ctx context.Context, current func() string, body io.ReaderAt, sizeBytes int64) error {
	_, err := transfer.Retry(ctx, func() (struct{}, error) {
		target, err := r.target(current, "backup upload URL")
		if err != nil {
			return struct{}{}, err
		}
		return struct{}{}, r.putOnce(ctx, target, io.NewSectionReader(body, 0, sizeBytes), sizeBytes)
	})
	return err
}

func (r backupRemote) target(current func() string, name string) (*url.URL, error) {
	target, err := r.policy.Parse(current())
	if err != nil {
		return nil, reconnect.Permanent(fmt.Errorf("%s: %w", name, err))
	}
	return target, nil
}

func (r backupRemote) putOnce(ctx context.Context, target *url.URL, body io.Reader, sizeBytes int64) error {
	request, err := http.NewRequestWithContext(ctx, http.MethodPut, target.String(), io.NopCloser(body))
	if err != nil {
		return reconnect.Permanent(fmt.Errorf("create backup upload request: %w", err))
	}
	request.ContentLength = sizeBytes
	if sizeBytes == 0 {
		request.Body = http.NoBody
	}
	request.Header.Set(contentTypeHeader, backupContentType)
	response, err := transfer.Send(r.client, request)
	if err != nil {
		return fmt.Errorf("upload backup object: %w", err)
	}
	if response.StatusCode < http.StatusOK || response.StatusCode >= http.StatusMultipleChoices {
		return statusError(response, "upload backup object")
	}
	return fileio.Close(response.Body, "backup upload response")
}

func (r backupRemote) Get(ctx context.Context, current func() string, limitBytes int64) ([]byte, error) {
	return transfer.Retry(ctx, func() ([]byte, error) {
		target, err := r.target(current, "backup download URL")
		if err != nil {
			return nil, err
		}
		return r.getOnce(ctx, target, limitBytes)
	})
}

func (r backupRemote) getOnce(ctx context.Context, target *url.URL, limitBytes int64) (_ []byte, returnErr error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, target.String(), nil)
	if err != nil {
		return nil, reconnect.Permanent(fmt.Errorf("create backup download request: %w", err))
	}
	response, err := transfer.Send(r.client, request)
	if err != nil {
		return nil, fmt.Errorf("download backup object: %w", err)
	}
	if response.StatusCode != http.StatusOK {
		return nil, statusError(response, "download backup object")
	}
	defer func() {
		returnErr = errors.Join(returnErr, fileio.Close(response.Body, "backup download"))
	}()
	if response.ContentLength > limitBytes {
		return nil, reconnect.Permanent(fmt.Errorf("download backup object: %d bytes exceeds the %d byte limit", response.ContentLength, limitBytes))
	}
	data, err := io.ReadAll(io.LimitReader(response.Body, limitBytes+1))
	if err != nil {
		return nil, fmt.Errorf("download backup object: %w", err)
	}
	if int64(len(data)) > limitBytes {
		return nil, reconnect.Permanent(fmt.Errorf("download backup object: exceeds the %d byte limit", limitBytes))
	}
	return data, nil
}

func (r backupRemote) Ranges(current func() string) (RangeReader, error) {
	if _, err := r.target(current, "backup pack URL"); err != nil {
		return nil, err
	}
	return remoteRanges{remote: r, current: current}, nil
}

type remoteRanges struct {
	remote  backupRemote
	current func() string
}

func (r remoteRanges) ReadRange(ctx context.Context, offset, length int64) (io.ReadCloser, error) {
	if offset < 0 || length <= 0 {
		return nil, reconnect.Permanent(fmt.Errorf("invalid pack range %d+%d", offset, length))
	}
	target, err := r.remote.target(r.current, "backup pack URL")
	if err != nil {
		return nil, err
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, target.String(), nil)
	if err != nil {
		return nil, reconnect.Permanent(fmt.Errorf("create pack range request: %w", err))
	}
	request.Header.Set("Range", fmt.Sprintf("bytes=%d-%d", offset, offset+length-1))
	response, err := transfer.Send(r.remote.client, request)
	if err != nil {
		return nil, fmt.Errorf("download pack range: %w", err)
	}
	if response.StatusCode != http.StatusPartialContent {
		return nil, statusError(response, "download pack range")
	}
	if response.ContentLength >= 0 && response.ContentLength != length {
		return nil, reconnect.Permanent(errors.Join(
			fmt.Errorf("download pack range: expected %d bytes, got %d", length, response.ContentLength),
			fileio.Close(response.Body, "pack range"),
		))
	}
	return rangeBody{Reader: io.LimitReader(response.Body, length), Closer: response.Body}, nil
}

type rangeBody struct {
	io.Reader
	io.Closer
}

func statusError(response *http.Response, action string) error {
	return transfer.ClassifyStatus(response, errors.Join(
		fmt.Errorf("%s: object store returned %s", action, response.Status),
		fileio.Close(response.Body, action+" response"),
	))
}
