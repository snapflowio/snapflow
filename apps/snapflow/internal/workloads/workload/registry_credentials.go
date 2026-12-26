// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package workload

import (
	"context"
	"sync"

	"github.com/google/go-containerregistry/pkg/authn"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type registryCredentialsKey struct{}

type registrySlot int

const (
	registrySlotTarget registrySlot = iota
	registrySlotMirror
	registrySlotSource
	registrySlotDestination
)

type registryIdentity struct {
	url      string
	username string
	password string
}

type registryCredential struct {
	mu     sync.RWMutex
	config authn.AuthConfig
}

func (c *registryCredential) Authorization() (*authn.AuthConfig, error) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	config := c.config
	return &config, nil
}

func (c *registryCredential) rotate(identity registryIdentity) {
	if identity.username == "" || identity.password == "" {
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	c.config = authn.AuthConfig{Username: identity.username, Password: identity.password}
}

type RegistryCredentials struct {
	bySlot     map[registrySlot]*registryCredential
	byIdentity map[registryIdentity]*registryCredential
}

func TrackRegistryCredentials(ctx context.Context, payload *apiclient.JobPayload) (context.Context, *RegistryCredentials) {
	credentials := &RegistryCredentials{
		bySlot:     make(map[registrySlot]*registryCredential),
		byIdentity: make(map[registryIdentity]*registryCredential),
	}
	for slot, registry := range registrySlots(payload) {
		identity := identityOf(registry)
		if identity.username == "" || identity.password == "" {
			continue
		}
		credential, found := credentials.byIdentity[identity]
		if !found {
			credential = &registryCredential{config: authn.AuthConfig{Username: identity.username, Password: identity.password}}
			credentials.byIdentity[identity] = credential
		}
		credentials.bySlot[slot] = credential
	}
	return context.WithValue(ctx, registryCredentialsKey{}, credentials), credentials
}

func (c *RegistryCredentials) Rotate(registries *apiclient.JobRegistries) {
	for slot, registry := range rotatedSlots(registries) {
		if credential, found := c.bySlot[slot]; found {
			credential.rotate(identityOf(registry))
		}
	}
}

func RegistryAuthenticator(ctx context.Context, registry *apiclient.Registry) authn.Authenticator {
	credentials, found := ctx.Value(registryCredentialsKey{}).(*RegistryCredentials)
	if !found || registry == nil {
		return nil
	}
	if credential, tracked := credentials.byIdentity[identityOf(registry)]; tracked {
		return credential
	}
	return nil
}

func identityOf(registry *apiclient.Registry) registryIdentity {
	identity := registryIdentity{url: registry.Url}
	if registry.Username != nil {
		identity.username = *registry.Username
	}
	if registry.Password != nil {
		identity.password = *registry.Password
	}
	return identity
}

func rotatedSlots(registries *apiclient.JobRegistries) map[registrySlot]*apiclient.Registry {
	slots := make(map[registrySlot]*apiclient.Registry)
	if registries == nil {
		return slots
	}
	for slot, registry := range map[registrySlot]*apiclient.Registry{
		registrySlotTarget: registries.Target, registrySlotMirror: registries.Mirror,
		registrySlotSource: registries.Source, registrySlotDestination: registries.Destination,
	} {
		if registry != nil {
			slots[slot] = registry
		}
	}
	return slots
}

func registrySlots(payload *apiclient.JobPayload) map[registrySlot]*apiclient.Registry {
	slots := make(map[registrySlot]*apiclient.Registry)
	switch {
	case payload == nil:
	case payload.CreateWorkloadBackup != nil:
		slots[registrySlotTarget] = &payload.CreateWorkloadBackup.Registry
	case payload.BuildImage != nil:
		slots[registrySlotMirror] = &payload.BuildImage.MirrorRegistry
		if payload.BuildImage.Registry != nil {
			slots[registrySlotTarget] = payload.BuildImage.Registry
		}
	case payload.PrepareCompose != nil:
		slots[registrySlotTarget] = &payload.PrepareCompose.Registry
		slots[registrySlotMirror] = &payload.PrepareCompose.MirrorRegistry
	case payload.PublishSnapshot != nil:
		slots[registrySlotDestination] = &payload.PublishSnapshot.DestinationRegistry
		if payload.PublishSnapshot.SourceRegistry != nil {
			slots[registrySlotSource] = payload.PublishSnapshot.SourceRegistry
		}
	case payload.SnapshotWorkload != nil:
		slots[registrySlotTarget] = &payload.SnapshotWorkload.Registry
	}
	return slots
}
