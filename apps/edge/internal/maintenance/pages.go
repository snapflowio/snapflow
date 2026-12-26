// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package maintenance

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/hashicorp/golang-lru/v2"
)

const (
	cachedDocuments = 256
	readTimeout     = 5 * time.Second
	retryDelay      = 10 * time.Second
)

type Source interface {
	MaintenanceHTML(ctx context.Context, serviceID uuid.UUID) (string, error)
}

type Pages struct {
	source    Source
	logger    *slog.Logger
	documents *lru.Cache[documentKey, *document]
}

type documentKey struct {
	serviceID uuid.UUID
	digest    string
}

type document struct {
	turn    chan struct{}
	html    string
	current bool
	retryAt time.Time
}

func New(source Source) (*Pages, error) {
	if source == nil {
		return nil, errors.New("maintenance pages require a source")
	}
	documents, err := lru.New[documentKey, *document](cachedDocuments)
	if err != nil {
		return nil, fmt.Errorf("create the maintenance page cache: %w", err)
	}
	return &Pages{source: source, logger: slog.Default(), documents: documents}, nil
}

func (pages *Pages) HTML(ctx context.Context, serviceID uuid.UUID, digest string) string {
	document := pages.document(documentKey{serviceID: serviceID, digest: digest})
	select {
	case document.turn <- struct{}{}:
		defer func() { <-document.turn }()
	case <-ctx.Done():
		return ""
	}
	if document.current || time.Now().Before(document.retryAt) {
		return document.html
	}
	readContext, cancel := context.WithTimeout(ctx, readTimeout)
	defer cancel()
	html, err := pages.source.MaintenanceHTML(readContext, serviceID)
	if ctx.Err() != nil {
		return document.html
	}
	document.retryAt = time.Now().Add(retryDelay)
	if err != nil {
		pages.logger.Warn("could not read a maintenance page", "service_id", serviceID, "error", err)
		return document.html
	}
	document.html, document.current = html, digestOf(html) == digest
	return html
}

func (pages *Pages) document(key documentKey) *document {
	if known, found := pages.documents.Get(key); found {
		return known
	}
	added := &document{turn: make(chan struct{}, 1)}
	if known, found, _ := pages.documents.PeekOrAdd(key, added); found {
		return known
	}
	return added
}

func digestOf(html string) string {
	digest := sha256.Sum256([]byte(html))
	return hex.EncodeToString(digest[:])
}
