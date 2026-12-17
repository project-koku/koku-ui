#!/bin/sh

default()
{
  PATH=/usr/bin:/usr/sbin:/usr/local/bin:${PATH}
  export PATH

  SCRIPT=`basename $0`
  SCRIPT_DIR=`dirname $0`
  SCRIPT_DIR=`cd $SCRIPT_DIR; pwd`
  # Private, unpredictable checkout dir (not /tmp/$SCRIPT.$$).
  TMP_DIR=`mktemp -d "${TMPDIR:-/tmp}/${SCRIPT}.XXXXXX"` || {
    echo "*** mktemp failed; cannot create private temp directory"
    exit 1
  }

  MAIN_BRANCH="main"
  COMPONENT="koku-ui-onprem"
  RELEASE_PLAN="koku-ui-onprem-prod"
  NAMESPACE="cost-mgmt-dev-tenant"

  OPERATOR="koku-service-operator"
  OPERATOR_DIR="$TMP_DIR/$OPERATOR"
  OPERATOR_UPSTREAM="git@github.com:project-koku/koku-service-operator.git"
  OPERATOR_UPSTREAM_REPO="project-koku/koku-service-operator"
  # Fork used only for push + PR (like app-interface). Override owner via GITHUB_USER.
  FORK_OWNER="${GITHUB_USER:-}"
  OPERATOR_FORK=
  UPDATE_FORK_MAIN=

  # Published on-prem UI tags (git SHA + latest). See PR #5920 (quay.io/project-koku/...).
  QUAY_ORG="project-koku"
  QUAY_REPO="${QUAY_ORG}/${COMPONENT}"
  QUAY_UI="https://quay.io/repository/${QUAY_REPO}?tab=tags"

  KONFLUX_APP="https://konflux-ui.apps.stone-prd-rh01.pg1f.p1.openshiftapps.com/ns/cost-mgmt-dev-tenant/applications/${COMPONENT}"
  KONFLUX_API="https://api.stone-prd-rh01.pg1f.p1.openshiftapps.com:6443"

  DEFAULT_PROD_URL="https://catalog.redhat.com/en/software/containers/costmanagement/costmanagement-ui-rhel10/6a61352573959eecfb2275d5#security"
  DEFAULT_STAGE_URL="https://catalog.stage.redhat.com/en/software/containers/costmanagement/costmanagement-ui-rhel10/6a613526f9456113ab924dd9#security"
  # Red Hat Catalog overview (verify production tags after Release succeeds).
  CATALOG_OVERVIEW_URL="https://catalog.redhat.com/en/software/containers/costmanagement/costmanagement-ui-rhel10/6a61352573959eecfb2275d5#overview"
  ONPREM_RELEASE_PROCESS_URL="https://gitlab.cee.redhat.com/cost-management/service-docs/-/blob/main/docs/operations/on-prem-release-process.md"

  CVE_URL_PREFIX="https://access.redhat.com/security/cve/"
  JIRA_BASE_URL="${JIRA_BASE_URL:-https://redhat.atlassian.net}"
  BODY_FILE="$TMP_DIR/body"
  MSG_FILE="$TMP_DIR/commitmsg"
  UPDATER_LOG="$TMP_DIR/updater.log"
  JIRA_CVES_FILE="$TMP_DIR/jira-cves.txt"

  MANUAL_CVES=
  JIRA_KEYS=
  JIRA_FETCH_FAILED=0
  CONFIRM_CLEAN_STAGE=
  REUSE_YAML=
  RELEASE_NAME=
  # RHSA | RHBA | RHEA — from prepare prompts (on-prem release process step 3)
  ADVISORY_TYPE=
  ORIGIN_HAD_BRANCH=
  # OID of origin/release-* observed at prepare time (force-with-lease; no --force).
  ORIGIN_BRANCH_OID=
  # prepare | apply — set by prompt or -a
  TASK=
  # Saved shell tracing state (x) around Jira credential use.
  JIRA_TRACE_WAS_X=
}

usage()
{
cat <<- EEOOFF

    This script clones a fresh $OPERATOR checkout (like release-app-interface),
    prepares a Konflux Release YAML for $COMPONENT, pushes the branch to your
    GitHub fork, then creates a PR and optionally oc create for the Release.
    It does not touch app-interface.

    Like release-app-interface, this script cannot push directly to upstream, so
    commits are pushed to your fork (override owner via GITHUB_USER / gh login):
    git@github.com:\$GITHUB_USER/koku-service-operator.git

    Recommended order:
      1. Prepare + push, then open a PR so someone can review the YAML
      2. After review, oc create the Release (before merging); retries use a new name
      3. Merge the PR once the Release looks good

    At startup choose prepare (YAML + push + gh pr create, then optional oc create)
    or oc create only (-a). Release specs are immutable — do not oc apply updates.

    Quay push tags are shown for verification. You must supply the Konflux
    snapshot name (e.g. $COMPONENT-YYYYMMDD-HHMMSS-000).

    Prepare follows on-prem release process step 3. The catalog CVE updater runs
    first (RHSA skeleton). Jira keys are optional afterward for issues.fixed and
    for inferring RHBA/RHEA when there are no catalog CVEs. Advisory type:
    catalog CVEs → RHSA; else Jira types (RHSA > RHBA > RHEA); else ask once.

    sh [-x] $SCRIPT [-h|-a|-n|-u]

    OPTIONS:
    h       Display this message
    a       oc create only (existing snapshot YAML; bumps …-prod-N if name exists)
    n       Dry run (prepare only): resolve snapshot/CVEs locally; skip push, PR, and oc create
            Cannot combine with -a
    u       Update fork main to match upstream before pushing the release branch

EEOOFF
}

cleanup()
{
  echo "\n*** Cleaning temp directory..."
  rm -rf "$TMP_DIR"
}

# Disable set -x while Jira credentials are expanded or passed to curl.
disableJiraTracing()
{
  case "$-" in
    *x*) JIRA_TRACE_WAS_X=1; set +x ;;
    *) JIRA_TRACE_WAS_X= ;;
  esac
}

restoreJiraTracing()
{
  if [ -n "$JIRA_TRACE_WAS_X" ]; then
    set -x
  fi
  JIRA_TRACE_WAS_X=
}

# Log proxy without userinfo (user:pass@host → host).
sanitizeProxyForLog()
{
  printf '%s' "$1" | sed -E 's#(://)[^@/]+@#\1#'
}

# Reject non-HTTPS Jira base URLs before any credentialed request.
requireJiraHttps()
{
  case "$JIRA_BASE_URL" in
    https://*)
      return 0
      ;;
    *)
      echo "*** JIRA_BASE_URL must use https:// (got: ${JIRA_BASE_URL})"
      echo "*** Refusing to send Jira credentials over cleartext HTTP."
      exit 1
      ;;
  esac
}

# curl flags for credentialed Jira HTTPS only (no HTTP redirect downgrade).
jiraCurl()
{
  curl --proto '=https' --proto-redir '=https' "$@"
}

requireCmd()
{
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "*** Required command not found: $1"
    exit 1
  fi
}

requireYq()
{
  requireCmd yq
  YQ_VER=`yq --version 2>/dev/null || true`
  case "$YQ_VER" in
    *mikefarah*|*v4*|*version\ 4*) ;;
    *)
      echo "*** Required: Mike Farah yq v4 (got: ${YQ_VER:-unknown})"
      exit 1
      ;;
  esac
}

checkDeps()
{
  requireCmd jq
  requireCmd gh
  requireCmd git
  requireCmd curl
  requireYq

  case "$TASK" in
    apply)
      requireCmd oc
      ;;
    pr)
      ;;
    *)
      requireCmd python3
      requireCmd oc
      ;;
  esac
}

# Print which mode/step is running so prompts are not ambiguous.
stepBanner()
{
  MODE_LABEL="${TASK:-prepare}"
  echo ""
  echo "*** [${MODE_LABEL}] $1"
}

# Ask what this run should do (unless -a already set TASK).
promptTask()
{
  if [ -n "$TASK" ]; then
    return 0
  fi

  echo "*** What do you want to do?"
  echo "    1) Prepare Release YAML and push  — then PR and optional oc create"
  echo "    2) oc create only                 — create Release from existing YAML"
  printf "Choose [1/2]: "
  read CHOICE || true
  case "$CHOICE" in
    2|a|A)
      TASK=apply
      ;;
    1|"")
      TASK=prepare
      ;;
    *)
      echo "*** Enter 1 or 2"
      promptTask
      ;;
  esac
}

# Resolve RELEASE_NAME from the checked-out Release YAML.
resolveReleaseNameFromYaml()
{
  RELEASE_NAME=`yq eval -r '.metadata.name // ""' "$RELEASE_YAML"` || {
    echo "*** yq failed reading metadata.name from $RELEASE_YAML"
    exit 1
  }
  if [ -z "$RELEASE_NAME" ]; then
    RELEASE_NAME="${SNAPSHOT}-prod-1"
  fi
  echo "*** Using $RELEASE_YAML (Release name: $RELEASE_NAME) from ${YAML_SOURCE}"
}

# Hint nearby release branches when the exact snapshot is missing.
listNearbyReleaseBranches()
{
  echo "*** Nearby release branches (fork / upstream):"
  {
    git ls-remote --heads origin "release-${COMPONENT}-*" 2>/dev/null | sed 's|.*refs/heads/|    origin/|'
    git ls-remote --heads upstream "release-${COMPONENT}-*" 2>/dev/null | sed 's|.*refs/heads/|    upstream/|'
  } | sort -u | head -20 || true
}

