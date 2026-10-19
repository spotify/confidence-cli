# Data API gaps for direct CLI access

## Decision and scope

Use direct CLI HTTP primitives for existing Confidence APIs, not a new Data MCP dependency. The CLI should handle authenticated requests, input/output and bounded job polling. Guided discovery, classification, review, approval and retries belong in a separate skill or workflow, not in a CLI orchestration command.

This PR is documentation only. It adds no commands or backend implementation. In particular, it does not add `data onboard`, `data discover`, `data run` or `data workflow`. It does not implement warehouse discovery by sending catalog SQL through the preview API.

An earlier integration proposal suggested a Data MCP; this work instead calls the APIs directly from the CLI. Its capability requirements remain useful background, not proof that proposed tools exist. The feature spec describes the desired onboarding experience, not the current API contract.

## Evidence and limits

This review is based on the Metrics and Insights API contracts and on existing MCP server code, as they stood when it was written. It is not an audit of the Metrics server implementation or the deployed gateway. The MCP code is evidence that the backend calls can be reused, not a dependency of the chosen CLI architecture: its fact-table listing goes through an adapter that calls MetricsService.

No live public HTTP, regional routing or authorization checks were performed. No credentials or `.env` files were read. A contract present in source is not proof of a deployed public route. Equally, an implementation not audited here must not be called missing.

Status terms used below:

- **Existing RPC**: defined in the inspected contract; suitable for a thin HTTP primitive once runtime access is verified.
- **Backend contract gap**: the required dedicated operation or guarantee is not established by that contract. This does not claim that no other service implements it.
- **Separate workflow**: behavior beyond a request/response primitive, with product or agent policy decisions.
- **Public runtime not verified**: routing, authentication, authorization or end-to-end availability still needs testing; not a claim of absence.

## Capability matrix

| Capability                                  | Evidence                                                                                                                                    | Assessment and practical consequence                                                                                                                                                                                                                                     |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Warehouse connection configuration          | Warehouse RPCs and validation request/response                                                                                              | **Existing RPC.** List/get/create/update, existence check and config validation are distinct from discovering physical tables.                                                                                                                                           |
| Registered fact and dimension tables        | Fact RPCs, dimension RPCs and their list requests/responses                                                                                 | **Existing RPC.** These list Confidence resources, not every physical table accessible in the warehouse.                                                                                                                                                                 |
| Physical warehouse table inventory          | The inspected MetricsService declaration has no dedicated physical table inventory RPC. Config validation returns some connection metadata. | **Backend contract gap.** Need scoped, read-only, paginated inventory with explicit visibility limits; do not relabel registered fact tables or preview results as discovery.                                                                                            |
| Full physical schema and profiling metadata | Column has name, type and repeated flag; successful query results expose result schema and issues.                                          | **Backend contract gap.** Query-output schema is available, but a complete physical-schema discovery contract is not established: physical column metadata, nested structure, nullability, descriptions, row estimates and partition/cluster keys need coverage defined. |
| SQL preview, status and sample rows         | Preview/job routes, preview request/response, SqlJob and SampleRows                                                                         | **Existing RPC.** Preview starts a limited query and returns a job reference; status and samples are separate reads. This is not a full catalog API or a discovery fallback.                                                                                             |
| Fact-table column suggestions               | Suggestion route and request/response                                                                                                       | **Existing RPC, helper only.** Suggests timestamp, entity, measure and dimension columns for a supplied schema. It is not full import recommendations.                                                                                                                   |
| Source identity and reconciliation          | Resource SQL, names and labels; optional fact-table IDs and dimension-table IDs                                                             | **Backend contract gap.** A stable physical source identity, uniqueness rules and idempotent reconciliation guarantees are not established. Client-assigned resource IDs alone do not provide them.                                                                      |
| Registration and validation status          | Fact state/error/schema job, dimension equivalents, TableState                                                                              | **Existing RPC.** Can report resource validation state and errors. Do not report agent readiness from `ACTIVE` alone.                                                                                                                                                    |
| Fact context and sync                       | Context read routes, curation and sync routes, sync implementation                                                                          | **Existing RPC/code; public runtime not verified.** Fact context and sync exist. They do not establish a public end-to-end readiness contract across fact, dimension and standalone context tables.                                                                      |
| Standalone context-table registration       | InsightsTableContext is linked to a fact table; InsightsDocument stores text or a URI.                                                      | **Ownership unresolved.** Existing context curation is not proof of a general queryable context-table registration API. Decide the owning resource/service before exposing registration.                                                                                 |
| Full recommendations and approval           | Suggestion output covers columns; the spec requires table type, SQL, mappings, reasoning and review.                                        | **Separate workflow.** Define its output and skill/backend split; do not treat the suggestion helper as a complete recommender.                                                                                                                                          |
| Warnings, safe aggregation and join trust   | Query issues and context examples are existing data structures.                                                                             | **Separate downstream workflow/policy.** Returning warnings or SQL does not establish enforcement in agent answers. Verify downstream behavior rather than claiming it is absent.                                                                                        |

