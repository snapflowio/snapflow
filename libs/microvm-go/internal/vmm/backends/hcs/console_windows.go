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
//
// Adapted from isolagent (https://github.com/kipinasoftware/isolagent),
// commit 95d6daca64d1199485b484bf447f733bf226322f, src/internal/vm/vm_windows.go,
// licensed under the Apache License, Version 2.0. Modified by Snapflow.

//go:build windows

package hcs

import (
	"errors"
	"fmt"
	"io"
	"net"
	"os"
	"sync"
	"time"

	"github.com/Microsoft/go-winio"
	"github.com/Microsoft/go-winio/pkg/guid"
)

const (
	consolePipePrefix   = `\\.\pipe\snapflow-console-`
	consoleDrainTimeout = time.Second
)

type console struct {
	path       string
	listener   net.Listener
	finished   chan struct{}
	err        error
	guard      sync.Mutex
	connection net.Conn
	closed     bool
}

func listenConsole(id guid.GUID, output io.Writer) (*console, error) {
	access, err := consoleAccess(id)
	if err != nil {
		return nil, err
	}
	path := consolePipePrefix + id.String()
	listener, err := winio.ListenPipe(path, &winio.PipeConfig{SecurityDescriptor: access})
	if err != nil {
		return nil, fmt.Errorf("listen on the console pipe: %w", err)
	}
	pipe := &console{path: path, listener: listener, finished: make(chan struct{})}
	go pipe.stream(output)
	return pipe, nil
}

func (c *console) stream(output io.Writer) {
	defer close(c.finished)
	connection, err := c.listener.Accept()
	if err != nil {
		if !errors.Is(err, net.ErrClosed) {
			c.err = fmt.Errorf("accept the console connection: %w", err)
		}
		return
	}
	if !c.adopt(connection) {
		c.err = connection.Close()
		return
	}
	if _, err := io.Copy(output, connection); err != nil && !errors.Is(err, os.ErrClosed) {
		c.err = fmt.Errorf("stream the console: %w", err)
	}
}

func (c *console) adopt(connection net.Conn) bool {
	c.guard.Lock()
	defer c.guard.Unlock()
	if c.closed {
		return false
	}
	c.connection = connection
	return true
}

func (c *console) close() error {
	listenerErr := c.listener.Close()
	drained := time.NewTimer(consoleDrainTimeout)
	defer drained.Stop()
	select {
	case <-c.finished:
	case <-drained.C:
	}
	connectionErr := c.disconnect()
	<-c.finished
	return errors.Join(listenerErr, connectionErr, c.err)
}

func (c *console) disconnect() error {
	c.guard.Lock()
	defer c.guard.Unlock()
	c.closed = true
	if c.connection == nil {
		return nil
	}
	return c.connection.Close()
}