# Checkout YAML for apply/PR: fork branch → upstream branch → upstream main.
checkoutExistingRelease()
{
  cd "$OPERATOR_DIR"
  configGitUser
  configureForkRemotes

  BRANCH="release-${SNAPSHOT}"
  RELEASE_YAML="releases/${COMPONENT}/${SNAPSHOT}.yaml"
  YAML_SOURCE=

  echo "\n*** Looking for ${RELEASE_YAML}..."
  echo "*** Fetching upstream..."
  git fetch upstream --prune 2>/dev/null || true

  if git ls-remote --exit-code --heads origin "$BRANCH" >/dev/null 2>&1; then
    echo "*** Found origin/${BRANCH}"
    git fetch origin "$BRANCH"
    git checkout -B "$BRANCH" "origin/${BRANCH}"
    YAML_SOURCE="origin/${BRANCH}"
  elif git ls-remote --exit-code --heads upstream "$BRANCH" >/dev/null 2>&1; then
    echo "*** Not on fork; found upstream/${BRANCH}"
    git fetch upstream "$BRANCH"
    git checkout -B "$BRANCH" "upstream/${BRANCH}"
    YAML_SOURCE="upstream/${BRANCH}"
  else
    echo "*** No ${BRANCH} on fork or upstream; checking upstream/${MAIN_BRANCH}..."
    git fetch upstream "$MAIN_BRANCH"
    git checkout -B "apply-${SNAPSHOT}" "upstream/${MAIN_BRANCH}"
    if [ -f "$RELEASE_YAML" ]; then
      BRANCH="apply-${SNAPSHOT}"
      YAML_SOURCE="upstream/${MAIN_BRANCH}"
      echo "*** Found $RELEASE_YAML on upstream/${MAIN_BRANCH} (already merged)"
    else
      echo "*** Not found:"
      echo "    - origin/${BRANCH}"
      echo "    - upstream/release-${SNAPSHOT}"
      echo "    - upstream/${MAIN_BRANCH}:${RELEASE_YAML}"
      listNearbyReleaseBranches
      echo "*** Run prepare (task 1) first, or check the snapshot name."
      exit 1
    fi
  fi

  if [ ! -f "$RELEASE_YAML" ]; then
    echo "*** Missing $RELEASE_YAML on ${YAML_SOURCE}"
    exit 1
  fi

  resolveReleaseNameFromYaml
}

# Resolve GitHub fork owner for push/PR (GITHUB_USER or gh login).
resolveForkOwner()
{
  if [ -z "$FORK_OWNER" ]; then
    FORK_OWNER=`gh api user --jq .login 2>/dev/null` || FORK_OWNER=
  fi
  if [ -z "$FORK_OWNER" ] || [ "$FORK_OWNER" = "project-koku" ]; then
    echo "*** Could not resolve GitHub fork owner. Set GITHUB_USER (e.g. export GITHUB_USER=dlabrecq)."
    exit 1
  fi
  OPERATOR_FORK="git@github.com:${FORK_OWNER}/koku-service-operator.git"
}

# Fresh clone of upstream (origin points at project-koku until configureForkRemotes).
cloneOperator()
{
  cd "$TMP_DIR"

  echo "\n*** Cloning $OPERATOR_UPSTREAM..."
  git clone "$OPERATOR_UPSTREAM"
  cd "$OPERATOR_DIR"
}

# Match release-app-interface: rename clone to upstream, add fork as origin.
configureForkRemotes()
{
  cd "$OPERATOR_DIR"
  resolveForkOwner

  # Already rewired from a prior call in this run.
  if git remote get-url upstream >/dev/null 2>&1; then
    return 0
  fi

  echo "\n*** Configuring remotes (upstream=canonical, origin=fork ${FORK_OWNER})..."
  echo "*** Fork: $OPERATOR_FORK"
  git remote rename origin upstream
  git remote add origin "$OPERATOR_FORK"

  echo "*** Fetching fork (origin)..."
  if ! git fetch origin; then
    echo "*** Warning: could not fetch $OPERATOR_FORK"
    echo "*** Ensure the fork exists and you have SSH access."
  fi
}

# Push upstream/main to the fork's main (optional -u), like updateForkMaster.
updateForkMain()
{
  cd "$OPERATOR_DIR"

  echo "\n*** Updating fork main from upstream/${MAIN_BRANCH}..."
  if git push origin "upstream/${MAIN_BRANCH}:refs/heads/${MAIN_BRANCH}"; then
    echo "*** Fork main updated."
  else
    echo "*** Failed to update fork main. Update it on GitHub (Sync fork), then retry."
  fi
}

# Newest active 40-char hex tag on Quay (push builds). Sets QUAY_SHA, QUAY_DIGEST.
getQuayLatestPushSHA()
{
  QUAY_SHA=
  QUAY_DIGEST=
  TAG_URL="https://quay.io/api/v1/repository/${QUAY_REPO}/tag/?limit=100&onlyActiveTags=true"

  echo "\n*** Resolving newest Quay push SHA for ${QUAY_REPO}..."
  TAGS_JSON=`curl -fsSL "$TAG_URL"` || {
    echo "*** Failed to query Quay tags"
    return 1
  }

  # Prefer highest start_ts among 40-char hex tags (exclude on-pr / build names).
  BEST=`echo "$TAGS_JSON" | jq -r '
    [.tags[]
      | select(.name | test("^[0-9a-f]{40}$"))
      | {name, digest: .manifest_digest, ts: (.start_ts // 0)}]
    | sort_by(.ts) | reverse | .[0]
    | if . then "\(.name)\t\(.digest)" else empty end
  '`

  if [ -z "$BEST" ]; then
    echo "*** No 40-character SHA tags found on Quay (page of 100). Check ${QUAY_UI}"
    return 1
  fi

  QUAY_SHA=`echo "$BEST" | awk -F'	' '{print $1}'`
  QUAY_DIGEST=`echo "$BEST" | awk -F'	' '{print $2}'`
  QUAY_SHORT=`echo "$QUAY_SHA" | cut -c1-7`

  echo "*** Quay push SHA: $QUAY_SHA"
  echo "*** Short SHA:     $QUAY_SHORT"
  echo "*** Digest:        $QUAY_DIGEST"
  echo "*** Quay:          $QUAY_UI"
  echo "*** Konflux:       $KONFLUX_APP/snapshots"
  echo "*** Note: Quay shows the newest community push tag only; it is not"
  echo "*** compared to the Konflux snapshot you select next. Verify the snapshot separately."
}

# Normalize Konflux release or snapshot name to koku-ui-onprem-YYYYMMDD-HHMMSS-000.
normalizeSnapshot()
{
  RAW="$1"
  RESULT=`echo "$RAW" | grep -Eo "${COMPONENT}-[0-9]{8}-[0-9]{6}-000" | head -1`
  if [ -z "$RESULT" ]; then
    return 1
  fi
}

promptSnapshot()
{
  SNAPSHOT=
  echo ""
  echo "*** Enter the Konflux snapshot name (or paste a release name)."
  echo "*** Example: ${COMPONENT}-20261214-163017-000"
  printf "Snapshot: "
  read SNAPSHOT_IN || exit 1

  normalizeSnapshot "$SNAPSHOT_IN"
  if [ -z "$RESULT" ]; then
    echo "*** Invalid snapshot. Expected ${COMPONENT}-YYYYMMDD-HHMMSS-000"
    exit 1
  fi
  SNAPSHOT="$RESULT"

  RELEASE_YAML="releases/${COMPONENT}/${SNAPSHOT}.yaml"
  RELEASE_NAME="${SNAPSHOT}-prod-1"
  REUSE_YAML=

  if [ -n "$QUAY_SHORT" ]; then
    echo "*** Snapshot: $SNAPSHOT (Quay SHA ${QUAY_SHORT})"
  else
    echo "*** Snapshot: $SNAPSHOT"
  fi
}

# Offer to reuse YAML from origin/$BRANCH (branch itself was recreated from upstream/main).
maybeReuseYaml()
{
  REUSE_YAML=
  cd "$OPERATOR_DIR"

  YAML_SOURCE_REF=
  if [ -f "$RELEASE_YAML" ]; then
    YAML_SOURCE_REF="working tree"
  elif [ "$ORIGIN_HAD_BRANCH" = true ] && git cat-file -e "origin/${BRANCH}:${RELEASE_YAML}" 2>/dev/null; then
    YAML_SOURCE_REF="origin/${BRANCH}"
  else
    return 0
  fi

  echo ""
  echo "*** Found $RELEASE_YAML on ${YAML_SOURCE_REF}."
  printf "Reuse it (skip rewrite and CVE steps)? [Y/n]: "
  read YN || true
  case "$YN" in
    [Nn]*)
      rm -f "$RELEASE_YAML"
      echo "*** Will write a fresh Release YAML"
      return 0
      ;;
  esac

  if [ ! -f "$RELEASE_YAML" ]; then
    git show "origin/${BRANCH}:${RELEASE_YAML}" > "$RELEASE_YAML"
  fi

  REUSE_YAML=true
  RELEASE_NAME=`yq eval -r '.metadata.name // ""' "$RELEASE_YAML"` || {
    echo "*** yq failed reading metadata.name from $RELEASE_YAML"
    exit 1
  }
  if [ -z "$RELEASE_NAME" ]; then
    RELEASE_NAME="${SNAPSHOT}-prod-1"
  fi
  echo "*** Reusing $RELEASE_YAML (Release name: $RELEASE_NAME)"
}

