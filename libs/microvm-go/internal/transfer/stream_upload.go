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

package transfer

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"hash"
	"io"
	"net/http"

	"github.com/snapflowio/microvm-go"
	"golang.org/x/sync/errgroup"
)

const (
	streamPartsInFlight = 2
	headerETag          = "Etag"
	headerContentType   = "Content-Type"
	operationUpload     = "upload object"
)

func (s *Streams) Upload(ctx context.Context, target microvm.ObjectStreamTarget, source microvm.StreamSource) (microvm.ObjectReceipt, error) {
	if err := target.Validate(); err != nil {
		return microvm.ObjectReceipt{}, err
	}
	upload := streamUpload{streams: s, target: target, hash: sha256.New()}
	if err := consume(ctx, source, upload.run); err != nil {
		return microvm.ObjectReceipt{}, err
	}
	return upload.receipt(), nil
}

type streamUpload struct {
	streams *Streams
	target  microvm.ObjectStreamTarget
	hash    hash.Hash
	size    int64
	parts   []microvm.ObjectPart
}

func (u *streamUpload) receipt() microvm.ObjectReceipt {
	return microvm.ObjectReceipt{SizeBytes: u.size, SHA256: hex.EncodeToString(u.hash.Sum(nil)), Parts: u.parts}
}

func (u *streamUpload) run(ctx context.Context, source io.Reader) error {
	group, groupCtx := errgroup.WithContext(ctx)
	group.SetLimit(streamPartsInFlight)
	var completed []*microvm.ObjectPart
	readErr := u.eachPart(source, func(number int, content []byte) error {
		part := &microvm.ObjectPart{Number: number}
		completed = append(completed, part)
		group.Go(func() error {
			etag, err := u.put(groupCtx, number, content)
			part.ETag = etag
			return err
		})
		return groupCtx.Err()
	})
	if err := group.Wait(); err != nil {
		return err
	}
	if readErr != nil {
		return readErr
	}
	for _, part := range completed {
		u.parts = append(u.parts, *part)
	}
	return nil
}

func (u *streamUpload) eachPart(source io.Reader, emit func(number int, content []byte) error) error {
	for number := 1; ; number++ {
		var content bytes.Buffer
		count, err := io.CopyN(io.MultiWriter(&content, u.hash), source, u.target.PartBytes)
		if err != nil && !errors.Is(err, io.EOF) {
			return fmt.Errorf("read object part %d: %w", number, err)
		}
		u.size += count
		if u.size > u.target.MaximumBytes {
			return microvm.Errorf(microvm.CodeObjectTooLarge, operationUpload, "the output exceeds the limit of %d bytes", u.target.MaximumBytes)
		}
		if count > 0 || number == 1 {
			if err := emit(number, content.Bytes()); err != nil {
				return err
			}
		}
		if err != nil {
			return nil
		}
	}
}

func (u *streamUpload) put(ctx context.Context, number int, content []byte) (string, error) {
	etag, err := Retry(ctx, func() (string, error) {
		partURL, err := u.target.PartURL(ctx, number)
		if err != nil {
			return "", fmt.Errorf("request the upload URL: %w", err)
		}
		return u.streams.putPart(ctx, partURL, content)
	})
	if err != nil {
		return "", fmt.Errorf("upload object part %d: %w", number, err)
	}
	return etag, nil
}

func (s *Streams) Put(ctx context.Context, rawURL, contentType string, content []byte) error {
	_, err := s.put(ctx, rawURL, content, http.Header{headerContentType: {contentType}})
	return err
}

func (s *Streams) put(ctx context.Context, rawURL string, content []byte, header http.Header) (string, error) {
	response, err := s.do(ctx, http.MethodPut, rawURL, bytes.NewReader(content), header)
	if err != nil {
		return "", err
	}
	etag := response.Header.Get(headerETag)
	if err := discard(response); err != nil {
		return "", err
	}
	if response.StatusCode != http.StatusOK {
		return "", ClassifyStatus(response, fmt.Errorf("object store returned %s", response.Status))
	}
	return etag, nil
}

func (s *Streams) putPart(ctx context.Context, partURL string, content []byte) (string, error) {
	etag, err := s.put(ctx, partURL, content, nil)
	if err != nil {
		return "", err
	}
	if etag == "" {
		return "", errors.New("object store returned no part identity")
	}
	return etag, nil
}
