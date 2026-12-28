// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package access

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/MicahParks/keyfunc/v3"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/time/rate"
)

const (
	clockSkewLeeway        = 30 * time.Second
	keySetRefreshInterval  = 10 * time.Minute
	unknownKeyRefreshEvery = 5 * time.Second
	unknownKeyWaitMaximum  = 30 * time.Second
	keySetRequestTimeout   = 20 * time.Second
)

type Verifier struct {
	keys jwt.Keyfunc
}

func NewVerifier(ctx context.Context, jwksURL string, logger *slog.Logger) (*Verifier, error) {
	keys, err := keyfunc.NewDefaultOverrideCtx(ctx, []string{jwksURL}, keyfunc.Override{
		Client:            newKeySetClient(),
		HTTPTimeout:       keySetRequestTimeout,
		RateLimitWaitMax:  unknownKeyWaitMaximum,
		RefreshInterval:   keySetRefreshInterval,
		RefreshUnknownKID: rate.NewLimiter(rate.Every(unknownKeyRefreshEvery), 1),
		RefreshErrorHandlerFunc: func(url string) func(context.Context, error) {
			return func(ctx context.Context, err error) {
				logger.WarnContext(ctx, "Failed to refresh registry token keys", "url", url, "error", err)
			}
		},
	})
	if err != nil {
		return nil, fmt.Errorf("load registry token keys: %w", err)
	}
	return &Verifier{keys: keys.Keyfunc}, nil
}

func (verifier *Verifier) verify(token string) (*tokenClaims, error) {
	claims := &tokenClaims{}
	parsed, err := jwt.ParseWithClaims(
		token,
		claims,
		verifier.keys,
		jwt.WithValidMethods([]string{tokenAlgorithm}),
		jwt.WithIssuer(tokenIssuer),
		jwt.WithAudience(tokenAudience),
		jwt.WithExpirationRequired(),
		jwt.WithIssuedAt(),
		jwt.WithLeeway(clockSkewLeeway),
	)
	if err != nil {
		return nil, errors.Join(ErrInvalidToken, err)
	}
	if !parsed.Valid {
		return nil, ErrInvalidToken
	}
	if claims.Subject == "" {
		return nil, ErrSubjectRequired
	}
	if claims.ID == "" {
		return nil, ErrTokenIDRequired
	}
	return claims, nil
}
