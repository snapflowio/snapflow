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

package streamio

import (
	"errors"
	"io"
)

const proxyDirections = 2

func WriteAll(writer io.Writer, payload []byte) error {
	for len(payload) > 0 {
		written, err := writer.Write(payload)
		if err != nil {
			return err
		}
		if written == 0 {
			return io.ErrShortWrite
		}
		payload = payload[written:]
	}
	return nil
}

func ProxyBidirectional(left, right io.ReadWriteCloser) error {
	results := make(chan error, proxyDirections)
	copyOneWay := func(destination io.WriteCloser, source io.Reader) {
		_, copyErr := io.Copy(destination, source)
		results <- errors.Join(copyErr, CloseWrite(destination))
	}
	go copyOneWay(left, right)
	go copyOneWay(right, left)
	first := <-results
	var forcedCloseErr error
	if first != nil {
		forcedCloseErr = errors.Join(left.Close(), right.Close())
	}
	return errors.Join(forcedCloseErr, first, <-results)
}

func CloseWrite(destination io.Closer) error {
	if closer, ok := destination.(interface{ CloseWrite() error }); ok {
		return closer.CloseWrite()
	}
	return destination.Close()
}