## Existing HTTP contracts and body bindings

The Metrics contract declares `metrics.eu.confidence.dev`, `metrics.us.confidence.dev` and `metrics.confidence.dev` as service hosts. These are source-declared hosts, not a verified deployment/region-selection matrix. The following tables record existing bindings, not proposed CLI command syntax.

Body selectors below use the exact protobuf spelling. For a selector such as `fact_table`, the HTTP body is the fact-table object itself, **not** a `{ "factTable": ... }` request wrapper. `body: "*"` instead binds the request fields not consumed by the path. Other request fields go in query parameters. JSON names use lower camel case, for example `factTableId` and `updateMask`; field-mask paths are relative to the resource, not prefixed with `fact_table` or `dimension_table` (fact request fields, dimension request fields).

### Warehouses and entities

| RPC                           | HTTP route                                         | Body selector / other inputs                            |
| ----------------------------- | -------------------------------------------------- | ------------------------------------------------------- |
| `ListDataWarehouses`          | `GET /v1/dataWarehouses`                           | No body; `page_size`, `page_token`                      |
| `GetDataWarehouse`            | `GET /v1/{name=dataWarehouses/*}`                  | No body; resource name in path                          |
| `ExistsDataWarehouses`        | `GET /v1/dataWarehouses:exists`                    | No body                                                 |
| `CreateDataWarehouse`         | `POST /v1/dataWarehouses`                          | `data_warehouse`; optional `data_warehouse_id` in query |
| `UpdateDataWarehouse`         | `PATCH /v1/{data_warehouse.name=dataWarehouses/*}` | `data_warehouse`; `update_mask` in query                |
| `ValidateDataWarehouseConfig` | `POST /v1/dataWarehouseConfig:validate`            | `*`; config oneof and optional `existing_warehouse`     |
| `ListEntities` / `GetEntity`  | `GET /v1/entities` / `GET /v1/{name=entities/*}`   | No body; list supports paging, filter and order         |
| `CreateEntity`                | `POST /v1/entities`                                | `entity`; optional `entity_id` in query                 |
| `UpdateEntity`                | `PATCH /v1/{entity.name=entities/*}`               | `entity`; `update_mask` in query                        |
| `DeleteEntity`                | `DELETE /v1/{name=entities/*}`                     | No body                                                 |

The inspected validation request supports BigQuery, Snowflake and Redshift configurations. Its response can include Redshift schemas, Snowflake databases/warehouses/roles/schemas or a BigQuery location. That is useful connection metadata, **not** physical table inventory or complete schema discovery. Do not infer validation support for every warehouse type from create support (validation fields). An Entity supplies a display name and primary-key type for mappings; entity lookup is reusable rather than a new discovery service.

### Fact and dimension resources

| RPC                                         | HTTP route                                                     | Body selector / other inputs                              |
| ------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------- |
| `ListFactTables` / `GetFactTable`           | `GET /v1/factTables` / `GET /v1/{name=factTables/*}`           | No body; list fields below                                |
| `CreateFactTable`                           | `POST /v1/factTables`                                          | `fact_table`; optional `fact_table_id` in query           |
| `UpdateFactTable`                           | `PATCH /v1/{fact_table.name=factTables/*}`                     | `fact_table`; `update_mask` in query                      |
| `DeleteFactTable`                           | `DELETE /v1/{name=factTables/*}`                               | No body; deletion is constrained by metric references     |
| `UndeleteFactTable`                         | `POST /v1/{name=factTables/*}:undelete`                        | `*`                                                       |
| `ListDimensionTables` / `GetDimensionTable` | `GET /v1/dimensionTables` / `GET /v1/{name=dimensionTables/*}` | No body; list fields below                                |
| `CreateDimensionTable`                      | `POST /v1/dimensionTables`                                     | `dimension_table`; optional `dimension_table_id` in query |
| `UpdateDimensionTable`                      | `PATCH /v1/{dimension_table.name=dimensionTables/*}`           | `dimension_table`; `update_mask` in query                 |
| `DeleteDimensionTable`                      | `DELETE /v1/{name=dimensionTables/*}`                          | No body; deletion is constrained by metric use            |

