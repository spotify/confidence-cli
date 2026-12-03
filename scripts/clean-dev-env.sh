#!/usr/bin/env bash
#
# Resets the local dev environment to simulate a clean machine for testing.
# Usage: ./scripts/clean-dev-env.sh [--auth | --config | --mcp] [project-dir]
#
# Options:
#   --auth     Clean only auth credentials
#   --config   Clean only CLI configuration (IDE preference, project, etc.)
#   --mcp      Clean only MCP servers, permissions, and skills
#   (none)     Clean everything (default)
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

# --- Parse arguments ---

clean_auth=false
clean_config=false
clean_mcp=false
PROJECT_DIR="."

for arg in "$@"; do
  case "$arg" in
    --auth)   clean_auth=true ;;
    --config) clean_config=true ;;
    --mcp)    clean_mcp=true ;;
    -*)       echo "Unknown option: $arg"; exit 1 ;;
    *)        PROJECT_DIR="$arg" ;;
  esac
done

# Default: clean everything
if ! $clean_auth && ! $clean_config && ! $clean_mcp; then
  clean_auth=true
  clean_config=true
  clean_mcp=true
fi

config_dir="${CONFIDENCE_CONFIG_DIR:-$HOME/.config/confidence}"

removed=0

# --- Auth tokens ---

if $clean_auth; then
  credentials_file="$config_dir/credentials.json"
  profiles_dir="$config_dir/profiles"

  if [[ -f "$credentials_file" ]]; then
    rm "$credentials_file"
    echo "Removed $credentials_file"
    ((removed++)) || true
  fi

  if [[ -d "$profiles_dir" ]]; then
    rm -rf "$profiles_dir"
    echo "Removed $profiles_dir"
    ((removed++)) || true
  fi
fi

# --- CLI configuration ---

if $clean_config; then
  cli_config_file="$config_dir/config.json"

  if [[ -f "$cli_config_file" ]]; then
    rm "$cli_config_file"
    echo "Removed $cli_config_file"
    ((removed++)) || true
  fi
fi

# --- MCP-related cleanup ---

