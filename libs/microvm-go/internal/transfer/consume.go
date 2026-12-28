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

	"github.com/snapflowio/microvm-go"
)

func consume(ctx context.Context, source microvm.StreamSource, read func(ctx context.Context, content io.Reader) error) error {
	streamCtx, cancel := context.WithCancel(ctx)
	defer cancel()
	reader, writer := io.Pipe()
	produced := make(chan error, 1)
	go func() {
		err := source(streamCtx, writer)
		produced <- errors.Join(err, writer.CloseWithError(err))
	}()
	readErr := read(streamCtx, reader)
	if readErr != nil {
		cancel()
	}
	closeErr := reader.CloseWithError(readErr)
	sourceErr := <-produced
	if sourceErr != nil && !errors.Is(sourceErr, context.Canceled) {
		return sourceErr
	}
	if readErr != nil && ctx.Err() == nil {
		return readErr
	}
	return errors.Join(readErr, sourceErr, closeErr)
}