Both lists accept `page_size`, `page_token`, `filter`, `show_deleted` and `order_by`, and return resources plus `next_page_token`. Optional create IDs default to random IDs when omitted (fact fields, dimension fields). These are registered-resource pages, not warehouse catalog pages. The existing MCP list formatter likewise formats registered facts and their state.

The FactTable model already carries `sql`, `display_name`, `description`, `timestamp_column`, entity mappings, measures, dimensions and labels. The DimensionTable model has `sql`, `display_name`, `description`, an entity mapping, dimensions, labels and optional time configuration. Several mapping fields are immutable; update is not unrestricted reclassification. Both models expose `state`, `error` and `schema_validation_job`.

### SQL preview and the suggestion helper

| RPC                       | HTTP route                                    | Body selector / result                                  |
| ------------------------- | --------------------------------------------- | ------------------------------------------------------- |
| `PreviewSqlQuery`         | `POST /v1/sqlQuery:preview`                   | `*`; request `query`, response `job`                    |
| `GetSqlJob`               | `GET /v1/{name=sqlJobs/*}`                    | No body; job state and result                           |
| `GetSampleRows`           | `GET /v1/{name=sqlJobs/*}/sampleRows`         | No body; schema/result and sample rows                  |
| `CancelSqlJob`            | `POST /v1/{name=sqlJobs/*}:cancel`            | `*`; applicable to a running job                        |
| `SuggestFactTableColumns` | `POST /v1/factTables:suggestFactTableColumns` | `*`; request `schema`, response `suggestion` or `error` |

Preview explicitly applies a small `LIMIT` to learn query-output schema. `SqlJob` includes running, pending, completed, failed, cancelled, retry and throttled states; results distinguish success, failure and pending. Successful results have schema, column issues and table issues; failures have an error and reason (preview contract, job model, result fields). A CLI primitive can expose these without pretending that a successful preview establishes complete table discovery or semantic safety.

The suggestion request accepts columns, typically from `SampleRows.successful_query_result.schema`. Its output is a timestamp column, entity mappings, measure names and dimension names. It does not return a table-type decision, domain grouping, generated import SQL, approval, business definitions or a complete warning policy (suggestion messages).

### Insights context bindings (public runtime not verified)

These bindings are present in the Insights contract. Do not assume they use a Metrics host or that they are publicly callable with the CLI's token.

| RPC                                                     | HTTP route                                                                 | Body selector                                    |
| ------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------ |
| `ListFactTableSummaries` / `GetFactTableSummary`        | `GET /v1/factTableSummaries` / `GET /v1/{name=factTableSummaries/*}`       | No body                                          |
| `SearchFactTableSummaries`                              | `GET /v1/factTableSummaries:search`                                        | No body; query inputs                            |
| `ListFactTableContexts` / `GetFactTableContext`         | `GET /v1/factTableContexts` / `GET /v1/{name=factTableContexts/*}`         | No body                                          |
| `ListSuggestedQuestions`                                | `GET /v1/suggestedQuestions`                                               | No body                                          |
| `ListInsightsTableContexts` / `GetInsightsTableContext` | `GET /v1/insightsTableContexts` / `GET /v1/{name=insightsTableContexts/*}` | No body                                          |
| `UpdateInsightsTableContext`                            | `PATCH /v1/{insights_table_context.name=insightsTableContexts/*}`          | `insights_table_context`; `update_mask` in query |
| `SyncInsightsTableContexts`                             | `POST /v1/insightsTableContexts:sync`                                      | `*`; optional `include_enrichment`               |

## Gaps and decisions before promising onboarding

### 1. Physical discovery needs a dedicated backend contract

The planned onboarding work calls for accessible tables and schemas with filters, bounded pagination and warehouse-specific visibility behavior. No dedicated inventory or physical-schema discovery RPC appears in the inspected MetricsService. The local internal contract is explicitly a **client subset**; its read-only `ExecuteSqlQuery` has row/timeout inputs but no HTTP binding and is not a catalog discovery contract.

