CREATE TABLE organizations (
    id uuid PRIMARY KEY,
    name text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE facilities (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES organizations (id),
    name text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (organization_id, name),
    UNIQUE (organization_id, id)
);

CREATE TABLE source_documents (
    id uuid PRIMARY KEY,
    facility_id uuid NOT NULL REFERENCES facilities (id),
    source_kind text NOT NULL CHECK (source_kind IN ('cms_public', 'customer_policy', 'licensed_accreditation')),
    title text NOT NULL,
    source_identifier text,
    source_url text,
    revision text,
    effective_date date,
    rights_note text,
    reviewed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (source_kind <> 'licensed_accreditation' OR length(trim(coalesce(rights_note, ''))) > 0),
    UNIQUE (facility_id, id)
);

CREATE TABLE surveys (
    id uuid PRIMARY KEY,
    facility_id uuid NOT NULL REFERENCES facilities (id),
    name varchar(120) NOT NULL,
    department varchar(120) NOT NULL,
    scheduled_date date NOT NULL,
    status text NOT NULL CHECK (status IN ('Scheduled', 'In progress', 'Complete')),
    progress integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (facility_id, id)
);

CREATE TABLE tracers (
    id uuid PRIMARY KEY,
    facility_id uuid NOT NULL REFERENCES facilities (id),
    name varchar(120) NOT NULL,
    department varchar(120) NOT NULL,
    scheduled_date date NOT NULL,
    status text NOT NULL CHECK (status IN ('Planned', 'In progress', 'Complete')),
    tracer_type text NOT NULL CHECK (tracer_type IN ('Care journey', 'System tracer')),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (facility_id, id)
);

CREATE TABLE findings (
    id uuid PRIMARY KEY,
    facility_id uuid NOT NULL REFERENCES facilities (id),
    survey_id uuid,
    tracer_id uuid,
    summary varchar(240) NOT NULL,
    department varchar(120) NOT NULL,
    source_document_id uuid,
    source_reference text,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (survey_id IS NOT NULL OR tracer_id IS NOT NULL),
    FOREIGN KEY (facility_id, survey_id) REFERENCES surveys (facility_id, id),
    FOREIGN KEY (facility_id, tracer_id) REFERENCES tracers (facility_id, id),
    FOREIGN KEY (facility_id, source_document_id) REFERENCES source_documents (facility_id, id),
    UNIQUE (facility_id, id)
);

CREATE TABLE corrective_actions (
    id uuid PRIMARY KEY,
    facility_id uuid NOT NULL REFERENCES facilities (id),
    finding_id uuid NOT NULL,
    title varchar(240) NOT NULL,
    department varchar(120) NOT NULL,
    owner text NOT NULL,
    due_date date NOT NULL,
    status text NOT NULL CHECK (status IN ('Open', 'In review', 'Complete')),
    effectiveness_checked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (facility_id, finding_id) REFERENCES findings (facility_id, id)
);

CREATE TABLE crosswalk_entries (
    id uuid PRIMARY KEY,
    facility_id uuid NOT NULL REFERENCES facilities (id),
    topic varchar(160) NOT NULL,
    department varchar(120) NOT NULL,
    cms_source_document_id uuid,
    accreditation_source_document_id uuid,
    internal_policy_reference text,
    review_status text NOT NULL CHECK (review_status IN ('Source needed', 'In review', 'Current')),
    reviewed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (facility_id, cms_source_document_id) REFERENCES source_documents (facility_id, id),
    FOREIGN KEY (facility_id, accreditation_source_document_id) REFERENCES source_documents (facility_id, id)
);

CREATE TABLE evidence_references (
    id uuid PRIMARY KEY,
    facility_id uuid NOT NULL REFERENCES facilities (id),
    finding_id uuid,
    source_document_id uuid,
    blob_name text NOT NULL,
    file_name text NOT NULL,
    media_type text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (facility_id, finding_id) REFERENCES findings (facility_id, id),
    FOREIGN KEY (facility_id, source_document_id) REFERENCES source_documents (facility_id, id)
);

CREATE TABLE audit_events (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES organizations (id),
    facility_id uuid NOT NULL,
    actor_id text NOT NULL,
    action text NOT NULL,
    entity_type text NOT NULL,
    entity_id uuid NOT NULL,
    occurred_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (organization_id, facility_id) REFERENCES facilities (organization_id, id)
);

CREATE INDEX surveys_facility_date_idx ON surveys (facility_id, scheduled_date);
CREATE INDEX tracers_facility_date_idx ON tracers (facility_id, scheduled_date);
CREATE INDEX actions_facility_due_idx ON corrective_actions (facility_id, due_date);
CREATE INDEX crosswalks_facility_status_idx ON crosswalk_entries (facility_id, review_status);
CREATE INDEX audit_facility_time_idx ON audit_events (facility_id, occurred_at DESC);
