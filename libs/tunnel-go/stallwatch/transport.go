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

package stallwatch

import (
	"io"
	"net"
	"net/http"
	"time"
)

const (
	DialTimeout         = 30 * time.Second
	dialKeepAlive       = 30 * time.Second
	tlsHandshakeTimeout = 10 * time.Second
)

type transport struct {
	base   http.RoundTripper
	window time.Duration
}

func Dialer() *net.Dialer {
	return &net.Dialer{Timeout: DialTimeout, KeepAlive: dialKeepAlive}
}

func DefaultTransport() *http.Transport {
	if base, ok := http.DefaultTransport.(*http.Transport); ok {
		return base.Clone()
	}
	return &http.Transport{Proxy: http.ProxyFromEnvironment, DialContext: Dialer().DialContext}
}

func Transport(base *http.Transport) http.RoundTripper {
	return watchTransport(base, Window)
}

func watchTransport(base *http.Transport, window time.Duration) http.RoundTripper {
	if base.DialContext == nil {
		base.DialContext = Dialer().DialContext
	}
	if base.TLSHandshakeTimeout <= 0 {
		base.TLSHandshakeTimeout = tlsHandshakeTimeout
	}
	if base.ResponseHeaderTimeout <= 0 {
		base.ResponseHeaderTimeout = window
	}
	return transport{base: base, window: window}
}

func (t transport) RoundTrip(request *http.Request) (*http.Response, error) {
	ctx, watchdog := Watch(request.Context(), t.window)
	outgoing := request.WithContext(ctx)
	if request.Body != nil && request.Body != http.NoBody {
		outgoing.Body = watchedBody{reader: watchdog.Reader(request.Body), body: request.Body}
	}
	if request.GetBody != nil {
		outgoing.GetBody = func() (io.ReadCloser, error) {
			body, err := request.GetBody()
			if err != nil || body == http.NoBody {
				return body, err
			}
			return watchedBody{reader: watchdog.Reader(body), body: body}, nil
		}
	}
	response, err := t.base.RoundTrip(outgoing)
	if err != nil {
		err = watchdog.Err(err)
		watchdog.Stop()
		return nil, err
	}
	response.Body = watchedBody{reader: watchdog.Reader(response.Body), body: response.Body, watchdog: watchdog}
	return response, nil
}

type watchedBody struct {
	reader   io.Reader
	body     io.ReadCloser
	watchdog *Watchdog
}

func (b watchedBody) Read(buffer []byte) (int, error) {
	return b.reader.Read(buffer)
}

func (b watchedBody) Close() error {
	err := b.body.Close()
	if b.watchdog != nil {
		b.watchdog.Stop()
	}
	return err
}