Define inventory and schema operations with account isolation, supported warehouse coverage, normalized source identifiers, paging, permission errors, timeouts and cost/row limits. State what metadata is unavailable. Never invent inaccessible table names or counts. BigQuery, Snowflake and Databricks visibility semantics need explicit treatment; verify Redshift coverage or exclude it. Do not make the CLI implement discovery with SQL-preview queries as a substitute.

### 2. Stable source identity is more than a resource ID

The fact and dimension models expose SQL and arbitrary labels, while create requests allow chosen resource IDs. The inspected contract does not establish a canonical warehouse/project/database/schema/table identity, source uniqueness, duplicate prevention or reconciliation behavior after SQL edits, renames or retries.

Agree the source-to-resource mapping, multi-source SQL behavior, collision rules and create/retry semantics with the backend. Do not promise idempotent import by hashing SQL, choosing IDs or adding undocumented labels in the CLI. This is a guarantee to establish, not evidence that the server has no idempotency behavior today. The earlier integration proposal asks for stable source identity and idempotent creation.

### 3. Context APIs exist; public access and readiness remain unverified

The Insights contract already defines fact summaries, full context and suggested-question reads, plus context curation and sync. `InsightsTableContext` has a fact-table reference, enabled flag, capability summary, markdown, DDL and examples (model). Sync optionally schedules enrichment and returns total/created/skipped/failed counts, not per-table readiness stages (sync messages).

There is implementation evidence, not just a proposal: FactTableSyncService processes fact tables, checks active/system-created status, creates context when absent and schedules enrichment. Do not call sync missing. That evidence does not establish dimension or standalone context-table coverage, a unified public readiness response or a successful deployed import-to-answer path.

Metrics TableState describes resource lifecycle, not agent visibility or answer readiness. The fact model even permits skipping preview and going directly to `ACTIVE`. Define how registration, preparation, visibility and availability relate; include failure/recovery information and bounded polling. Verify when suggested questions can safely use a table. Rich enrichment need not be the minimum availability gate.

For public access, verify the actual host, gateway registration, region selection, CLI token acceptance, account isolation and role checks. The Insights annotations use `allow_empty_permissions` and describe JWT-derived accounts; that is not proof of anonymous access or a validated public authorization model. Metrics has its own method-specific auth annotations. Treat public context/readiness routing and auth as **not verified**, not as known missing implementations.

### 4. Context-table ownership is still a product/backend decision

The feature spec's open questions leave standalone context-table storage/ownership unresolved. Existing fact-linked curation and text/URI documents must not be presented as registration of arbitrary, read-only queryable warehouse tables.

Choose the owning resource/service and define source SQL/reference, schema, description, domain, known grain, warnings, lifecycle and account/role checks. Confirm supported table kinds before exposing registration. Context tables remain outside the promised registration surface until that decision is made; this does not imply that all context-related APIs are absent.

### 5. Recommendations and safety are not HTTP transport features

Planned recommendation work describes recommendations for fact, dimension, context or exclusion, with SQL, mappings, reasons, domain grouping and warnings. Reuse the existing column-suggestion helper, but define the remaining skill/backend split separately. Keep proposals non-mutating, uncertain mappings pending and creation behind explicit review. Treat warehouse metadata as untrusted data, not permission to execute tools.

Planned downstream work describes downstream warning, aggregation and join rules. Schema `TableIssue` warnings are not the same as business-semantic warnings or enforcement. Existing example question/SQL fields also do not establish join verification policy. Decide whether unreviewed joins are blocked or allowed with a visible warning, and test answer behavior, including unsafe aggregation such as summing daily distinct users into weekly distinct users. This report does not audit or claim absence of downstream enforcement.

Metric/KPI modeling, experiments, cross-table relationship discovery and example-verification lifecycle are separate workflows, not implicit effects of importing a table. The spec separates metric modeling from onboarding, and the planned downstream work leaves new relationship discovery and cross-table example lifecycle outside its scope.

## Follow-up

A practical next step is to verify public runtime access for the existing HTTP bindings, then agree backend contracts for physical discovery and source reconciliation. Resolve context ownership and readiness coverage separately. Build guided recommendations/review and downstream safety on top of those primitives, without introducing a Data MCP requirement or unsupported CLI orchestration commands.
