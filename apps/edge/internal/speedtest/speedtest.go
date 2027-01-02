// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package speedtest

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	downloadPath              = "/download"
	uploadPath                = "/upload"
	secondsQuery              = "seconds"
	receiptTrailer            = "Snapflow-Speedtest-Receipt"
	authorizationHeader       = "Authorization"
	bearerPrefix              = "Bearer "
	contentTypeHeader         = "Content-Type"
	cacheControlHeader        = "Cache-Control"
	trailerHeader             = "Trailer"
	octetStream               = "application/octet-stream"
	receiptMediaType          = "application/json"
	noStore                   = "no-store"
	minimumSeconds            = 1
	maximumSeconds            = 30
	rampDuration              = 3 * time.Second
	transferDeadlineGrace     = 5 * time.Second
	maximumUploadBytes        = 64 << 30
	maximumBenchmarkTransfers = 8
	transferChunkBytes        = 64 << 10
)

type Signer interface {
	KeyID() string
	Sign(payload []byte) (string, error)
}

type Handler struct {
	logger  *slog.Logger
	signer  Signer
	keys    *keyring
	budgets *budgetLedger
	turns   turnQueue
	mux     *http.ServeMux
}

type admission struct {
	token   string
	budget  *benchmarkBudget
	release func()
}

func New(signer Signer, keys KeySource) (*Handler, error) {
	logger := slog.Default()
	if signer == nil {
		return nil, errors.New("the Edge speedtest needs the Edge identity signer")
	}
	if keys == nil {
		return nil, errors.New("the Edge speedtest needs the speedtest token key source")
	}
	handler := &Handler{
		signer:  signer,
		budgets: newBudgetLedger(),
		logger:  logger,
		mux:     http.NewServeMux(),
	}
	handler.keys = &keyring{source: keys, logger: logger}
	handler.mux.HandleFunc(http.MethodGet+" "+downloadPath, handler.download)
	handler.mux.HandleFunc(http.MethodPost+" "+uploadPath, handler.upload)
	return handler, nil
}

func (handler *Handler) ServeHTTP(writer http.ResponseWriter, request *http.Request) {
	writer.Header().Set(cacheControlHeader, noStore)
	handler.mux.ServeHTTP(writer, request)
}

func (handler *Handler) admit(
	writer http.ResponseWriter,
	request *http.Request,
	direction apiclient.SpeedtestDirection,
) (admission, bool) {
	token, found := strings.CutPrefix(request.Header.Get(authorizationHeader), bearerPrefix)
	if !found {
		http.Error(writer, "a valid speedtest token is required", http.StatusUnauthorized)
		return admission{}, false
	}
	claims, err := handler.verifyToken(request.Context(), token)
	if errors.Is(err, errKeysUnavailable) {
		http.Error(writer, "the speedtest cannot verify tokens right now", http.StatusServiceUnavailable)
		return admission{}, false
	}
	if err != nil {
		http.Error(writer, "a valid speedtest token is required", http.StatusUnauthorized)
		return admission{}, false
	}
	budget, opened := handler.budgets.open(claims, time.Now())
	if !opened {
		http.Error(writer, "too many transfers for this benchmark", http.StatusTooManyRequests)
		return admission{}, false
	}
	taken, err := handler.takeTurn(request, direction, claims)
	if err != nil {
		handler.budgets.close(budget)
		http.Error(writer, "the speedtest is busy", http.StatusServiceUnavailable)
		return admission{}, false
	}
	return admission{token: token, budget: budget, release: func() {
		handler.turns.leave(taken, turnGrace(direction))
		handler.budgets.close(budget)
	}}, true
}

func (handler *Handler) takeTurn(
	request *http.Request,
	direction apiclient.SpeedtestDirection,
	claims tokenClaims,
) (*turn, error) {
	timedUpload := direction == apiclient.SpeedtestDirectionUpload && request.ContentLength < 0
	if timedUpload {
		return handler.turns.joinNow(claims.benchmarkID)
	}
	ctx, cancel := context.WithDeadline(request.Context(), claims.expiresAt)
	defer cancel()
	return handler.turns.join(ctx, claims.benchmarkID)
}

func turnGrace(direction apiclient.SpeedtestDirection) time.Duration {
	if direction == apiclient.SpeedtestDirectionDownload {
		return uploadGrace
	}
	return 0
}
