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

package images

import (
	"context"
	"errors"
	"fmt"
	"net/netip"

	v1 "github.com/google/go-containerregistry/pkg/v1"
	"github.com/google/go-containerregistry/pkg/v1/remote"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/images/ociregistry"
)

func (s *Store) Push(ctx context.Context, image v1.Image, imageRef string, registry *microvm.Registry) error {
	ref, err := ociregistry.ParseRegistryReference(imageRef, registry)
	if err != nil {
		return fmt.Errorf("parse push image reference: %w", err)
	}
	transport := s.guard.Transport()
	if err := s.pushBlobsDirect(ctx, image, ref, registry, transport); err != nil && !errors.Is(err, ociregistry.ErrDirectBlobUnavailable) {
		return fmt.Errorf("push image %s content: %w", imageRef, err)
	}
	options := []remote.Option{remote.WithContext(ctx), remote.WithTransport(transport), ociregistry.RegistryAuth(registry)}
	if err := remote.Write(ref, image, options...); err != nil {
		return fmt.Errorf("push image %s: %w", imageRef, err)
	}
	return nil
}

func (s *Store) DenyRegistryAddresses(addresses []netip.Addr) {
	s.guard.Deny(addresses)
}