# release.appstudio.openshift.io/author — RELEASE_AUTHOR or gh login (no prompt).
resolveAuthor()
{
  AUTHOR="${RELEASE_AUTHOR:-}"
  if [ -z "$AUTHOR" ]; then
    AUTHOR=`gh api user --jq .login 2>/dev/null` || AUTHOR=
  fi
  if [ -z "$AUTHOR" ]; then
    echo "*** Could not resolve release author. Set RELEASE_AUTHOR or log in with gh."
    exit 1
  fi
  echo "*** Release author label: $AUTHOR"
}

# Let the operator pick or override ADVISORY_TYPE (1=RHSA 2=RHBA 3=RHEA).
pickAdvisoryTypeManual()
{
  echo "    1) RHSA — security/CVE fixes (includes cves section)"
  echo "    2) RHBA — bug fixes, no security"
  echo "    3) RHEA — enhancements/new features only"
  printf "Choose [1/2/3]: "
  read CHOICE || true
  case "$CHOICE" in
    2) ADVISORY_TYPE=RHBA;;
    3) ADVISORY_TYPE=RHEA;;
    1|"") ADVISORY_TYPE=RHSA;;
    *)
      echo "*** Enter 1, 2, or 3"
      pickAdvisoryTypeManual
      ;;
  esac
}

# Classify JIRA_KEYS via Jira API into HAS_SECURITY / HAS_BUGS / HAS_FEATURES.
# Sets JIRA_FETCH_FAILED when a lookup fails. Returns 0 if at least one issue was classified.
classifyJiraIssuesForAdvisory()
{
  HAS_SECURITY=
  HAS_BUGS=
  HAS_FEATURES=
  CLASSIFIED=0
  JIRA_FETCH_FAILED=0

  if [ -z "$JIRA_KEYS" ]; then
    return 1
  fi
  requireJiraHttps
  disableJiraTracing
  if ! resolveJiraAuth; then
    restoreJiraTracing
    echo "*** Jira credentials not set; cannot infer advisory type from issues."
    echo "*** Set JIRA_EMAIL or JIRA_USER_EMAIL + JIRA_API_TOKEN to enable this."
    return 1
  fi

  echo "\n*** Classifying Jira issues for advisory type..."
  for KEY in $JIRA_KEYS
  do
    ISSUE_JSON=`jiraCurl -fsSL -u "${JIRA_USER}:${JIRA_TOKEN}" \
      "${JIRA_BASE_URL}/rest/api/3/issue/${KEY}?fields=summary,issuetype,labels,customfield_10667" 2>/dev/null` || ISSUE_JSON=

    if [ -z "$ISSUE_JSON" ]; then
      echo "*** Could not fetch $KEY"
      JIRA_FETCH_FAILED=`expr ${JIRA_FETCH_FAILED:-0} + 1`
      continue
    fi

    KIND=`printf '%s\n' "$ISSUE_JSON" | jq -r '
      def cve_id:
        (.fields.customfield_10667 // empty)
        | if . == "" or . == null then empty else . end;
      def cve_label:
        ((.fields.labels // [])[] | select(test("^CVE-[0-9]{4}-[0-9]+$"))) // empty;
      (.fields.issuetype.name // "") as $t |
      ($t | ascii_downcase) as $tl |
      if ([cve_id, cve_label] | any) then "security"
      elif ($tl | test("vulnerab|security|cve")) then "security"
      elif ($tl | test("bug")) then "bug"
      elif ($tl | test("story|feature|enhancement|epic|task|improvement")) then "feature"
      else "unknown"
      end
    '` || KIND=unknown

    SUMMARY=`printf '%s\n' "$ISSUE_JSON" | jq -r '.fields.summary // empty' | cut -c1-72`
    ITYPE=`printf '%s\n' "$ISSUE_JSON" | jq -r '.fields.issuetype.name // "?"'`
    case "$KIND" in
      security)
        HAS_SECURITY=true
        CLASSIFIED=1
        echo "*** $KEY ($ITYPE) → security/CVE — ${SUMMARY}"
        ;;
      bug)
        HAS_BUGS=true
        CLASSIFIED=1
        echo "*** $KEY ($ITYPE) → bug fix — ${SUMMARY}"
        ;;
      feature)
        HAS_FEATURES=true
        CLASSIFIED=1
        echo "*** $KEY ($ITYPE) → enhancement/feature — ${SUMMARY}"
        ;;
      *)
        echo "*** $KEY ($ITYPE) → unrecognized; ignored for advisory inference — ${SUMMARY}"
        ;;
    esac
  done

  restoreJiraTracing
  if [ "$CLASSIFIED" -eq 0 ]; then
    return 1
  fi
  return 0
}

# Count CVEs currently in the Release YAML.
countReleaseCves()
{
  cd "$OPERATOR_DIR"
  yq eval -r '.spec.data.releaseNotes.cves | length // 0' "$RELEASE_YAML" 2>/dev/null || echo 0
}

# Align YAML type/cves/references with ADVISORY_TYPE after inference.
applyAdvisoryTypeToYaml()
{
  cd "$OPERATOR_DIR"
  yq eval -i ".spec.data.releaseNotes.type = \"$ADVISORY_TYPE\"" "$RELEASE_YAML"
  if [ "$ADVISORY_TYPE" = "RHSA" ]; then
    # Keep existing cves (from updater / Jira). Ensure classification reference.
    if ! yq eval -r '.spec.data.releaseNotes.references[]' "$RELEASE_YAML" 2>/dev/null \
      | grep -qx 'https://access.redhat.com/security/updates/classification'; then
      yq eval -i \
        '.spec.data.releaseNotes.references = ["https://access.redhat.com/security/updates/classification"] + .spec.data.releaseNotes.references' \
        "$RELEASE_YAML"
    fi
  else
    yq eval -i 'del(.spec.data.releaseNotes.cves)' "$RELEASE_YAML"
    yq eval -i \
      '.spec.data.releaseNotes.references |= map(select(. != "https://access.redhat.com/security/updates/classification"))' \
      "$RELEASE_YAML"
  fi
  echo "*** Release YAML type set to $ADVISORY_TYPE"
}

# Advisory type after CVE updater (+ optional Jira): CVEs → RHSA, else Jira rule, else ask.
finalizeAdvisoryType()
{
  stepBanner "Advisory type (on-prem release process step 3)"
  echo "*** Rule: RHSA > RHBA > RHEA. Catalog CVEs imply RHSA."
  echo "*** See: https://access.redhat.com/articles/explaining_redhat_errata"

  CVE_COUNT=`countReleaseCves`
  if [ "${CVE_COUNT:-0}" -gt 0 ] 2>/dev/null; then
    ADVISORY_TYPE=RHSA
    echo "*** Advisory type: RHSA (${CVE_COUNT} CVE(s) from catalog updater)"
    applyAdvisoryTypeToYaml
    return 0
  fi

  if classifyJiraIssuesForAdvisory; then
    if [ -n "$HAS_SECURITY" ]; then
      ADVISORY_TYPE=RHSA
    elif [ -n "$HAS_BUGS" ]; then
      ADVISORY_TYPE=RHBA
    else
      ADVISORY_TYPE=RHEA
    fi
    # Failed lookups can hide a Vulnerability that would raise RHBA/RHEA to RHSA.
    if [ "${JIRA_FETCH_FAILED:-0}" -gt 0 ] && [ -z "$HAS_SECURITY" ]; then
      echo "*** ${JIRA_FETCH_FAILED} Jira lookup(s) failed; inferred $ADVISORY_TYPE may be incomplete."
      printf "Use inferred $ADVISORY_TYPE anyway? [y/N] (n = pick manually): "
      read YN || true
      case "$YN" in
        [Yy]*)
          ;;
        *)
          echo "*** Pick the advisory type for this release:"
          pickAdvisoryTypeManual
          ;;
      esac
    fi
    echo "*** Advisory type: $ADVISORY_TYPE (from Jira; no catalog CVEs)"
    applyAdvisoryTypeToYaml
    return 0
  fi

  if [ "${JIRA_FETCH_FAILED:-0}" -gt 0 ]; then
    echo "*** ${JIRA_FETCH_FAILED} Jira lookup(s) failed and no issue was classified."
  fi
  echo "*** No catalog CVEs and could not infer from Jira."
  echo "*** Pick the advisory type for this release:"
  pickAdvisoryTypeManual
  echo "*** Advisory type: $ADVISORY_TYPE"
  applyAdvisoryTypeToYaml
}

writeSkeletonYaml()
{
  OUT="$OPERATOR_DIR/$RELEASE_YAML"
  mkdir -p `dirname "$OUT"`

  if [ -z "$ADVISORY_TYPE" ]; then
    ADVISORY_TYPE=RHSA
  fi

  {
    cat <<- EEOOFF
---
apiVersion: appstudio.redhat.com/v1alpha1
kind: Release
metadata:
  labels:
    release.appstudio.openshift.io/automated: "false"
    release.appstudio.openshift.io/author: "${AUTHOR}"
  namespace: ${NAMESPACE}
  name: ${SNAPSHOT}-prod-1
spec:
  releasePlan: ${RELEASE_PLAN}
  snapshot: ${SNAPSHOT}
  data:
    releaseNotes:
      type: ${ADVISORY_TYPE}
      topic: "Cost Management Frontend Image version ${SNAPSHOT} release."
      issues:
        fixed: []
EEOOFF
    if [ "$ADVISORY_TYPE" = "RHSA" ]; then
      cat <<- EEOOFF
      cves: []
      references:
        - https://access.redhat.com/security/updates/classification
        - https://access.redhat.com/articles/7148128
        - https://docs.redhat.com/en/documentation/cost_management_service/1-latest/html/getting_started_with_cost_management/steps-to-cost-management
EEOOFF
    else
      cat <<- EEOOFF
      references:
        - https://access.redhat.com/articles/7148128
        - https://docs.redhat.com/en/documentation/cost_management_service/1-latest/html/getting_started_with_cost_management/steps-to-cost-management
EEOOFF
    fi
  } > "$OUT"

  echo "\n*** Wrote skeleton: $RELEASE_YAML (type: ${ADVISORY_TYPE})"
}

