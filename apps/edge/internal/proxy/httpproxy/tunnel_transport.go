// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpproxy

import (
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"net/netip"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/edge/internal/proxy"
	"github.com/snapflowio/edge/internal/routes"
	"github.com/snapflowio/edge/internal/traffic"
	"github.com/snapflowio/edge/internal/web"
	"github.com/snapflowio/tunnel-go/protocol"
	"github.com/snapflowio/tunnel-go/transport"
)

const (
	maximumUpstreamHeaderBytes = 64 << 10
	h2cReadIdleTimeout         = 30 * time.Second
	h2cPingTimeout             = 10 * time.Second
	singleAttempt              = 1
)

type tunnelTransport struct {
	route              routes.HTTP
	routes             []routes.HTTP
	requiredBackend    uuid.UUID
	hasRequiredBackend bool
	tried              map[uuid.UUID]struct{}
	source             netip.AddrPort
	streams            backendStreams
	meter              proxy.Meter
	counter            *traffic.Counter
}

func (roundTripper *tunnelTransport) RoundTrip(
	request *http.Request,
) (*http.Response, error) {
	candidate := request
	var resultErr error
	for attempt := range roundTripper.attempts(request) {
		if attempt > 0 {
			if !roundTripper.selectUntriedBackend() {
				break
			}
			retry, err := cloneForRetry(request)
			if err != nil {
				return nil, errors.Join(resultErr, err)
			}
			candidate = retry
		}
		response, err := roundTripper.roundTripOnce(candidate)
		if err == nil {
			return response, nil
		}
		resultErr = errors.Join(resultErr, err)
	}
	return nil, resultErr
}

func (roundTripper *tunnelTransport) attempts(request *http.Request) int {
	if roundTripper.route.Policy.Streaming ||
		web.IsWebSocketUpgrade(request) ||
		!retryableRequest(request) {
		return singleAttempt
	}
	return roundTripper.route.Policy.Retries + singleAttempt
}

func (roundTripper *tunnelTransport) selectUntriedBackend() bool {
	next, found := selectHTTPBackend(
		roundTripper.routes,
		roundTripper.requiredBackend,
		roundTripper.hasRequiredBackend,
		roundTripper.tried,
		roundTripper.streams,
	)
	if !found {
		return false
	}
	roundTripper.route = next
	roundTripper.counter.Close()
	roundTripper.counter = roundTripper.meter.OpenCounter(next.BackendID)
	return true
}

func cloneForRetry(request *http.Request) (*http.Request, error) {
	retry := request.Clone(request.Context())
	if request.Body != nil && request.GetBody != nil {
		body, err := request.GetBody()
		if err != nil {
			return nil, err
		}
		retry.Body = body
	}
	return retry, nil
}

func (roundTripper *tunnelTransport) SelectedRoute() routes.HTTP {
	return roundTripper.route
}

func (roundTripper *tunnelTransport) servedCounter() *traffic.Counter {
	return roundTripper.counter
}

func (roundTripper *tunnelTransport) finish() {
	roundTripper.counter.AddConnection()
	roundTripper.counter.Close()
}

func (roundTripper *tunnelTransport) meteredRequest(request *http.Request) *http.Request {
	if request.Body == nil || request.Body == http.NoBody {
		return request
	}
	metered := *request
	metered.Body = &countingReadCloser{ReadCloser: request.Body, counter: roundTripper.counter}
	return &metered
}

func (roundTripper *tunnelTransport) roundTripOnce(
	request *http.Request,
) (*http.Response, error) {
	connection, err := roundTripper.connect(request)
	if err != nil {
		return nil, err
	}
	response, err := roundTripper.send(request, connection)
	if err != nil {
		return nil, errors.Join(err, connection.Close())
	}
	return response, nil
}

func (roundTripper *tunnelTransport) send(
	request *http.Request,
	connection net.Conn,
) (*http.Response, error) {
	request = withInformationalHeaderFilter(roundTripper.meteredRequest(request), roundTripper.route)
	upstream := &http.Transport{
		DialContext: func(context.Context, string, string) (net.Conn, error) {
			return connection, nil
		},
		DisableKeepAlives:      true,
		MaxResponseHeaderBytes: maximumUpstreamHeaderBytes,
		ResponseHeaderTimeout:  roundTripper.route.Policy.ReadTimeout,
	}
	if roundTripper.route.Policy.UpstreamProtocol != routes.HTTPUpstreamH2C {
		return upstream.RoundTrip(request)
	}
	var protocols http.Protocols
	protocols.SetUnencryptedHTTP2(true)
	upstream.Protocols = &protocols
	upstream.DisableKeepAlives = false
	upstream.HTTP2 = &http.HTTP2Config{
		SendPingTimeout:  h2cReadIdleTimeout,
		PingTimeout:      h2cPingTimeout,
		WriteByteTimeout: roundTripper.route.Policy.SendTimeout,
	}
	response, err := upstream.RoundTrip(request)
	if err != nil {
		upstream.CloseIdleConnections()
		return nil, err
	}
	response.Body = &callbackOnCloseBody{
		ReadCloser: response.Body,
		callback:   upstream.CloseIdleConnections,
	}
	return response, nil
}

func (roundTripper *tunnelTransport) connect(request *http.Request) (net.Conn, error) {
	var resultErr error
	for {
		stream, err := roundTripper.streams.OpenStream(
			request.Context(),
			roundTripper.route.Base,
			protocol.ProtocolHTTP,
			roundTripper.source,
		)
		roundTripper.tried[roundTripper.route.BackendID] = struct{}{}
		if err == nil {
			return roundTripper.guardConnection(stream, web.IsUpgrade(request)), nil
		}
		resultErr = errors.Join(resultErr, err)
		if request.Context().Err() != nil || !roundTripper.selectUntriedBackend() {
			return nil, resultErr
		}
	}
}

func (roundTripper *tunnelTransport) guardConnection(stream transport.Stream, upgrade bool) net.Conn {
	var connection net.Conn = &tunnelStreamConnection{Stream: stream}
	if roundTripper.route.Policy.SendTimeout > 0 {
		connection = &writeTimeoutConnection{
			Conn:    connection,
			timeout: roundTripper.route.Policy.SendTimeout,
		}
	}
	if upgrade {
		return idleDeadlineConn{Conn: connection}
	}
	return connection
}

func retryableRequest(request *http.Request) bool {
	if request == nil ||
		(request.Body != nil && request.GetBody == nil) {
		return false
	}
	switch request.Method {
	case http.MethodGet,
		http.MethodHead,
		http.MethodOptions,
		http.MethodTrace,
		http.MethodPut,
		http.MethodDelete:
		return true
	default:
		return false
	}
}

type callbackOnCloseBody struct {
	io.ReadCloser
	callback func()
	once     sync.Once
}

func (body *callbackOnCloseBody) Close() error {
	err := body.ReadCloser.Close()
	body.once.Do(body.callback)
	return err
}
