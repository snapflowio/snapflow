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
	"io"
	"net/http"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/tunnel-go/stallwatch"
)

const maximumDrainedResponseBytes = 64 * 1024

type Streams struct {
	policy  Policy
	trusted *http.Client
	public  *http.Client
}

func NewStreams(policy Policy) *Streams {
	guarded := stallwatch.DefaultTransport()
	guarded.Proxy = nil
	guarded.DialContext = dialPublic
	public := NewClient()
	public.Transport = stallwatch.Transport(guarded)
	return &Streams{policy: policy, trusted: NewClient(), public: public}
}

func (s *Streams) do(ctx context.Context, method, rawURL string, body io.Reader, header http.Header) (*http.Response, error) {
	target, err := s.policy.Parse(rawURL)
	if err != nil {
		return nil, fmt.Errorf("object URL: %w", err)
	}
	request, err := http.NewRequestWithContext(ctx, method, target.String(), body)
	if err != nil {
		return nil, fmt.Errorf("create object request: %w", withoutURL(err))
	}
	for name, values := range header {
		request.Header[name] = values
	}
	client := s.public
	if s.policy.Trusts(target) {
		client = s.trusted
	}
	return Send(client, request)
}

func discard(response *http.Response) error {
	_, copyErr := io.Copy(io.Discard, io.LimitReader(response.Body, maximumDrainedResponseBytes))
	return errors.Join(copyErr, fileio.Close(response.Body, "object response"))
}
