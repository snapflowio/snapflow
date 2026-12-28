// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package speedtest

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/x509"
	"encoding/pem"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	keyRefetchInterval      = 30 * time.Second
	keyFetchFailureInterval = time.Second
)

var (
	errUnknownTokenKey  = errors.New("the speedtest token key is unknown")
	errKeysUnavailable  = errors.New("the speedtest token keys are unavailable")
	errMalformedKeyPEM  = errors.New("the speedtest token key is not PEM")
	errUnexpectedKeyAlg = errors.New("the speedtest token key is not Ed25519")
)

type KeySource interface {
	SpeedtestTokenKeys(ctx context.Context) ([]apiclient.SpeedtestTokenKey, error)
}

type keyring struct {
	source    KeySource
	logger    *slog.Logger
	mutex     sync.Mutex
	keys      map[string]ed25519.PublicKey
	fetchedAt time.Time
	fetchErr  error
	refresh   chan struct{}
}

func (ring *keyring) publicKey(ctx context.Context, keyID string) (ed25519.PublicKey, error) {
	refresh, key, err := ring.lookup(ctx, keyID)
	if refresh == nil {
		return key, err
	}
	select {
	case <-refresh:
	case <-ctx.Done():
		return nil, ctx.Err()
	}
	ring.mutex.Lock()
	defer ring.mutex.Unlock()
	return ring.resolve(keyID)
}

func (ring *keyring) lookup(ctx context.Context, keyID string) (chan struct{}, ed25519.PublicKey, error) {
	ring.mutex.Lock()
	defer ring.mutex.Unlock()
	if key, found := ring.keys[keyID]; found {
		return nil, key, nil
	}
	if ring.refresh != nil {
		return ring.refresh, nil, nil
	}
	now := time.Now()
	if !ring.fetchedAt.IsZero() && now.Sub(ring.fetchedAt) < ring.refetchInterval() {
		key, err := ring.resolve(keyID)
		return nil, key, err
	}
	ring.refresh, ring.fetchedAt = make(chan struct{}), now
	go ring.fetch(context.WithoutCancel(ctx), ring.refresh)
	return ring.refresh, nil, nil
}

func (ring *keyring) refetchInterval() time.Duration {
	if ring.fetchErr != nil {
		return keyFetchFailureInterval
	}
	return keyRefetchInterval
}

func (ring *keyring) resolve(keyID string) (ed25519.PublicKey, error) {
	if key, found := ring.keys[keyID]; found {
		return key, nil
	}
	if ring.fetchErr != nil {
		return nil, ring.fetchErr
	}
	return nil, errUnknownTokenKey
}

func (ring *keyring) fetch(ctx context.Context, done chan struct{}) {
	keys, err := ring.download(ctx)
	if err != nil {
		ring.logger.Warn("speedtest token keys are unavailable", "error", err)
	}
	ring.mutex.Lock()
	if err == nil {
		ring.keys = keys
	}
	ring.fetchErr, ring.refresh = err, nil
	ring.mutex.Unlock()
	close(done)
}

func (ring *keyring) download(ctx context.Context) (map[string]ed25519.PublicKey, error) {
	published, err := ring.source.SpeedtestTokenKeys(ctx)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", errKeysUnavailable, err)
	}
	keys := make(map[string]ed25519.PublicKey, len(published))
	for _, entry := range published {
		key, err := parsePublicKey(entry.PublicKey)
		if err != nil {
			return nil, fmt.Errorf("%w: key %s: %w", errKeysUnavailable, entry.KeyId, err)
		}
		keys[entry.KeyId] = key
	}
	return keys, nil
}

func parsePublicKey(encoded string) (ed25519.PublicKey, error) {
	block, rest := pem.Decode([]byte(encoded))
	if block == nil || len(bytes.TrimSpace(rest)) > 0 {
		return nil, errMalformedKeyPEM
	}
	parsed, err := x509.ParsePKIXPublicKey(block.Bytes)
	if err != nil {
		return nil, fmt.Errorf("parse the SPKI public key: %w", err)
	}
	key, ok := parsed.(ed25519.PublicKey)
	if !ok {
		return nil, errUnexpectedKeyAlg
	}
	return key, nil
}
