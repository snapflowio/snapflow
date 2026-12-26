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

//go:build windows

package hcsvmm

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
)

type channel struct {
	requestReader  *os.File
	requestWriter  *os.File
	responseReader *os.File
	responseWriter *os.File
}

func openChannel() (*channel, error) {
	opened := &channel{}
	var err error
	if opened.requestReader, opened.requestWriter, err = os.Pipe(); err != nil {
		return nil, fmt.Errorf("open the %s request pipe: %w", hostName, err)
	}
	if opened.responseReader, opened.responseWriter, err = os.Pipe(); err != nil {
		return nil, errors.Join(fmt.Errorf("open the %s response pipe: %w", hostName, err), opened.requestReader.Close(), opened.requestWriter.Close())
	}
	return opened, nil
}

func (c *channel) exchange(ctx context.Context, encoded []byte) error {
	if err := errors.Join(c.requestReader.Close(), c.responseWriter.Close()); err != nil {
		return fmt.Errorf("release the %s pipes: %w", hostName, err)
	}
	outcome := make(chan error, 1)
	go func() { outcome <- c.converse(encoded) }()
	select {
	case err := <-outcome:
		return err
	case <-ctx.Done():
		return fmt.Errorf("start %s: %w", hostName, context.Cause(ctx))
	}
}

func (c *channel) converse(encoded []byte) error {
	_, writeErr := c.requestWriter.Write(encoded)
	if err := errors.Join(writeErr, c.requestWriter.Close()); err != nil {
		return fmt.Errorf("send the %s request: %w", hostName, err)
	}
	var answer response
	if err := json.NewDecoder(c.responseReader).Decode(&answer); err != nil {
		return fmt.Errorf("read the %s response: %w", hostName, err)
	}
	if answer.Error != "" {
		return errors.New(answer.Error)
	}
	return nil
}

func (c *channel) close() error {
	var failures []error
	for _, file := range []*os.File{c.requestReader, c.requestWriter, c.responseReader, c.responseWriter} {
		if err := file.Close(); err != nil && !errors.Is(err, os.ErrClosed) {
			failures = append(failures, err)
		}
	}
	return errors.Join(failures...)
}
