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
	"fmt"
	"net"
	"net/http"
	"net/url"

	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"github.com/snapflowio/tunnel-go/stallwatch"
)

func (policy Policy) Transport(target *url.URL) http.RoundTripper {
	dialContext := dialPublic
	if policy.Trusts(target) {
		dialContext = stallwatch.Dialer().DialContext
	}
	return stallwatch.Transport(&http.Transport{DialContext: dialContext, DisableKeepAlives: true})
}

func dialPublic(ctx context.Context, network, address string) (net.Conn, error) {
	host, port, err := net.SplitHostPort(address)
	if err != nil {
		return nil, fmt.Errorf("parse transfer address: %w", err)
	}
	addresses, err := net.DefaultResolver.LookupNetIP(ctx, "ip", host)
	if err != nil {
		return nil, fmt.Errorf("resolve transfer host: %w", err)
	}
	dialer := stallwatch.Dialer()
	for _, candidate := range addresses {
		if !netpolicy.PublicAddress(candidate.Unmap()) {
			continue
		}
		connection, dialErr := dialer.DialContext(ctx, network, net.JoinHostPort(candidate.String(), port))
		if dialErr == nil {
			return connection, nil
		}
		err = errors.Join(err, dialErr)
	}
	if err == nil {
		err = errors.New("host resolved only to non-public addresses")
	}
	return nil, fmt.Errorf("dial transfer host: %w", err)
}