# Write JIRA_KEYS into releaseNotes.issues.fixed (bugs, features, vulns).
writeFixedIssues()
{
  cd "$OPERATOR_DIR"
  JIRA_KEYS="$JIRA_KEYS" RELEASE_YAML="$RELEASE_YAML" python3 - <<'PY'
import json, os, subprocess, tempfile
from pathlib import Path

keys = [k for k in os.environ.get("JIRA_KEYS", "").split() if k]
path = Path(os.environ["RELEASE_YAML"])
fixed = [{"id": key, "source": "issues.redhat.com"} for key in keys]
fields = {"fixed": fixed}
with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as handle:
    json.dump(fields, handle)
    fields_path = handle.name
try:
    updated = subprocess.check_output(
        [
            "yq",
            "eval-all",
            'select(fileIndex == 0) as $r | select(fileIndex == 1) as $n | $r | '
            '.spec.data.releaseNotes.issues.fixed = ($n.fixed | (... style = ""))',
            str(path),
            fields_path,
        ],
        text=True,
    )
finally:
    os.unlink(fields_path)
path.write_text(updated, encoding="utf-8")
if keys:
    print(f"*** Wrote {len(keys)} issue(s) to releaseNotes.issues.fixed")
else:
    print("*** releaseNotes.issues.fixed left empty")
PY
}

# RHSA must include at least one CVE before push.
validateRhsaCves()
{
  if [ "$ADVISORY_TYPE" != "RHSA" ]; then
    return 0
  fi
  cd "$OPERATOR_DIR"
  CVE_COUNT=`yq eval -r '.spec.data.releaseNotes.cves | length' "$RELEASE_YAML" 2>/dev/null || echo 0`
  if [ "${CVE_COUNT:-0}" -gt 0 ]; then
    return 0
  fi
  echo ""
  echo "*** RHSA requires at least one CVE in releaseNotes.cves."
  echo "*** Add CVEs, or switch advisory type to RHBA/RHEA (no cves section)."
  printf "Switch advisory type? [y/N] (n = abort): "
  read YN || true
  case "$YN" in
    [Yy]*)
      echo "    2) RHBA  3) RHEA"
      printf "Choose [2/3]: "
      read CHOICE || true
      case "$CHOICE" in
        3) ADVISORY_TYPE=RHEA;;
        *) ADVISORY_TYPE=RHBA;;
      esac
      yq eval -i ".spec.data.releaseNotes.type = \"$ADVISORY_TYPE\"" "$RELEASE_YAML"
      yq eval -i 'del(.spec.data.releaseNotes.cves)' "$RELEASE_YAML"
      yq eval -i \
        '.spec.data.releaseNotes.references |= map(select(. != "https://access.redhat.com/security/updates/classification"))' \
        "$RELEASE_YAML"
      echo "*** Advisory type is now $ADVISORY_TYPE (cves section removed)"
      ;;
    *)
      echo "*** Aborted — RHSA with empty cves"
      exit 1
      ;;
  esac
}

# Use default catalog URLs (no prompt). Override via PROD_CATALOG_URL / STAGE_CATALOG_URL.
resolveCatalogUrls()
{
  PROD_URL="${PROD_CATALOG_URL:-$DEFAULT_PROD_URL}"
  STAGE_URL="${STAGE_CATALOG_URL:-$DEFAULT_STAGE_URL}"
  echo ""
  echo "*** Catalog URLs for update-release-cves.py"
  echo "*** Prod (image being replaced):  $PROD_URL"
  echo "*** Stage (image being released): $STAGE_URL"
}

# catalog.stage.redhat.com is PAC-routed to corp squid; curl does not read proxy.pac.
# Export https_proxy so preflight + update-release-cves.py (curl -fsSL) use it.
# Precedence: CATALOG_HTTPS_PROXY (explicit override) > existing https_proxy/ALL_PROXY > corp squid default.
ensureCatalogProxy()
{
  case "$-" in
    *x*) PROXY_TRACE_WAS_X=1; set +x ;;
    *) PROXY_TRACE_WAS_X= ;;
  esac
  if [ -n "${CATALOG_HTTPS_PROXY:-}" ]; then
    CATALOG_PROXY="$CATALOG_HTTPS_PROXY"
    export https_proxy="$CATALOG_PROXY"
    export HTTPS_PROXY="$CATALOG_PROXY"
    export http_proxy="$CATALOG_PROXY"
    export HTTP_PROXY="$CATALOG_PROXY"
    echo "*** Catalog proxy from CATALOG_HTTPS_PROXY: $(sanitizeProxyForLog "$CATALOG_PROXY")"
    [ -n "$PROXY_TRACE_WAS_X" ] && set -x
    return 0
  fi
  if [ -n "${https_proxy:-${HTTPS_PROXY:-${ALL_PROXY:-${all_proxy:-}}}}" ]; then
    ACTIVE_PROXY="${https_proxy:-${HTTPS_PROXY:-${ALL_PROXY:-$all_proxy}}}"
    echo "*** Using existing proxy from environment: $(sanitizeProxyForLog "$ACTIVE_PROXY")"
    echo "*** (Set CATALOG_HTTPS_PROXY to override https_proxy/ALL_PROXY for catalog only.)"
    [ -n "$PROXY_TRACE_WAS_X" ] && set -x
    return 0
  fi
  # From Red Hat PAC: dnsDomainIs(host, "catalog.stage.redhat.com") → squid.corp.redhat.com:3128
  CATALOG_PROXY="http://squid.corp.redhat.com:3128"
  export https_proxy="$CATALOG_PROXY"
  export HTTPS_PROXY="$CATALOG_PROXY"
  export http_proxy="$CATALOG_PROXY"
  export HTTP_PROXY="$CATALOG_PROXY"
  echo "*** Catalog proxy: $(sanitizeProxyForLog "$CATALOG_PROXY")"
  echo "*** (PAC file routes catalog.stage.redhat.com here; curl cannot use proxy.pac.)"
  echo "*** Override with CATALOG_HTTPS_PROXY (wins over https_proxy) if needed."
  [ -n "$PROXY_TRACE_WAS_X" ] && set -x
}

# Stage catalog is often VPN/corp-network only ("Preprod Lockdown").
explainCatalogFetchFailure()
{
  if ! grep -q "403\|Access Denied\|Preprod Lockdown\|curl failed" "$UPDATER_LOG" 2>/dev/null; then
    return 1
  fi
  echo ""
  echo "*** Catalog fetch returned 403 (common for catalog.stage.redhat.com)."
  echo "*** Stage catalog is behind Red Hat preprod lockdown — connect VPN / corp network."
  return 0
}

# After updater failure: retry in-place (e.g. after connecting VPN) or continue.
offerCveUpdaterRetry()
{
  echo ""
  echo "*** Connect to Red Hat VPN (or corp network) if needed, then retry."
  printf "Retry catalog CVE updater now? [Y/n]: "
  read YN || true
  case "$YN" in
    [Nn]*)
      return 1
      ;;
    *)
      runCveUpdater
      return $?
      ;;
  esac
}

# Quick connectivity check before invoking the updater.
preflightCatalogUrls()
{
  STAGE_HOST=`echo "$STAGE_URL" | sed -n 's|^https://\([^/]*\).*|\1|p'`
  if [ -z "$STAGE_HOST" ]; then
    return 0
  fi
  # Same host the updater will hit (via update-release-cves.py → curl -fsSL).
  # Use -L: via squid the root URL redirects (307 → /en).
  STAGE_PROBE="https://${STAGE_HOST}/"
  STAGE_CODE=`curl -sS -L -o /dev/null -w "%{http_code}" --max-time 20 \
    "$STAGE_PROBE" 2>/dev/null` || STAGE_CODE=000
  if [ "$STAGE_CODE" = "403" ] || [ "$STAGE_CODE" = "000" ]; then
    echo ""
    echo "*** Stage catalog probe failed: ${STAGE_PROBE} → HTTP ${STAGE_CODE}"
    echo "*** Retry with VPN/corp network; curl uses https_proxy from the environment (credentials omitted from this log)."
    echo "*** Example: curl -sS -L -o /dev/null -w '%{http_code}\\n' --max-time 20 '${STAGE_PROBE}'"
    if [ "$STAGE_CODE" = "403" ]; then
      echo "*** Direct access returns Preprod Lockdown; need corp squid (see ensureCatalogProxy)."
      echo "*** PAC: https://nexus.corp.redhat.com/repository/endpointsystems-raw-releases/proxy.pac/proxy.pac"
    else
      echo "*** No HTTP response. Check VPN and that squid.corp.redhat.com:3128 is reachable."
    fi
    return 1
  fi
  echo "*** Stage catalog probe OK (HTTP ${STAGE_CODE})"
  return 0
}

