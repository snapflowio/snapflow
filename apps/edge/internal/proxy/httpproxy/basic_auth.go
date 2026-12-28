// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpproxy

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"net/http"
	"net/netip"
	"runtime"
	"time"

	"github.com/hashicorp/golang-lru/v2/expirable"
	"github.com/snapflowio/edge/internal/admit"
	"github.com/snapflowio/edge/internal/routes"
	"github.com/snapflowio/edge/internal/web"
	"golang.org/x/crypto/bcrypt"
)

const (
	basicAuthChallengeHeader = "WWW-Authenticate"
	basicAuthChallenge       = `Basic realm="snapflow"`
	verifiedLoginEntries     = 16_384
	verifiedLoginTTL         = 5 * time.Minute
	passwordCheckCPUDivisor  = 2
)

type loginFingerprint [sha256.Size]byte

type verifiedLogins = expirable.LRU[loginFingerprint, struct{}]

func newVerifiedLogins() *verifiedLogins {
	return expirable.NewLRU[loginFingerprint, struct{}](verifiedLoginEntries, nil, verifiedLoginTTL)
}

type passwordChecks chan struct{}

func newPasswordChecks() passwordChecks {
	return make(passwordChecks, max(runtime.GOMAXPROCS(0)/passwordCheckCPUDivisor, 1))
}

func (checks passwordChecks) matches(ctx context.Context, hash []byte, password string) (bool, error) {
	select {
	case checks <- struct{}{}:
		defer func() { <-checks }()
		return bcrypt.CompareHashAndPassword(hash, []byte(password)) == nil, nil
	case <-ctx.Done():
		return false, ctx.Err()
	}
}

func (frontend *Frontend) authenticateBasic(
	writer http.ResponseWriter,
	request *http.Request,
	route routes.HTTP,
	source netip.Addr,
) bool {
	credentials := route.Policy.BasicAuth
	if len(credentials) == 0 {
		return true
	}
	username, password, provided := request.BasicAuth()
	if !provided {
		challengeBasicAuth(writer)
		return false
	}
	credential, known := findBasicCredential(credentials, username)
	fingerprint := fingerprintLogin(credential, password)
	if known && frontend.logins.Contains(fingerprint) {
		return true
	}
	if result := frontend.admission.AllowBasicAuthAttempt(source, route.ExposureOwnerID()); result != admit.ResultAllowed {
		writeAdmissionError(writer, result)
		return false
	}
	matches, err := frontend.checks.matches(request.Context(), credential.PasswordHash, password)
	if err != nil {
		writeEdgeError(writer, edgeErrorCapacityLimited)
		return false
	}
	if !known || !matches {
		challengeBasicAuth(writer)
		return false
	}
	frontend.logins.Add(fingerprint, struct{}{})
	return true
}

func findBasicCredential(
	credentials []routes.HTTPBasicCredential,
	username string,
) (routes.HTTPBasicCredential, bool) {
	for _, credential := range credentials {
		if subtle.ConstantTimeCompare([]byte(credential.Username), []byte(username)) == 1 {
			return credential, true
		}
	}
	return credentials[0], false
}

func fingerprintLogin(credential routes.HTTPBasicCredential, password string) loginFingerprint {
	material := make([]byte, 0, len(credential.PasswordHash)+len(password))
	material = append(material, credential.PasswordHash...)
	material = append(material, password...)
	return sha256.Sum256(material)
}

func challengeBasicAuth(writer http.ResponseWriter) {
	writer.Header().Set(basicAuthChallengeHeader, basicAuthChallenge)
	writer.Header().Set(web.CacheControl, web.NoStore)
	writeEdgeError(writer, edgeErrorBasicAuthRequired)
}