if $clean_mcp; then

  # --- Confidence MCP preference ---

  mcp_pref_file="$config_dir/mcp_preference"
  if [[ -f "$mcp_pref_file" ]]; then
    rm "$mcp_pref_file"
    echo "Removed $mcp_pref_file"
    ((removed++)) || true
  fi

  # --- Confidence AI plugin skills ---

  skills_dirs=("$config_dir/skills" "$PROJECT_DIR/.claude/skills" "$PROJECT_DIR/.cursor/skills" "$PROJECT_DIR/.agents/skills")
  confidence_skills=(
    analyze-project
    explore-metric
    instrument-events
    onboard-confidence
    onboard-confidence-dry-run
    setup-session-recording
    setup-warehouse
    setup-warehouse-bigquery
    setup-warehouse-databricks
    setup-warehouse-redshift
    setup-warehouse-snowflake
    migrate-eppo
    migrate-optimizely
    migrate-posthog
    migrate-statsig
  )

  for skills_dir in "${skills_dirs[@]}"; do
    for skill in "${confidence_skills[@]}"; do
      skill_dir="$skills_dir/$skill"
      if [[ -d "$skill_dir" ]]; then
        rm -rf "$skill_dir"
        echo "Removed skill $skill from $skills_dir"
        ((removed++)) || true
      fi
    done
  done

  # --- CLI-installed plugins ---

  plugin_name="confidence"
  marketplace_repo="spotify/confidence-ai-plugins"
  marketplace_name="confidence"

  # Claude Code: uninstall plugin (may be from official or custom marketplace)
  for scope in local project user; do
    if (cd "$PROJECT_DIR" && claude plugin uninstall "$plugin_name" --scope "$scope") >/dev/null 2>&1; then
      echo "Uninstalled Claude plugin ($scope scope)"
      ((removed++)) || true
    fi
  done
  if (cd "$PROJECT_DIR" && claude plugin marketplace remove "$marketplace_name") >/dev/null 2>&1; then
    echo "Removed Claude marketplace $marketplace_name"
    ((removed++)) || true
  fi

  # Codex: remove plugin and marketplace
  if codex plugin remove "$plugin_name@$marketplace_name" >/dev/null 2>&1; then
    echo "Removed Codex plugin"
    ((removed++)) || true
  fi
  if codex plugin marketplace remove "$marketplace_name" >/dev/null 2>&1; then
    echo "Removed Codex marketplace $marketplace_name"
    ((removed++)) || true
  fi

  # Grok Build: uninstall plugin and remove the marketplace it was installed from
  if command -v grok >/dev/null 2>&1; then
    if grok plugin uninstall "$plugin_name" --confirm >/dev/null 2>&1; then
      echo "Uninstalled Grok plugin"
      ((removed++)) || true
    fi
    grok_marketplace=$(grok plugin marketplace list --json 2>/dev/null | node -e '
      let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
        try {
          const m = JSON.parse(s).find((m) => m.source?.url?.includes(process.argv[1]));
          if (m) console.log(m.name);
        } catch {}
      });' "$marketplace_repo") || true
    if [[ -n "$grok_marketplace" ]] && grok plugin marketplace remove "$grok_marketplace" >/dev/null 2>&1; then
      echo "Removed Grok marketplace $grok_marketplace"
      ((removed++)) || true
    fi
  fi

  # --- MCP server entries from config files ---

  remove_all_mcp_entries() {
    local config_path="$1"
    [[ -f "$config_path" ]] || return 0

    local result
    result=$(node "$SCRIPT_DIR/remove-mcp-entries.cjs" "$config_path" 2>/dev/null) || return 0

    local action="${result%%:*}"
    local names="${result#*:}"
    if [[ "$action" == "deleted" ]]; then
      echo "Deleted $config_path (empty after removing MCP servers: $names)"
      ((removed++)) || true
    elif [[ "$action" == "cleaned" ]]; then
      echo "Removed all MCP entries from $config_path ($names)"
      ((removed++)) || true
    fi
  }

  # Discover all locally-configured MCP servers (skip cloud "claude.ai" connectors)
  mcp_servers=()
  while IFS= read -r server; do
    [[ -n "$server" ]] && mcp_servers+=("$server")
  done < <(
    (cd "$PROJECT_DIR" && claude mcp list 2>&1) \
      | grep -v '^claude\.ai ' \
      | grep -v '^Checking' \
      | grep -v '^$' \
      | sed 's/:.*//'
  )

  # Use `claude mcp remove` to clear each server's entries and approval state (all scopes)
  for server in ${mcp_servers[@]+"${mcp_servers[@]}"}; do
    for scope in local project user; do
      if (cd "$PROJECT_DIR" && claude mcp remove --scope "$scope" "$server") >/dev/null 2>&1; then
        echo "Removed MCP server $server from $scope scope"
        ((removed++)) || true
      fi
    done
  done

  # Remove legacy .mcp.json (Claude used --scope project before switching to --scope local)
  if [[ -f "$PROJECT_DIR/.mcp.json" ]]; then
    rm "$PROJECT_DIR/.mcp.json"
    echo "Removed $PROJECT_DIR/.mcp.json"
    ((removed++)) || true
  fi

  # Clean Cursor MCP configs, CLI permissions, and agent state
  remove_all_mcp_entries "$HOME/.cursor/mcp.json"
  if [[ -f "$PROJECT_DIR/.cursor/cli.json" ]]; then
    rm "$PROJECT_DIR/.cursor/cli.json"
    echo "Removed $PROJECT_DIR/.cursor/cli.json"
    ((removed++)) || true
  fi
  # Clean Claude local-scope MCP entries (stored in global config keyed by project path)
  remove_all_mcp_entries "$HOME/.claude.json"

  # Clean Codex MCP config (TOML format) — both project-level and global
  # Use CLI for global config; direct file manipulation covers both scopes
  for server in confidence-flags confidence-docs; do
    codex mcp remove "$server" >/dev/null 2>&1 || true
  done

  remove_toml_mcp_entries() {
    local config_path="$1"
    [[ -f "$config_path" ]] || return 0

    local result
    result=$(node "$SCRIPT_DIR/remove-toml-mcp-entries.cjs" "$config_path" 2>/dev/null) || return 0

    local action="${result%%:*}"
    local names="${result#*:}"
    if [[ "$action" == "deleted" ]]; then
      echo "Deleted $config_path (empty after removing MCP servers: $names)"
      ((removed++)) || true
    elif [[ "$action" == "cleaned" ]]; then
      echo "Removed MCP entries from $config_path ($names)"
      ((removed++)) || true
    fi
  }

  remove_toml_mcp_entries "$PROJECT_DIR/.codex/config.toml"
  remove_toml_mcp_entries "$HOME/.codex/config.toml"

  # Clean Grok Build MCP config: project scope via CLI, user scope (config.toml) directly
  if command -v grok >/dev/null 2>&1; then
    for server in confidence-flags confidence-docs; do
      if (cd "$PROJECT_DIR" && grok mcp remove --scope project "$server") >/dev/null 2>&1; then
        echo "Removed Grok MCP server $server from project scope"
        ((removed++)) || true
      fi
    done
  fi
  remove_toml_mcp_entries "${GROK_HOME:-$HOME/.grok}/config.toml"

  # --- MCP tool permissions from .claude/settings*.json ---

  remove_mcp_settings() {
    local settings_path="$1"
    [[ -f "$settings_path" ]] || return 0

    local settings_result
    settings_result=$(node "$SCRIPT_DIR/remove-mcp-settings.cjs" "$settings_path" 2>/dev/null) || return 0

    if [[ "$settings_result" == "deleted" ]]; then
      echo "Deleted $settings_path (empty after cleanup)"
      ((removed++)) || true
    elif [[ "$settings_result" == "cleaned" ]]; then
      echo "Removed MCP settings from $settings_path"
      ((removed++)) || true
    fi
  }

  remove_mcp_settings "$PROJECT_DIR/.claude/settings.json"
  remove_mcp_settings "$PROJECT_DIR/.claude/settings.local.json"
fi

# --- Summary ---

if ((removed == 0)); then
  echo "Nothing to clean — environment already clean."
else
  echo ""
  echo "Done. Cleaned $removed item(s)."
fi
