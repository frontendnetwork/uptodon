# uptodon

![Version: 0.1.0](https://img.shields.io/badge/Version-0.1.0-informational?style=flat-square) ![Type: application](https://img.shields.io/badge/Type-application-informational?style=flat-square) ![AppVersion: 1.0.0](https://img.shields.io/badge/AppVersion-1.0.0-informational?style=flat-square)

A Helm chart for Uptodon - a Mastodon Uptime Service

**Homepage:** <https://github.com/frontendnetwork/uptodon>

## Maintainers

| Name | Email | Url |
| ---- | ------ | --- |
| Philip Brembeck | <philip@brembeck.me> | <https://philipbrembeck.com> |
| FrontendNetwork |  | <https://frontendnet.work> |

## Source Code

* <https://github.com/frontendnetwork/uptodon>

The authenticated account is resolved using `verify_credentials`; the newest recognizable announcement among its latest 20 posts determines state. Hashtags are cosmetic. Grant `profile` or `read:accounts`, plus `read:statuses`, `write:statuses`, and `write:media` when using images. Deleted or older posts and overlapping requests can cause duplicate announcements.

Set the shared `env.INSTANCE`, `env.APP_NAME`, Mastodon access token `env.SECRET`, and a unique nonblank `env.TRIGGER_SECRET` distinct from `env.SECRET`. Supply secrets securely; Helm values and rendered manifests can expose them. Select one provider:

| `env.PROVIDER` | Additional required values | Trigger |
| --- | --- | --- |
| `uptimerobot` | Monitor-specific `env.UPTIME_ROBOT_API_KEY` | `GET /check` |
| `betterstack` | `env.BETTERSTACK_API_TOKEN`, `env.BETTERSTACK_MONITOR_ID` | `GET /check` |
| `uptimekuma` | `env.KUMA_MONITOR_ID` | `POST /webhook` |
| `webhook` | None | `POST /webhook` |

For example, set `env.PROVIDER=webhook` for generic JSON or `env.PROVIDER=uptimekuma` and `env.KUMA_MONITOR_ID="42"` for Kuma in your private Helm values file, alongside the shared settings above. Supply secrets securely, not in command-line arguments.

Use HTTPS and `Authorization: Bearer <trigger-secret>`, or `?token=<trigger-secret>` if headers are unavailable, never both. Redact query strings in proxy logs. `GET /healthz` is public and does not trigger a check. `DEBUG=true` simulates down only for polling checks and may post; webhooks ignore it.

For Uptime Kuma, configure a Webhook notification with JSON content type and attach it to the monitor identified by `env.KUMA_MONITOR_ID`. Use the native payload and `/webhook` URL with authentication as above. Test notifications, pending, and maintenance do not post. For generic webhooks, send `Content-Type: application/json` with `{"status":"down"}` or `{"status":"up"}`:

```bash
curl --fail --show-error -X POST https://bot.yourdomain.com/webhook \
  -H "Authorization: Bearer ${TRIGGER_SECRET}" \
  -H 'Content-Type: application/json' -d '{"status":"down"}'
```

## Values

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| affinity | object | `{}` |  |
| autoscaling.enabled | bool | `false` |  |
| autoscaling.maxReplicas | int | `100` |  |
| autoscaling.minReplicas | int | `1` |  |
| autoscaling.targetCPUUtilizationPercentage | int | `80` |  |
| env.APP_NAME | string | `"Your app name"` | Replace with your app name |
| env.BETTERSTACK_API_TOKEN | string | `""` | Better Stack API token, required for betterstack |
| env.BETTERSTACK_MONITOR_ID | string | `""` | Better Stack monitor ID, required for betterstack |
| env.DEBUG | string | `"false"` | Simulate down on polling checks; may publish a post |
| env.DOWN_MSG | string | `"seems to be down. We are already investigating it."` | Replace with your down message, hashtag will be in front of it |
| env.HASHTAG | string | `"Yourhashtag"` | Optional cosmetic hashtag prefix |
| env.IMAGE | string | `"false"` | Replace with true if you want to use images |
| env.INSTANCE | string | `"https://mastodon.social"` | Replace with your Mastodon instance URL |
| env.KUMA_MONITOR_ID | string | `""` | Monitor ID required for uptimekuma |
| env.PATH_DOWN | string | `"img/down.png"` | Replace with your down image path if Image is true |
| env.PATH_UP | string | `"img/up.png"` | Replace with your up image path if Image is true |
| env.PROVIDER | string | `"uptimerobot"` | Selected provider |
| env.TRIGGER_SECRET | string | `""` | Required unique trigger secret, distinct from SECRET |
| env.SECRET | string | `"secret"` | Replace with your secret |
| env.UPTIME_ROBOT_API_KEY | string | `"uptimerobotsecret"` | Replace with your UptimeRobot API key |
| env.UP_MSG | string | `"is up and running again. We apologize for any inconvenience."` | Replace with your up message, hashtag will be in front of it |
| fullnameOverride | string | `""` |  |
| image.pullPolicy | string | `"IfNotPresent"` |  |
| image.repository | string | `"ghcr.io/frontendnetwork/uptodon"` |  |
| image.tag | string | `""` | Defaults to the chart appVersion; set explicitly to use another tag. |
| imagePullSecrets | list | `[]` |  |
| ingress.annotations | object | `{}` |  |
| ingress.className | string | `""` |  |
| ingress.enabled | bool | `false` |  |
| ingress.hosts[0].host | string | `"chart-example.local"` |  |
| ingress.hosts[0].paths[0].path | string | `"/"` |  |
| ingress.hosts[0].paths[0].pathType | string | `"ImplementationSpecific"` |  |
| ingress.tls | list | `[]` |  |
| livenessProbe.httpGet.path | string | `"/healthz"` |  |
| livenessProbe.httpGet.port | string | `"http"` |  |
| nameOverride | string | `""` |  |
| nodeSelector | object | `{}` |  |
| podAnnotations | object | `{}` |  |
| podLabels | object | `{}` |  |
| podSecurityContext | object | `{}` |  |
| readinessProbe.httpGet.path | string | `"/healthz"` |  |
| readinessProbe.httpGet.port | string | `"http"` |  |
| replicaCount | int | `1` |  |
| resources | object | `{}` |  |
| securityContext | object | `{}` |  |
| service.port | int | `1035` |  |
| service.type | string | `"ClusterIP"` |  |
| serviceAccount.annotations | object | `{}` |  |
| serviceAccount.automount | bool | `true` |  |
| serviceAccount.create | bool | `true` |  |
| serviceAccount.name | string | `""` |  |
| tolerations | list | `[]` |  |
| volumeMounts | list | `[]` |  |
| volumes | list | `[]` |  |

----------------------------------------------
Autogenerated from chart metadata using [helm-docs v1.13.1](https://github.com/norwoodj/helm-docs/releases/v1.13.1)