# Run updater; on empty staging inventory, offer --confirm-clean-stage.
runCveUpdater()
{
  cd "$OPERATOR_DIR"
  UPDATER="./releases/scripts/update-release-cves.py"

  if [ ! -x "$UPDATER" ] && [ ! -f "$UPDATER" ]; then
    echo "*** Missing $UPDATER in operator clone"
    return 1
  fi

  resolveCatalogUrls
  ensureCatalogProxy

  if ! preflightCatalogUrls; then
    offerCveUpdaterRetry && return 0
    echo "*** Skipping catalog CVE updater for this run."
    return 1
  fi

  EXTRA=
  if [ -n "$CONFIRM_CLEAN_STAGE" ]; then
    EXTRA="$CONFIRM_CLEAN_STAGE"
  fi

  echo "\n*** CVE updater dry-run..."
  set +e
  python3 "$UPDATER" --dry-run --component "$COMPONENT" $EXTRA \
    "$PROD_URL" "$STAGE_URL" "$RELEASE_YAML" > "$UPDATER_LOG" 2>&1
  RC=$?
  set -e
  cat "$UPDATER_LOG"

  if [ $RC -ne 0 ]; then
    if grep -q "empty" "$UPDATER_LOG" && grep -qi "confirm-clean-stage\|staging inventory" "$UPDATER_LOG"; then
      echo ""
      echo "*** Staging CVE inventory appears empty. After verifying scans are clean,"
      echo "*** you can retry with --confirm-clean-stage for each architecture."
      printf "Retry with --confirm-clean-stage amd64 and arm64? [y/N]: "
      read YN || true
      case "$YN" in
        [Yy]*)
          CONFIRM_CLEAN_STAGE="--confirm-clean-stage amd64 --confirm-clean-stage arm64"
          runCveUpdater
          return $?
          ;;
        *)
          offerCveUpdaterRetry
          return $?
          ;;
      esac
    fi
    explainCatalogFetchFailure || true
    echo "*** CVE updater dry-run failed"
    offerCveUpdaterRetry
    return $?
  fi

  # Always apply to the temp checkout so dry-run advisory/RHSA checks see real CVEs.
  # Push / PR / oc create remain gated on DRY_RUN elsewhere.
  echo "\n*** Applying CVE updater..."
  set +e
  python3 "$UPDATER" --component "$COMPONENT" $EXTRA \
    "$PROD_URL" "$STAGE_URL" "$RELEASE_YAML" > "$UPDATER_LOG" 2>&1
  RC=$?
  set -e
  cat "$UPDATER_LOG"
  if [ $RC -ne 0 ]; then
    explainCatalogFetchFailure || true
    echo "*** CVE updater apply failed"
    offerCveUpdaterRetry
    return $?
  fi
}

showCveSummary()
{
  cd "$OPERATOR_DIR"

  echo "\n*** CVEs currently in ${RELEASE_YAML}:"
  KEYS=`yq eval -r '.spec.data.releaseNotes.cves[].key // ""' "$RELEASE_YAML"` || {
    echo "*** yq failed reading CVE keys from $RELEASE_YAML"
    exit 1
  }
  if [ -z "$KEYS" ]; then
    echo "    (none)"
  else
    echo "$KEYS" | sed 's/^/    /'
  fi

  if [ -f "$UPDATER_LOG" ] && grep -q "Still flagged in staging" "$UPDATER_LOG"; then
    echo ""
    echo "*** Still flagged on stage (excluded by updater — often stage security lag):"
    grep "Still flagged in staging" "$UPDATER_LOG" | sed 's/^/    /'
    echo "*** If those are fixed but still listed on stage, include their Vulnerability Jiras."
  fi
}

# Merge CVE entries into releaseNotes.cves and references.
# $1: JSON array of {"key","packages"} objects (packages required when known).
# Accumulates into MANUAL_CVES (Jira Vulnerability adds beyond the catalog updater).
mergeManualCves()
{
  cd "$OPERATOR_DIR"
  ENTRIES_JSON="$1"

  if [ -z "$ENTRIES_JSON" ] || [ "$ENTRIES_JSON" = "[]" ]; then
    return 0
  fi

  ADDED_NOW=`CVE_URL_PREFIX="$CVE_URL_PREFIX" COMPONENT="$COMPONENT" RELEASE_YAML="$RELEASE_YAML" CVE_ENTRIES="$ENTRIES_JSON" python3 - <<'PY'
import json, os, re, subprocess, sys, tempfile
from pathlib import Path

path = Path(os.environ["RELEASE_YAML"])
component = os.environ["COMPONENT"]
prefix = os.environ["CVE_URL_PREFIX"]
entries = json.loads(os.environ["CVE_ENTRIES"])
cve_re = re.compile(r"^CVE-\d{4}-\d{4,}$", re.I)

doc = json.loads(subprocess.check_output(["yq", "eval", "-o=json", ".", str(path)], text=True))
notes = doc["spec"]["data"]["releaseNotes"]
cves = list(notes.get("cves") or [])
existing = {entry["key"] for entry in cves}
added = 0
missing_pkgs = 0

for item in entries:
    key = (item.get("key") or "").upper()
    if not cve_re.match(key):
        continue
    if key in existing:
        print(f"*** Already present, skipping: {key}", file=sys.stderr)
        continue
    packages = [pkg for pkg in (item.get("packages") or []) if isinstance(pkg, str) and pkg.strip()]
    packages = sorted(set(packages))
    if not packages:
        missing_pkgs += 1
    cves.append({"key": key, "component": component, "packages": packages})
    existing.add(key)
    added += 1
    pkg_note = ", ".join(packages) if packages else "(none)"
    print(f"*** Added manual CVE: {key} (packages: {pkg_note})", file=sys.stderr)

refs = list(notes.get("references") or [])
other = [ref for ref in refs if not ref.startswith(prefix)]
cve_urls = [prefix + entry["key"] for entry in cves]
notes["cves"] = cves
notes["references"] = ([other[0]] + cve_urls + other[1:]) if other else cve_urls

fields = {"cves": notes["cves"], "references": notes["references"]}
with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as handle:
    json.dump(fields, handle)
    fields_path = handle.name

try:
    updated = subprocess.check_output(
        [
            "yq",
            "eval-all",
            'select(fileIndex == 0) as $r | select(fileIndex == 1) as $n | $r | '
            '.spec.data.releaseNotes.cves = ($n.cves | (... style = "")) | '
            '.spec.data.releaseNotes.references = ($n.references | (... style = ""))',
            str(path),
            fields_path,
        ],
        text=True,
    )
finally:
    os.unlink(fields_path)

path.write_text(updated, encoding="utf-8")
if missing_pkgs:
    print(
        f"*** Warning: {missing_pkgs} manually added CVE(s) have empty packages[]; fill before merge.",
        file=sys.stderr,
    )
print(added)
PY
`
  MANUAL_CVES=`expr ${MANUAL_CVES:-0} + ${ADDED_NOW:-0}`
}

# $1 = cves | pr — controls the prompt text. Sets JIRA_KEYS.
promptJiraKeys()
{
  PURPOSE="${1:-cves}"
  echo ""
  case "$PURPOSE" in
    pr)
      stepBanner "Jira keys for the PR description"
      echo "*** Optional. Linked in the PR body (not required for oc create)."
      echo "*** Example: COST-8705 COST-8633 — leave blank to skip."
      if [ -n "$JIRA_KEYS" ]; then
        echo "*** Already collected: $JIRA_KEYS"
        printf "Keep these for the PR? [Y/n]: "
        read YN || true
        case "$YN" in
          [Nn]*)
            ;;
          *)
            echo "*** Jira: $JIRA_KEYS"
            return 0
            ;;
        esac
      fi
      ;;
    *)
      stepBanner "Jira issues fixed by this release (optional)"
      echo "*** Optional when the catalog updater already filled CVEs."
      echo "*** Use for bugs, features, and/or Vulnerability tickets (COST-NNNN)."
      echo "*** Written to releaseNotes.issues.fixed; also used if advisory type is still unknown."
      echo "*** Example: COST-8705 COST-8633 — leave blank to skip."
      ;;
  esac
  printf "Jira: "
  read JIRA_IN || true

  NORMALIZED=
  for TOKEN in `echo "$JIRA_IN" | tr ',;' '  '`
  do
    [ -z "$TOKEN" ] && continue
    KEY=`echo "$TOKEN" | tr '[:lower:]' '[:upper:]' | sed -n 's/.*\(COST-[0-9][0-9]*\).*/\1/p'`
    if [ -z "$KEY" ]; then
      echo "*** Skipping unrecognized token: $TOKEN"
      continue
    fi
    NORMALIZED="$NORMALIZED $KEY"
  done
  JIRA_KEYS=`echo $NORMALIZED`
  if [ -n "$JIRA_KEYS" ]; then
    echo "*** Jira: $JIRA_KEYS"
  else
    echo "*** No Jira keys"
  fi
}

# Seed JIRA_KEYS from releaseNotes.issues.fixed when reopening a PR.
seedJiraKeysFromYaml()
{
  if [ -n "$JIRA_KEYS" ]; then
    return 0
  fi
  cd "$OPERATOR_DIR"
  JIRA_KEYS=`yq eval -r '.spec.data.releaseNotes.issues.fixed[].id // ""' "$RELEASE_YAML"` || {
    echo "*** yq failed reading issues.fixed from $RELEASE_YAML"
    exit 1
  }
  JIRA_KEYS=`printf '%s\n' "$JIRA_KEYS" | tr '\n' ' '`
  JIRA_KEYS=`echo $JIRA_KEYS`
}

# Resolve Jira auth from env. Sets JIRA_USER and JIRA_TOKEN when available.
# Caller must disableJiraTracing before this and keep it off through token use.
resolveJiraAuth()
{
  JIRA_USER="${JIRA_EMAIL:-${JIRA_USER_EMAIL:-${ATLASSIAN_EMAIL:-${JIRA_USER:-}}}}"
  JIRA_TOKEN="${JIRA_API_TOKEN:-${ATLASSIAN_API_TOKEN:-${JIRA_TOKEN:-}}}"
  if [ -n "$JIRA_USER" ] && [ -n "$JIRA_TOKEN" ]; then
    return 0
  fi
  return 1
}

