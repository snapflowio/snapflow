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

package instances

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"slices"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

func (m *Manager) ServiceTarget(ctx context.Context, instanceID, serviceName string) (microvm.ProxyTarget, error) {
	guard, err := m.lifecycle.ReadLock(ctx, instanceID)
	if err != nil {
		return microvm.ProxyTarget{}, fmt.Errorf("acquire instance lifecycle read lock: %w", err)
	}
	defer guard.Release()
	metadata, err := instancestore.Read(m.paths, instanceID)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return microvm.ProxyTarget{}, microvm.Errorf(microvm.CodeNotFound, operationGuestService, "instance %s not found", instanceID)
		}
		return microvm.ProxyTarget{}, err
	}
	if strings.TrimSpace(metadata.VsockSocket) == "" {
		return microvm.ProxyTarget{}, microvm.Errorf(
			microvm.CodeUnavailable,
			operationGuestService,
			"guest service is unavailable until the microVM is running",
		)
	}
	index := slices.IndexFunc(metadata.GuestServices, func(service guest.Service) bool {
		return service.Name == serviceName
	})
	if index < 0 {
		return microvm.ProxyTarget{}, microvm.Errorf(
			microvm.CodeNotFound,
			operationGuestService,
			"guest service %q for instance %s not found",
			serviceName,
			instanceID,
		)
	}
	service := metadata.GuestServices[index]
	target, err := url.Parse("http://" + serviceName + ".guest.internal")
	if err != nil {
		return microvm.ProxyTarget{}, fmt.Errorf("parse guest service URL: %w", err)
	}
	dialContext := vmsocket.VSockEndpoint(metadata.VsockSocket, int(service.Port))
	transport := vmsocket.HTTPTransport(dialContext)
	result := microvm.ProxyTarget{
		URL:         target,
		Transport:   transport,
		DialContext: dialContext,
		Headers:     make(http.Header),
	}
	if service.Credential {
		token := metadata.GuestServiceTokens[serviceName]
		if strings.TrimSpace(token) == "" {
			return microvm.ProxyTarget{}, microvm.Errorf(
				microvm.CodeGuestCredentialUnavailable,
				operationGuestService,
				"guest service credential is unavailable",
			)
		}
		result.Credential = token
		if service.AuthHeader != "" {
			result.Headers.Set(service.AuthHeader, service.AuthorizationValue(token))
		}
	}
	return result, nil
}
