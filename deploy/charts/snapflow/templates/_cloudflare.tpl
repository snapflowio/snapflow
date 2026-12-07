{{- define "snapflow.cloudflareTlsOption" -}}cloudflare-origin-pull{{- end -}}

{{- define "snapflow.originPullTrustSecret" -}}snapflow-origin-pull-trust{{- end -}}

{{- define "snapflow.publicTlsSecret" -}}snapflow-public-tls{{- end -}}

{{- define "snapflow.publicIngress" -}}
{{- $root := .root -}}
{{- $domain := default "public" .domain -}}
{{- $host := required (printf "domains.%s is required" $domain) (index $root.Values.domains $domain) -}}
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: {{ printf "snapflow-%s" .component }}
  labels:
    {{- include "snapflow.labels" (dict "root" $root "component" .component) | nindent 4 }}
  annotations:
    traefik.ingress.kubernetes.io/router.entrypoints: cloudflare,origin
    traefik.ingress.kubernetes.io/router.tls.options: {{ printf "%s-%s@kubernetescrd" $root.Release.Namespace (include "snapflow.cloudflareTlsOption" $root) }}
    {{- with .middleware }}
    traefik.ingress.kubernetes.io/router.middlewares: {{ printf "%s-%s@kubernetescrd" $root.Release.Namespace . }}
    {{- end }}
spec:
  ingressClassName: traefik
  tls:
    - hosts:
        - {{ $host }}
      secretName: {{ default (include "snapflow.publicTlsSecret" $root) .tlsSecret }}
  rules:
    - host: {{ $host }}
      http:
        paths:
          - path: {{ .path }}
            pathType: Prefix
            backend:
              service:
                name: {{ printf "snapflow-%s" .component }}
                port:
                  number: {{ .port }}
{{- end -}}