# Fetch CVE + package from Vulnerability Jiras into JIRA_CVES_FILE (JSON array).
fetchCvesFromJira()
{
  echo '[]' > "$JIRA_CVES_FILE"
  if [ -z "$JIRA_KEYS" ]; then
    return 0
  fi
  requireJiraHttps
  disableJiraTracing
  if ! resolveJiraAuth; then
    restoreJiraTracing
    echo "*** Jira credentials not set (JIRA_EMAIL or JIRA_USER_EMAIL + JIRA_API_TOKEN); skipping CVE lookup from Jira."
    return 0
  fi

  echo "\n*** Reading CVE IDs and packages from Jira..."
  for KEY in $JIRA_KEYS
  do
    ISSUE_JSON=`jiraCurl -fsSL -u "${JIRA_USER}:${JIRA_TOKEN}" \
      "${JIRA_BASE_URL}/rest/api/3/issue/${KEY}?fields=summary,labels,customfield_10667,customfield_10632" 2>/dev/null` || ISSUE_JSON=

    if [ -z "$ISSUE_JSON" ]; then
      echo "*** Could not fetch $KEY"
      continue
    fi

    ENTRY=`printf '%s\n' "$ISSUE_JSON" | jq -c '
      def cve_id:
        (.fields.customfield_10667 // empty)
        | if . == "" or . == null then empty else . end;
      def cve_from_labels:
        ((.fields.labels // [])[] | select(test("^CVE-[0-9]{4}-[0-9]+$"))) // empty;
      def cve_from_summary:
        ((.fields.summary // "") | capture("(?<c>CVE-[0-9]{4}-[0-9]+)"; "i") | .c) // empty;
      def pkg_field:
        (.fields.customfield_10632 // empty)
        | if . == "" or . == null then empty else . end;
      def pkg_from_summary:
        # "CVE-… <stream>: <package>: …"
        ((.fields.summary // "")
          | capture("CVE-[0-9]{4}-[0-9]+[^:]*: *(?<pkg>[^:]+):"; "i")
          | .pkg
          | gsub("^ +| +$";"")) // empty;
      def all_cves:
        [cve_id, cve_from_labels, cve_from_summary]
        | unique
        | map(select(. != null and . != ""));
      (pkg_field // pkg_from_summary // "") as $pkg |
      all_cves
      | map({
          key: (. | ascii_upcase),
          packages: (if ($pkg | length) > 0 then [$pkg] else [] end)
        })
    '` || ENTRY=

    if [ -z "$ENTRY" ] || [ "$ENTRY" = "null" ] || [ "$ENTRY" = "[]" ]; then
      echo "*** $KEY → no CVE ID found"
      continue
    fi

    printf '%s\n' "$ENTRY" | jq -c '.[]' | while read -r ONE; do
      CVE=`printf '%s\n' "$ONE" | jq -r .key`
      PKG=`printf '%s\n' "$ONE" | jq -r '.packages[0] // empty'`
      if [ -n "$PKG" ]; then
        echo "*** $KEY → $CVE (package: $PKG)"
      else
        echo "*** $KEY → $CVE (package: unknown)"
      fi
    done

    jq --argjson e "$ENTRY" '. + $e' "$JIRA_CVES_FILE" > "$JIRA_CVES_FILE.tmp" \
      && mv "$JIRA_CVES_FILE.tmp" "$JIRA_CVES_FILE"
  done
  restoreJiraTracing
}

# Offer CVEs discovered from Jira that are missing from the Release YAML.
promptJiraCves()
{
  fetchCvesFromJira
  if [ ! -s "$JIRA_CVES_FILE" ] || [ "`cat "$JIRA_CVES_FILE"`" = "[]" ]; then
    return 0
  fi

  cd "$OPERATOR_DIR"
  MISSING_JSON=`CVE_ENTRIES_FILE="$JIRA_CVES_FILE" RELEASE_YAML="$RELEASE_YAML" python3 - <<'PY'
import json, os, subprocess, sys
from pathlib import Path

entries = json.loads(Path(os.environ["CVE_ENTRIES_FILE"]).read_text(encoding="utf-8"))
doc = json.loads(subprocess.check_output(
    ["yq", "eval", "-o=json", ".", os.environ["RELEASE_YAML"]], text=True))
existing = {e["key"] for e in (doc["spec"]["data"]["releaseNotes"].get("cves") or [])}
missing = []
for entry in entries:
    key = entry.get("key")
    if not key:
        continue
    if key in existing:
        print(f"*** Already in YAML: {key}", file=sys.stderr, flush=True)
        continue
    missing.append(entry)
print(json.dumps(missing))
PY
`
  if [ -z "$MISSING_JSON" ] || [ "$MISSING_JSON" = "[]" ]; then
    echo "*** All Jira CVEs are already in the Release YAML"
    return 0
  fi

  echo ""
  echo "*** CVEs from Jira not in the YAML yet:"
  printf '%s\n' "$MISSING_JSON" | jq -r '.[] | "    \(.key)  packages: \((.packages // []) | join(", ") | if . == "" then "(none)" else . end)"'
  printf "Add these to the Release YAML? [Y/n]: "
  read YN || true
  case "$YN" in
    [Nn]*)
      return 0
      ;;
  esac

  # Always merge into the temp checkout so dry-run RHSA validation sees accepted CVEs.
  mergeManualCves "$MISSING_JSON"
}

# Optional direct CVE IDs/URLs when catalog and Jira missed a fix (plan: manual adds).
promptDirectCves()
{
  if [ "$ADVISORY_TYPE" != "RHSA" ]; then
    return 0
  fi
  echo ""
  echo "*** Add any CVE IDs not captured by catalog or Jira? (optional)"
  echo "*** Example: CVE-2024-1234 https://access.redhat.com/security/cve/CVE-2024-5678"
  printf "CVEs (blank to skip): "
  read CVE_LINE || true
  if [ -z "$CVE_LINE" ]; then
    return 0
  fi

  ENTRIES_JSON=`CVE_LINE="$CVE_LINE" python3 - <<'PY'
import json, os, re
text = os.environ.get("CVE_LINE", "")
ids = re.findall(r"CVE-\d{4}-\d{4,}", text, flags=re.I)
seen = set()
out = []
for raw in ids:
    key = raw.upper()
    if key in seen:
        continue
    seen.add(key)
    out.append({"key": key, "packages": []})
print(json.dumps(out))
PY
`
  if [ -z "$ENTRIES_JSON" ] || [ "$ENTRIES_JSON" = "[]" ]; then
    echo "*** No CVE-YYYY-NNNN IDs found in input"
    return 0
  fi
  mergeManualCves "$ENTRIES_JSON"
}

createCommitMessage()
{
cat <<- EEOOFF > $MSG_FILE
Release ${SNAPSHOT} (${ADVISORY_TYPE:-RHSA})

Quay push SHA: ${QUAY_SHA:-unknown}
EEOOFF
}

createPullRequestBody()
{
  cd "$OPERATOR_DIR"
  if [ -z "$ADVISORY_TYPE" ]; then
    ADVISORY_TYPE=`yq eval -r '.spec.data.releaseNotes.type // "RHSA"' "$RELEASE_YAML" 2>/dev/null` || ADVISORY_TYPE=RHSA
  fi
  CVE_COUNT=`yq eval -r '.spec.data.releaseNotes.cves | length' "$RELEASE_YAML" 2>/dev/null || echo 0`
  PKG_COUNT=`yq eval -r '[.spec.data.releaseNotes.cves[].packages[]] | length' "$RELEASE_YAML" 2>/dev/null || echo 0`
  ISSUE_COUNT=`yq eval -r '.spec.data.releaseNotes.issues.fixed | length' "$RELEASE_YAML" 2>/dev/null || echo 0`

  {
    echo "## Jira"
    echo ""
    if [ -z "$JIRA_KEYS" ]; then
      echo "None"
    else
      for KEY in $JIRA_KEYS
      do
        echo "[${KEY}](${JIRA_BASE_URL}/browse/${KEY})"
      done
    fi
    echo ""
    echo "## Summary"
    echo ""
    echo "- Prepare the ${ADVISORY_TYPE} for snapshot \`${SNAPSHOT}\` using the \`${RELEASE_PLAN}\` release plan."
    if [ "${ISSUE_COUNT:-0}" -gt 0 ] 2>/dev/null; then
      echo "- Include ${ISSUE_COUNT} fixed issue(s) in releaseNotes.issues.fixed."
    fi
    if [ "$ADVISORY_TYPE" = "RHSA" ]; then
      echo "- Include ${CVE_COUNT} CVEs with ${PKG_COUNT} affected package entries."
      if [ -n "$MANUAL_CVES" ] && [ "$MANUAL_CVES" -gt 0 ]; then
        echo "- ${MANUAL_CVES} CVE(s) were added from Jira beyond the catalog updater."
      fi
    else
      echo "- No cves section (${ADVISORY_TYPE} advisory)."
    fi
  } > "$BODY_FILE"
}

