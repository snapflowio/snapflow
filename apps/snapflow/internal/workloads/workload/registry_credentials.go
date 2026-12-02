// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package workload

import (
	"context"
	"errors"
	"sync"

	"github.com/google/go-containerregistry/pkg/authn"
	machinev1alpha1 "github.com/snapflowio/snapflow/libs/machine-proto/gen/go/machine/v1alpha1"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"
)

type registryCredentialsKey struct{}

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

func (c *registryCredential) rotate(registry *machinev1alpha1.Registry) {
	if registry.GetUsername() == "" || registry.GetPassword() == "" {
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	c.config = authn.AuthConfig{Username: registry.GetUsername(), Password: registry.GetPassword()}
}

type RegistryCredentials struct {
	byField    map[protoreflect.Name]*registryCredential
	byIdentity map[registryIdentity]*registryCredential
}

func TrackRegistryCredentials(ctx context.Context, payload proto.Message) (context.Context, *RegistryCredentials) {
	credentials := &RegistryCredentials{
		byField:    make(map[protoreflect.Name]*registryCredential),
		byIdentity: make(map[registryIdentity]*registryCredential),
	}
	for name, registry := range registrySlots(payload) {
		if registry.GetUsername() == "" || registry.GetPassword() == "" {
			continue
		}
		identity := identityOf(registry)
		credential, found := credentials.byIdentity[identity]
		if !found {
			credential = &registryCredential{config: authn.AuthConfig{Username: registry.GetUsername(), Password: registry.GetPassword()}}
			credentials.byIdentity[identity] = credential
		}
		credentials.byField[name] = credential
	}
	return context.WithValue(ctx, registryCredentialsKey{}, credentials), credentials
}

func (c *RegistryCredentials) Rotate(payload string, message proto.Message) error {
	if err := decodeChecked(payload, message, validateRegistrySlots); err != nil {
		return err
	}
	for name, registry := range registrySlots(message) {
		if credential, found := c.byField[name]; found {
			credential.rotate(registry)
		}
	}
	return nil
}

func validateRegistrySlots(message proto.Message) error {
	var errs []error
	for _, registry := range registrySlots(message) {
		errs = append(errs, validate(registry))
	}
	return errors.Join(errs...)
}

func RegistryAuthenticator(ctx context.Context, registry *machinev1alpha1.Registry) authn.Authenticator {
	credentials, found := ctx.Value(registryCredentialsKey{}).(*RegistryCredentials)
	if !found || registry == nil {
		return nil
	}
	if credential, tracked := credentials.byIdentity[identityOf(registry)]; tracked {
		return credential
	}
	return nil
}

func identityOf(registry *machinev1alpha1.Registry) registryIdentity {
	return registryIdentity{url: registry.GetUrl(), username: registry.GetUsername(), password: registry.GetPassword()}
}

func registrySlots(payload proto.Message) map[protoreflect.Name]*machinev1alpha1.Registry {
	registryName := (&machinev1alpha1.Registry{}).ProtoReflect().Descriptor().FullName()
	slots := make(map[protoreflect.Name]*machinev1alpha1.Registry)
	payload.ProtoReflect().Range(func(field protoreflect.FieldDescriptor, value protoreflect.Value) bool {
		if field.IsList() || field.IsMap() || field.Kind() != protoreflect.MessageKind || field.Message().FullName() != registryName {
			return true
		}
		if registry, ok := value.Message().Interface().(*machinev1alpha1.Registry); ok {
			slots[field.Name()] = registry
		}
		return true
	})
	return slots
}
