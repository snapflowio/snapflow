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
	"context"
	"errors"
	"io"

	s3types "github.com/aws/aws-sdk-go-v2/service/s3/types"
	"github.com/snapflowio/microvm-go"
	"golang.org/x/sync/errgroup"
)

func (u Uploader) Stream(
	ctx context.Context,
	target UploadTarget,
	maximumBytes int64,
	spoolDirectory string,
	source microvm.StreamSource,
) error {
	object, err := u.open(target)
	if err != nil {
		return err
	}
	partSize, err := target.partSize(maximumBytes, minimumStreamPartSizeBytes)
	if err != nil {
		return err
	}
	return consume(ctx, source, func(ctx context.Context, content io.Reader) (returnErr error) {
		parts := &streamParts{object: object, content: content, directory: spoolDirectory, partSize: partSize}
		defer func() {
			returnErr = errors.Join(returnErr, parts.release())
		}()
		first, err := parts.spool()
		if err != nil {
			return err
		}
		ended, err := first.fill(content)
		if err != nil {
			return err
		}
		if ended {
			return object.put(ctx, first.body(), first.count)
		}
		return object.multipart(ctx, func(ctx context.Context, uploadID *string) ([]s3types.CompletedPart, error) {
			return parts.upload(ctx, uploadID, first)
		})
	})
}

type streamParts struct {
	object    objectUpload
	content   io.Reader
	directory string
	partSize  int64
	spools    []*partSpool
}

func (parts *streamParts) spool() (*partSpool, error) {
	spool, err := newPartSpool(parts.directory, parts.partSize)
	if err != nil {
		return nil, err
	}
	parts.spools = append(parts.spools, spool)
	return spool, nil
}

func (parts *streamParts) release() error {
	var releaseErrors []error
	for _, spool := range parts.spools {
		releaseErrors = append(releaseErrors, spool.release())
	}
	return errors.Join(releaseErrors...)
}

func (parts *streamParts) upload(ctx context.Context, uploadID *string, first *partSpool) ([]s3types.CompletedPart, error) {
	idle := make(chan *partSpool, streamPartsInFlight+1)
	for range streamPartsInFlight {
		spool, err := parts.spool()
		if err != nil {
			return nil, err
		}
		idle <- spool
	}
	group, groupCtx := errgroup.WithContext(ctx)
	var completed []*s3types.CompletedPart
	send := func(spool *partSpool) {
		part := new(s3types.CompletedPart)
		completed = append(completed, part)
		number := int32(len(completed))
		group.Go(func() error {
			uploaded, err := parts.object.part(groupCtx, uploadID, number, spool.body(), spool.count)
			*part = uploaded
			idle <- spool
			return err
		})
	}
	send(first)
	readErr := parts.each(groupCtx, idle, send)
	if err := group.Wait(); err != nil {
		return nil, err
	}
	if readErr != nil {
		return nil, readErr
	}
	uploaded := make([]s3types.CompletedPart, len(completed))
	for index, part := range completed {
		uploaded[index] = *part
	}
	return uploaded, nil
}

func (parts *streamParts) each(ctx context.Context, idle <-chan *partSpool, send func(*partSpool)) error {
	for {
		var spool *partSpool
		select {
		case <-ctx.Done():
			return context.Cause(ctx)
		case spool = <-idle:
		}
		ended, err := spool.fill(parts.content)
		if err != nil {
			return err
		}
		if spool.count > 0 {
			send(spool)
		}
		if ended {
			return nil
		}
	}
}