configGitUser()
{
  cd "$OPERATOR_DIR"

  EMAIL=`git config --global user.email 2>/dev/null` || EMAIL=
  NAME=`git config --global user.name 2>/dev/null` || NAME=
  if [ -z "$EMAIL" ]; then
    EMAIL=`gh api user --jq .email 2>/dev/null` || EMAIL=
  fi
  if [ -z "$EMAIL" ] || [ "$EMAIL" = "null" ]; then
    LOGIN=`gh api user --jq .login 2>/dev/null` || LOGIN=koku-ui
    EMAIL="${LOGIN}@users.noreply.github.com"
  fi
  if [ -z "$NAME" ]; then
    NAME=`gh api user --jq .name 2>/dev/null` || NAME=
    if [ -z "$NAME" ] || [ "$NAME" = "null" ]; then
      NAME=`gh api user --jq .login 2>/dev/null` || NAME=koku-ui
    fi
  fi

  git config --local user.email "$EMAIL"
  git config --local user.name "$NAME"
}

# Always branch from latest upstream/main so the PR is one commit on tip of main.
ensureReleaseBranch()
{
  cd "$OPERATOR_DIR"
  configGitUser
  configureForkRemotes

  BRANCH="release-${SNAPSHOT}"
  ORIGIN_HAD_BRANCH=
  ORIGIN_BRANCH_OID=

  echo "\n*** Fetching upstream/${MAIN_BRANCH}..."
  git fetch upstream "$MAIN_BRANCH"

  # Capture fork tip once for force-with-lease; do not refresh this OID before push.
  ORIGIN_BRANCH_OID=`git ls-remote origin "refs/heads/${BRANCH}" 2>/dev/null | awk '{print $1; exit}'` || ORIGIN_BRANCH_OID=
  if [ -n "$ORIGIN_BRANCH_OID" ]; then
    ORIGIN_HAD_BRANCH=true
    echo "*** Fork already has origin/${BRANCH} at ${ORIGIN_BRANCH_OID}; recreating from upstream/${MAIN_BRANCH} (clean PR)."
    git fetch origin "$BRANCH" 2>/dev/null || true
  fi

  if git ls-remote --exit-code --heads upstream "$BRANCH" >/dev/null 2>&1; then
    echo "*** Note: upstream also has ${BRANCH}; PR will still target ${MAIN_BRANCH} via gh."
  fi

  git checkout -B "$BRANCH" "upstream/${MAIN_BRANCH}"
  echo "*** On branch $BRANCH (based on upstream/${MAIN_BRANCH})"
}

commitAndPush()
{
  cd "$OPERATOR_DIR"
  configureForkRemotes

  if [ ! -f "$RELEASE_YAML" ]; then
    echo "*** Missing $RELEASE_YAML on branch $BRANCH"
    exit 1
  fi

  if git status --porcelain -- "$RELEASE_YAML" | grep -q .; then
    git add "$RELEASE_YAML"
    createCommitMessage
    git commit -F "$MSG_FILE"
  else
    echo "*** No uncommitted changes for $RELEASE_YAML"
  fi

  if [ "$UPDATE_FORK_MAIN" = true ]; then
    updateForkMain
  fi

  echo "\n*** Pushing $BRANCH to fork (origin)..."
  echo "*** Branch is rebased onto upstream/${MAIN_BRANCH}; force-with-lease keeps a clean 1-commit PR."
  if [ -n "$ORIGIN_BRANCH_OID" ]; then
    echo "*** Lease expects origin/${BRANCH} still at ${ORIGIN_BRANCH_OID} (observed at prepare)."
    if ! git push -u --force-with-lease="refs/heads/${BRANCH}:${ORIGIN_BRANCH_OID}" origin "$BRANCH"; then
      echo "*** Lease rejected: origin/${BRANCH} changed since prepare."
      echo "*** Another writer updated the fork branch. Reconcile that tip and re-run prepare; not force-pushing."
      exit 1
    fi
  else
    if ! git push -u origin "$BRANCH"; then
      echo "*** Push failed (branch may have been created concurrently). Reconcile and retry; not force-pushing."
      exit 1
    fi
  fi

  git branch --set-upstream-to="origin/${BRANCH}" "$BRANCH" 2>/dev/null || true
}

# Next unused metadata.name: <snapshot>-prod-N (Release spec is immutable).
nextReleaseAttemptName()
{
  ATTEMPT=1
  while true
  do
    CANDIDATE="${SNAPSHOT}-prod-${ATTEMPT}"
    if ! oc get release "$CANDIDATE" -n "$NAMESPACE" >/dev/null 2>&1; then
      echo "$CANDIDATE"
      return 0
    fi
    ATTEMPT=`expr $ATTEMPT + 1`
    if [ "$ATTEMPT" -gt 50 ]; then
      echo "*** Too many existing Release attempts for ${SNAPSHOT}" >&2
      return 1
    fi
  done
}

# Set metadata.name in the Release YAML and RELEASE_NAME.
setReleaseNameInYaml()
{
  RELEASE_NAME="$1"
  yq eval -i ".metadata.name = \"$RELEASE_NAME\"" "$RELEASE_YAML"
  echo "*** Release metadata.name: $RELEASE_NAME"
}

# Require active oc server to match KONFLUX_API before Release create.
ensureKonfluxServer()
{
  if ! oc whoami >/dev/null 2>&1; then
    echo ""
    echo "*** Not logged in to oc. Run:"
    echo "    oc login --web $KONFLUX_API"
    printf "Open login now? [Y/n]: "
    read YN || true
    case "$YN" in
      [Nn]*)
        echo "*** Skipping oc create (login required)"
        return 1
        ;;
      *)
        oc login --web "$KONFLUX_API"
        ;;
    esac
  fi

  ACTIVE_SERVER=`oc whoami --show-server 2>/dev/null` || ACTIVE_SERVER=
  if [ "$ACTIVE_SERVER" = "$KONFLUX_API" ]; then
    return 0
  fi

  echo ""
  echo "*** Active oc server does not match Konflux API."
  echo "*** Active:   ${ACTIVE_SERVER:-unknown}"
  echo "*** Expected: $KONFLUX_API"
  printf "Log in to the expected Konflux API now? [Y/n]: "
  read YN || true
  case "$YN" in
    [Nn]*)
      echo "*** Skipping oc create (wrong cluster)"
      return 1
      ;;
  esac
  oc login --web "$KONFLUX_API"
  ACTIVE_SERVER=`oc whoami --show-server 2>/dev/null` || ACTIVE_SERVER=
  if [ "$ACTIVE_SERVER" != "$KONFLUX_API" ]; then
    echo "*** Still on ${ACTIVE_SERVER:-unknown}; refusing oc create."
    return 1
  fi
  return 0
}

# Konflux step 4: oc create (not apply) — Release spec cannot be updated.
# Retries use a new metadata.name (...-prod-2, ...-prod-3, ...).
applyReleaseOc()
{
  cd "$OPERATOR_DIR"

  if [ -n "$DRY_RUN" ]; then
    echo "*** Dry run: skipping oc create for $RELEASE_YAML"
    return 0
  fi

  if [ -z "$RELEASE_NAME" ]; then
    RELEASE_NAME=`yq eval -r '.metadata.name // ""' "$RELEASE_YAML"` || {
      echo "*** yq failed reading metadata.name from $RELEASE_YAML"
      exit 1
    }
  fi
  if [ -z "$RELEASE_NAME" ]; then
    RELEASE_NAME="${SNAPSHOT}-prod-1"
    setReleaseNameInYaml "$RELEASE_NAME"
  fi

  stepBanner "oc create — start/monitor the Konflux Release (not creating a PR)"
  echo "*** Do this after YAML review, and before merging the PR."
  echo "*** Konflux forbids updating an existing Release spec — use oc create."
  echo "*** Retries need a new metadata.name (…-prod-2, …-prod-3, …)."
  echo "*** Expected API: $KONFLUX_API"
  echo "*** Expected project: $NAMESPACE"
  echo "*** Release: $RELEASE_NAME"
  echo "*** File: $RELEASE_YAML"

  ensureKonfluxServer || return 0

  echo ""
  echo "*** Cluster:"
  oc whoami --show-server
  echo "*** Current project:"
  oc project

  CUR_PROJECT=`oc project -q 2>/dev/null` || CUR_PROJECT=
  if [ "$CUR_PROJECT" != "$NAMESPACE" ]; then
    echo ""
    echo "*** Switching to project $NAMESPACE..."
    oc project "$NAMESPACE"
  fi

  if oc get release "$RELEASE_NAME" -n "$NAMESPACE" >/dev/null 2>&1; then
    echo ""
    echo "*** Release ${RELEASE_NAME} already exists (spec is immutable)."
    echo "*** Current status:"
    oc get release "$RELEASE_NAME" -n "$NAMESPACE" || true
    NEXT_NAME=`nextReleaseAttemptName` || return 1
    printf "Create a new attempt as ${NEXT_NAME}? [Y/n]: "
    read YN || true
    case "$YN" in
      [Nn]*)
        echo "*** Skipping oc create. Inspect with:"
        echo "    oc get release ${RELEASE_NAME} -o yaml"
        return 0
        ;;
    esac
    setReleaseNameInYaml "$NEXT_NAME"
  fi

  echo ""
  printf "Run: oc create -f ${RELEASE_YAML} ? [Y/n]: "
  read YN || true
  case "$YN" in
    [Nn]*)
      echo "*** Skipping oc create"
      return 0
      ;;
  esac

  echo "\n*** Creating Release ${RELEASE_NAME}..."
  set +e
  CREATE_OUT=`oc create -f "$RELEASE_YAML" 2>&1`
  CREATE_RC=$?
  set -e
  echo "$CREATE_OUT"

  if [ $CREATE_RC -ne 0 ]; then
    if echo "$CREATE_OUT" | grep -qi 'AlreadyExists\|already exists'; then
      echo "*** Name collided; picking next attempt..."
      NEXT_NAME=`nextReleaseAttemptName` || return 1
      setReleaseNameInYaml "$NEXT_NAME"
      printf "Retry: oc create -f ${RELEASE_YAML} as ${RELEASE_NAME}? [Y/n]: "
      read YN || true
      case "$YN" in
        [Nn]*)
          echo "*** Skipping oc create"
          return 0
          ;;
      esac
      oc create -f "$RELEASE_YAML"
    else
      echo "*** oc create failed"
      return 1
    fi
  fi

  echo "\n*** Release status:"
  oc get release "$RELEASE_NAME" -n "$NAMESPACE" || true
  echo ""
  echo "*** Full status: oc get release ${RELEASE_NAME} -o yaml"
  echo "*** Konflux UI: ${KONFLUX_APP}/releases"
  printVerifyProductionGuidance
}

