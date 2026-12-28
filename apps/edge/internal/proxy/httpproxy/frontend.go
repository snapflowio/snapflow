// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpproxy

import (
	"context"
	"crypto/tls"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"net/http/httputil"
	"net/netip"
	"sync/atomic"

	"github.com/google/uuid"
	"github.com/snapflowio/common-go/pkg/proxybuffer"
	"github.com/snapflowio/edge/internal/access"
	"github.com/snapflowio/edge/internal/admit"
	"github.com/snapflowio/edge/internal/proxy"
	"github.com/snapflowio/edge/internal/routes"
	"github.com/snapflowio/tunnel-go/protocol"
)

type backendStreams interface {
	proxy.Streams
	BackendLoad(route routes.Base) (int64, bool)
	RejectedTarget(route routes.Base) (protocol.StreamOpenStatus, bool)
}

type admitter interface {
	AdmitHTTP(source netip.Addr, scope admit.Scope, streaming bool) (*admit.Permit, admit.Result)
	AdmitHTTPConnection(source netip.Addr, trustedProxy bool) (*admit.Permit, admit.Result)
	AllowHTTP(source netip.Addr) admit.Result
	AllowBasicAuthAttempt(source netip.Addr, owner uuid.UUID) admit.Result
	IsDraining() bool
}

type maintenanceDocuments interface {
	HTML(ctx context.Context, serviceID uuid.UUID, digest string) string
}

type Config struct {
	HTTPAddress  string
	HTTPSAddress string
}

type ConnContext func(ctx context.Context, connection net.Conn) context.Context

type Dependencies struct {
	TLS                  *tls.Config
	Routes               proxy.Routes
	Streams              backendStreams
	Meter                proxy.Meter
	Recorder             responseRecorder
	Access               *access.Gate
	Admission            admitter
	Maintenance          maintenanceDocuments
	Speedtest            http.Handler
	SpeedtestConnContext ConnContext
	HTTPSListener        net.Listener
}

type Frontend struct {
	config      Config
	tls         *tls.Config
	logger      *slog.Logger
	routes      proxy.Routes
	streams     backendStreams
	meter       proxy.Meter
	recorder    responseRecorder
	access      *access.Gate
	admission   admitter
	maintenance maintenanceDocuments
	speedtest   http.Handler
	connContext ConnContext
	https       net.Listener
	failures    failureMetrics
	httpsPort   uint16
	buffers     httputil.BufferPool
	logins      *verifiedLogins
	checks      passwordChecks
	compression responseCompression
}

type FailureCounters struct {
	NoReadyBackend uint64
}

type failureMetrics struct {
	noReadyBackend atomic.Uint64
}

func (dependencies Dependencies) validate() error {
	if dependencies.Routes == nil || dependencies.Streams == nil || dependencies.Meter == nil ||
		dependencies.Recorder == nil ||
		dependencies.Access == nil || dependencies.Admission == nil || dependencies.Maintenance == nil ||
		dependencies.Speedtest == nil ||
		dependencies.SpeedtestConnContext == nil {
		return errors.New(
			"HTTP ingress requires routes, a tunnel, usage metering, request metrics, protected access, admission, maintenance pages, and the speedtest",
		)
	}
	return nil
}

func New(config Config, dependencies Dependencies) (*Frontend, error) {
	if config.HTTPAddress == "" || dependencies.HTTPSListener == nil || dependencies.TLS == nil ||
		(len(dependencies.TLS.Certificates) == 0 && dependencies.TLS.GetCertificate == nil) {
		return nil, errors.New("HTTP ingress requires HTTP and HTTPS listeners and a TLS certificate")
	}
	httpsPort, err := listenPort(config.HTTPSAddress)
	if err != nil {
		return nil, err
	}
	if err := dependencies.validate(); err != nil {
		return nil, err
	}
	compression, err := newResponseCompression()
	if err != nil {
		return nil, err
	}
	return &Frontend{
		config:      config,
		tls:         dependencies.TLS,
		logger:      slog.Default(),
		routes:      dependencies.Routes,
		streams:     dependencies.Streams,
		meter:       dependencies.Meter,
		recorder:    dependencies.Recorder,
		access:      dependencies.Access,
		admission:   dependencies.Admission,
		maintenance: dependencies.Maintenance,
		speedtest:   http.StripPrefix(speedtestPath, dependencies.Speedtest),
		connContext: dependencies.SpeedtestConnContext,
		https:       dependencies.HTTPSListener,
		httpsPort:   httpsPort,
		buffers:     proxybuffer.NewPool(),
		logins:      newVerifiedLogins(),
		checks:      newPasswordChecks(),
		compression: compression,
	}, nil
}

func (frontend *Frontend) FailureCounters() FailureCounters {
	return FailureCounters{
		NoReadyBackend: frontend.failures.noReadyBackend.Load(),
	}
}
