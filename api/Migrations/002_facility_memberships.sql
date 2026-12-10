CREATE TABLE facility_memberships (
    organization_id uuid NOT NULL,
    facility_id uuid NOT NULL,
    entra_tenant_id uuid NOT NULL,
    entra_object_id uuid NOT NULL,
    role text NOT NULL CHECK (role IN ('admin', 'compliance_lead', 'department_owner', 'viewer')),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (organization_id, facility_id, entra_tenant_id, entra_object_id),
    FOREIGN KEY (organization_id, facility_id)
        REFERENCES facilities (organization_id, id)
);

CREATE INDEX facility_memberships_user_idx
    ON facility_memberships (entra_tenant_id, entra_object_id);
