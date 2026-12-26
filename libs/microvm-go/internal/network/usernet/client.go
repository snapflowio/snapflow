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

package usernet

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"

	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

const (
	controlServer          = "http://localhost"
	maximumFailureBytes    = 4096
	contentTypeHeader      = "Content-Type"
	contentTypeApplication = "application/json"
)

type Client struct {
	streams string
	http    *http.Client
}

type stream struct {
	halfCloser
	reader *bufio.Reader
}

func NewClient(sockets Sockets) *Client {
	return &Client{
		streams: sockets.Streams,
		http:    &http.Client{Transport: vmsocket.HTTPTransport(vmsocket.DialUnix(sockets.Control))},
	}
}

func (c *Client) Ready(ctx context.Context) error {
	return c.call(ctx, http.MethodGet, readyRoute, nil, nil)
}

func (c *Client) LimitUpload(ctx context.Context, upload Shape) error {
	return c.call(ctx, http.MethodPut, machineRoute, upload, nil)
}

func (c *Client) Configure(ctx context.Context, request SandboxRequest) error {
	return c.call(ctx, http.MethodPut, sandboxPath(request.Name), request, nil)
}

func (c *Client) Remove(ctx context.Context, name string) error {
	return c.call(ctx, http.MethodDelete, sandboxPath(name), nil, nil)
}

func (c *Client) AllowResolved(ctx context.Context, name string, entries []netpolicy.ResolvedAddress) error {
	return c.call(ctx, http.MethodPost, sandboxPath(name)+resolvedSuffix, entries, nil)
}

func (c *Client) Read(ctx context.Context, name string) (Reading, error) {
	var reading Reading
	return reading, c.call(ctx, http.MethodGet, sandboxPath(name)+readingSuffix, nil, &reading)
}

func (c *Client) DialGuest(ctx context.Context, name, network string, port uint16) (net.Conn, error) {
	return openStream(ctx, c.streams, streamRequest{Sandbox: name, Dial: &dialRequest{Network: network, Port: port}})
}

func AttachLink(ctx context.Context, streams, name string) (net.Conn, error) {
	return openStream(ctx, streams, streamRequest{Sandbox: name})
}

func openStream(ctx context.Context, socket string, request streamRequest) (_ net.Conn, returnErr error) {
	dialed, err := (&net.Dialer{}).DialContext(ctx, unixNetwork, socket)
	if err != nil {
		return nil, fmt.Errorf("dial the network process: %w", err)
	}
	connection, err := requireHalfCloser(dialed)
	if err != nil {
		return nil, err
	}
	interrupted := make(chan error, 1)
	stop := context.AfterFunc(ctx, func() { interrupted <- closeIgnoringClosed(connection) })
	defer func() {
		if !stop() {
			returnErr = errors.Join(returnErr, context.Cause(ctx), <-interrupted)
		} else if returnErr != nil {
			returnErr = errors.Join(returnErr, closeIgnoringClosed(connection))
		}
	}()
	if err := writeLine(connection, request); err != nil {
		return nil, err
	}
	opened := stream{halfCloser: connection, reader: bufio.NewReader(connection)}
	var response streamResponse
	if err := readLine(opened.reader, &response); err != nil {
		return nil, err
	}
	if response.Error != "" {
		return nil, fmt.Errorf("open a sandbox stream: %s", response.Error)
	}
	return opened, nil
}

func (s stream) Read(target []byte) (int, error) {
	return s.reader.Read(target)
}

func sandboxPath(name string) string {
	return sandboxRoute + url.PathEscape(name)
}

func (c *Client) call(ctx context.Context, method, route string, body, result any) (returnErr error) {
	encoded, err := json.Marshal(body)
	if err != nil {
		return fmt.Errorf("encode a network request: %w", err)
	}
	outgoing, err := http.NewRequestWithContext(ctx, method, controlServer+route, bytes.NewReader(encoded))
	if err != nil {
		return err
	}
	outgoing.Header.Set(contentTypeHeader, contentTypeApplication)
	incoming, err := c.http.Do(outgoing)
	if err != nil {
		return fmt.Errorf("call the network process: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, incoming.Body.Close()) }()
	if incoming.StatusCode == http.StatusNotFound {
		return ErrSandboxUnknown
	}
	if incoming.StatusCode >= http.StatusMultipleChoices {
		detail, readErr := io.ReadAll(io.LimitReader(incoming.Body, maximumFailureBytes))
		return errors.Join(fmt.Errorf("the network process answered %s: %s", incoming.Status, bytes.TrimSpace(detail)), readErr)
	}
	if result == nil {
		return nil
	}
	if err := json.NewDecoder(incoming.Body).Decode(result); err != nil {
		return fmt.Errorf("decode a network answer: %w", err)
	}
	return nil
}