# On-prem release process step 5 — how to confirm the image landed in production.
printVerifyProductionGuidance()
{
  ARTIFACTS_URL="${KONFLUX_APP}/releases/${RELEASE_NAME}/artifacts"
  stepBanner "Verify production availability (after the Release succeeds)"
  cat <<- EEOOFF
*** Wait until the Konflux Release ${RELEASE_NAME} reaches a successful state, then:

1. Open Release artifacts:
   ${ARTIFACTS_URL}

2. Open the Internal advisory URL (advisory.yaml under releng/advisories).
   Note the image tags listed there, for example:
     tags:
       - "0"
       - 0-<build-id>
       - "<build-id>"
       - <manifest-digest>
       - latest

3. Confirm the same tags on Red Hat Catalog (costmanagement-ui-rhel10):
   ${CATALOG_OVERVIEW_URL}
   - Use "+N more" / Additional tags to match the advisory tags (build id + digest).
   - "Updated …" should reflect a recent publish for this release.
   - The health index can lag; check the "Health index accurate" date, not only the score.

*** Monitor: oc get release ${RELEASE_NAME} -n ${NAMESPACE} -w
*** Konflux releases: ${KONFLUX_APP}/releases
*** Full process: ${ONPREM_RELEASE_PROCESS_URL}
EEOOFF
}

# Create or update the GitHub PR via gh (title + body). Do not rely on the compare URL UI.
createOrUpdatePullRequest()
{
  cd "$OPERATOR_DIR"
  stepBanner "Creating GitHub PR with gh (base ${MAIN_BRANCH})"

  HEAD_REF="${FORK_OWNER}:${BRANCH}"
  TITLE="Release ${SNAPSHOT}"

  seedJiraKeysFromYaml
  if [ -z "$JIRA_KEYS" ]; then
    promptJiraKeys pr
  else
    echo "*** Jira for PR body: $JIRA_KEYS"
  fi
  createPullRequestBody

  # gh pr list --head does not accept owner:branch; filter by fork owner after listing by branch.
  EXISTING_PR=`gh pr list --repo "$OPERATOR_UPSTREAM_REPO" --head "$BRANCH" --base "$MAIN_BRANCH" \
    --json url,headRepositoryOwner --jq \
    ".[] | select(.headRepositoryOwner.login == \"$FORK_OWNER\") | .url" 2>/dev/null | head -1` || EXISTING_PR=
  EXISTING_PR=`printf '%s' "$EXISTING_PR" | tr -d '\r'`

  if [ -n "$EXISTING_PR" ]; then
    echo "*** Updating existing pull request: $EXISTING_PR"
    if gh pr edit "$EXISTING_PR" --title "$TITLE" --body-file "$BODY_FILE"; then
      echo "*** ${EXISTING_PR}"
      return 0
    fi
    echo "*** gh pr edit failed; leaving existing PR as-is: $EXISTING_PR"
    return 1
  fi

  echo "*** Creating PR: ${HEAD_REF} → ${OPERATOR_UPSTREAM_REPO}:${MAIN_BRANCH}"
  set +e
  PR_URL=`gh pr create --repo "$OPERATOR_UPSTREAM_REPO" \
    --title "$TITLE" \
    --body-file "$BODY_FILE" \
    --base "$MAIN_BRANCH" \
    --head "$HEAD_REF" 2>"$TMP_DIR/gh-pr-create.err"`
  RC=$?
  set -e

  # gh prints https://github.com/org/repo/pull/N (not a compare URL).
  if [ $RC -eq 0 ] && [ -n "$PR_URL" ]; then
    PR_URL=`echo "$PR_URL" | tr -d '\r'`
    echo "*** ${PR_URL}"
    return 0
  fi

  echo "*** gh pr create failed:"
  cat "$TMP_DIR/gh-pr-create.err" 2>/dev/null || true
  echo "*** Retry: gh pr create --repo $OPERATOR_UPSTREAM_REPO --head $HEAD_REF --base $MAIN_BRANCH --title \"$TITLE\" --body-file <body>"
  return 1
}

# After push + PR: optional oc create.
promptNextActions()
{
  stepBanner "Prepare finished (branch pushed, PR created or attempted)."
  while true
  do
    echo ""
    echo "*** What do you want to do next?"
    echo "    1) oc create            — start Release on cluster (new name if retry)"
    echo "    2) Done                 — stop; re-run with -a for oc create only"
    printf "Choose [1/2]: "
    read CHOICE || true
    case "$CHOICE" in
      1)
        applyReleaseOc
        ;;
      2|q|Q|"")
        echo "*** Done. To create the Release later: sh scripts/release/release-service-operator.sh -a"
        return 0
        ;;
      *)
        echo "*** Enter 1 or 2"
        ;;
    esac
  done
}

runPrepare()
{
  stepBanner "Prepare: write Release YAML (advisory + issues + optional CVEs), push fork branch"
  echo "*** Follows on-prem release process step 3 (advisory type from content)."
  echo "*** This mode creates a PR after push; oc create is optional afterward."

  cloneOperator

  stepBanner "Quay SHA check (verification only)"
  getQuayLatestPushSHA || {
    echo "*** Continuing without Quay SHA (enter snapshot carefully)."
  }

  stepBanner "Snapshot name (identifies the Release YAML and branch)"
  promptSnapshot
  ensureReleaseBranch
  maybeReuseYaml

  if [ "$REUSE_YAML" = true ]; then
    echo "*** Skipping skeleton/CVE prompts (reusing existing YAML)"
    ADVISORY_TYPE=`yq eval -r '.spec.data.releaseNotes.type // ""' "$OPERATOR_DIR/$RELEASE_YAML"` || {
      echo "*** yq failed reading releaseNotes.type from $RELEASE_YAML"
      exit 1
    }
  else
    # Start as RHSA so the catalog updater has a cves section to fill.
    ADVISORY_TYPE=RHSA
    stepBanner "Write skeleton YAML (tentative RHSA for CVE updater)"
    resolveAuthor
    writeSkeletonYaml

    stepBanner "Catalog CVE updater (before Jira)"
    runCveUpdater || {
      echo "*** CVE updater failed or skipped. Jira Vulnerability tickets can still add CVEs."
    }
    showCveSummary

    promptJiraKeys issues
    finalizeAdvisoryType
    writeFixedIssues

    if [ "$ADVISORY_TYPE" = "RHSA" ]; then
      promptJiraCves
      promptDirectCves
      validateRhsaCves
    else
      stepBanner "${ADVISORY_TYPE}: cves section omitted"
    fi
  fi

  if [ -n "$DRY_RUN" ]; then
    KEEP_DIR=`mktemp -d "${TMPDIR:-/tmp}/${SCRIPT}-dry-run.XXXXXX"` || {
      echo "*** mktemp failed; cannot retain dry-run YAML"
      exit 1
    }
    KEEP_YAML="$KEEP_DIR/$(basename "$RELEASE_YAML")"
    cp "$OPERATOR_DIR/$RELEASE_YAML" "$KEEP_YAML"
    echo "\n*** Dry run complete. YAML retained at: $KEEP_YAML"
    echo "*** (Temp checkout is removed on exit; inspect the retained copy.)"
    echo "*** Skipped push, PR, and oc create."
    exit 0
  fi

  stepBanner "Commit and push fork branch"
  commitAndPush

  stepBanner "Open GitHub PR for review"
  createOrUpdatePullRequest || {
    echo "*** Continuing without a PR URL; you can create it with gh after fixing the error above."
  }

  promptNextActions
}

runApplyOnly()
{
  stepBanner "oc create only — no YAML rewrite/PR (bumps …-prod-N if name exists)"
  cloneOperator
  stepBanner "Which snapshot YAML should be created on the cluster?"
  promptSnapshot
  checkoutExistingRelease
  applyReleaseOc
}

# main()
{
  default
  set -e

  while getopts hanu c; do
    case $c in
      a) TASK=apply;;
      n) DRY_RUN=true;;
      u) UPDATE_FORK_MAIN=true;;
      h) usage; exit 0;;
      \?) usage; exit 1;;
    esac
  done

  # Portable signal names (dash rejects SIGINT/SIGTERM). INT/TERM exit so EXIT cleanup runs once.
  trap 'exit 130' INT
  trap 'exit 143' TERM
  trap cleanup EXIT

  echo "\n*** Releasing $COMPONENT via $OPERATOR...\n"

  promptTask
  if [ "$TASK" = "apply" ] && [ -n "$DRY_RUN" ]; then
    echo "*** -a (oc create only) cannot be combined with -n (dry run)."
    echo "*** Dry run is for prepare mode; use prepare + -n, or -a without -n."
    exit 1
  fi
  checkDeps

  case "$TASK" in
    apply)
      runApplyOnly
      ;;
    *)
      runPrepare
      ;;
  esac
}
