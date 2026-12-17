# Releasing Koku UI OnPrem

On-prem has no Chrome stage or prod environments, and app-interface is not used. On-prem QE verifies the image separately.

Pushing to `main` builds the on-prem image. Konflux builds from that branch.

## Upstream community image

**Koku UI OnPrem - Push/tag** uses Buildx and QEMU to build Linux AMD64 and
ARM64 images for `quay.io/project-koku/koku-ui-onprem`. Publishing requires
`QUAY_USER` and `QUAY_TOKEN` with write access to this public repository.

| Trigger | Published image tags |
| --- | --- |
| Push to `main` | Full commit SHA and `latest` |
| Push an `onprem-*` tag | The exact Git tag |
| Create a `vX.Y.Z` tag | The exact Git tag, including the leading `v` |
| Manual run | Build only |

Test the reviewed revision with a manual run before tagging it (for example,
`v0.0.2`). Version publication stops if the tag exists or the public tag list
is unavailable. Protect version tags against overwrites in Quay. After checking
public pulls for both architectures, use the digest from the job summary in
the service operator's `internal/release/images.json`.

## Testing

After a commit reaches `main`, wait for the image to build. Ensure a successful status by viewing [component activity][component-activity].

Deploy the resulting image to an on-prem cluster and verify expected changes.

## Troubleshooting

If an on-prem environment has not updated as expected, it's best to ask questions in the konflux-users channels of http://coreos.slack.com.

[component-activity]: https://konflux-ui.apps.stone-prd-rh01.pg1f.p1.openshiftapps.com/ns/cost-mgmt-dev-tenant/applications/koku-ui-onprem/activity
