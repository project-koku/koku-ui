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

The release script's Quay check shows the newest community push SHA from
`https://quay.io/repository/project-koku/koku-ui-onprem?tab=tags`. It does
**not** compare that SHA to the Konflux snapshot you select — verify the
snapshot separately in Konflux before preparing the Release.

## Promote to production (service operator)

Production promotion starts when you `oc create` the Konflux `Release` YAML from [koku-service-operator](https://github.com/project-koku/koku-service-operator) under `releases/koku-ui-onprem/` (after PR review, before merge). Merging the PR records the reviewed manifest on `main`; it is not the cluster create step.

`release-service-operator.sh` (same fork pattern as `release-app-interface`: fresh upstream clone, push via your GitHub fork, optional `-u` to sync fork `main` — set `GITHUB_USER` if needed).

At startup, choose a mode (or pass a flag):

| Mode | Flag | Purpose |
| --- | --- | --- |
| Prepare Release YAML and push | (default / `1`) | Build YAML, push fork branch, create PR, optional `oc create` |
| oc create only | `-a` / `2` | `oc create` YAML from fork branch, else upstream branch, else upstream `main` |

Typical flow:

1. Prepare + push; the script creates the GitHub PR with `gh pr create` (title + body against `main`)
2. Later: `npm run release:service-operator -- -a` (or choose oc create) after review, before merging. Release specs are immutable — retries use `…-prod-2`, etc.
3. Merge the PR once the Release looks good

Prepare follows [on-prem release process step 3](https://gitlab.cee.redhat.com/cost-management/service-docs/-/blob/main/docs/operations/on-prem-release-process.md#3-prepare-the-production-release-resource): run the catalog CVE updater first, then optionally collect Jira keys (`releaseNotes.issues.fixed`). Advisory type is `RHSA` if the updater found CVEs; otherwise inferred from Jira (`RHSA` > `RHBA` > `RHEA`) or picked once. Only `RHSA` keeps `releaseNotes.cves`.

Catalog URLs default to the known prod/stage costmanagement-ui-rhel10 security tabs (printed at run time; override with `PROD_CATALOG_URL` / `STAGE_CATALOG_URL`). `catalog.stage.redhat.com` returns 403 Preprod Lockdown without the corp proxy; the script sets `https_proxy` to `http://squid.corp.redhat.com:3128` (what the [Red Hat PAC](https://nexus.corp.redhat.com/repository/endpointsystems-raw-releases/proxy.pac/proxy.pac) assigns for that host — curl cannot use PAC files). Proxy precedence: `CATALOG_HTTPS_PROXY` (explicit override) wins over an existing `https_proxy` / `HTTPS_PROXY` / `ALL_PROXY`; if none of those are set, the corp squid default is used. See the operator [releases README](https://github.com/project-koku/koku-service-operator/blob/main/releases/README.md) for pinning and `--confirm-clean-stage`.

### Wrapper

```
npm run release:all
```

Follow the prompts:

* Which app do you want to release? `koku-ui-onprem`

Or from this app (like `release:app-interface` on HCCM/ROS):

```
npm run release:service-operator
npm run release:service-operator -- -a
```

Or run the script directly from the repo root:

```
sh scripts/release/release-service-operator.sh      # prepare (default) or oc create
sh scripts/release/release-service-operator.sh -a  # oc create only
```

Use `-n` for a dry run of prepare mode (no push/PR/create; YAML is copied to a private `mktemp` directory for inspection). Do not combine `-n` with `-a`.

SaaS apps still use app-interface. In `release:all`, choose `all (app-interface)` for HCCM+ROS only — on-prem is always a separate release.

### Manual release

1. Promote the latest stage release in [Konflux][konflux-releases] and note the snapshot name
2. Add `releases/koku-ui-onprem/<snapshot>.yaml` on a branch in koku-service-operator (see recent PRs such as [#268](https://github.com/project-koku/koku-service-operator/pull/268))
3. Refresh CVEs with `releases/scripts/update-release-cves.py`
4. For an RHSA, also collect CVE IDs from related Vulnerability Jiras (and any catalog misses) and merge them into `releaseNotes.cves` before opening the PR
5. Open a PR for review
6. After review and before merge: `oc create -f releases/koku-ui-onprem/<snapshot>.yaml` in `cost-mgmt-dev-tenant` (this starts promotion; Release specs are immutable — retries use a new `metadata.name`)
7. Merge the PR once the Release looks good

## Testing

After a commit reaches `main`, wait for the image to build. Ensure a successful status by viewing [component activity][component-activity].

Deploy the resulting image to an on-prem cluster and verify expected changes before promoting via the service-operator Release.

## Verify production availability

After `oc create` and the Konflux Release succeeds (on-prem release process step 5):

1. Open the Release **Artifacts** tab in Konflux for that Release name (the script prints the URL).
2. Open the **Internal** advisory URL (`advisory.yaml` under releng/advisories) and note the image `tags` (for example `0`, `0-<build-id>`, `<build-id>`, digest, `latest`).
3. On [Red Hat Catalog — costmanagement-ui-rhel10][catalog-overview], confirm the same tags via **+N more** / Additional tags. A recent **Updated** timestamp is a good signal the image published; the health index can lag — check **Health index accurate**, not only the score.

See also the full [on-prem release process][onprem-release-process].

## Troubleshooting

If an on-prem environment has not updated as expected, ask in the konflux-users channels of http://coreos.slack.com.

[component-activity]: https://konflux-ui.apps.stone-prd-rh01.pg1f.p1.openshiftapps.com/ns/cost-mgmt-dev-tenant/applications/koku-ui-onprem/activity
[konflux-releases]: https://konflux-ui.apps.stone-prd-rh01.pg1f.p1.openshiftapps.com/ns/cost-mgmt-dev-tenant/applications/koku-ui-onprem/releases
[catalog-overview]: https://catalog.redhat.com/en/software/containers/costmanagement/costmanagement-ui-rhel10/6a61352573959eecfb2275d5#overview
[onprem-release-process]: https://gitlab.cee.redhat.com/cost-management/service-docs/-/blob/main/docs/operations/on-prem-release-process.md
