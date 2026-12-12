-- Least-privilege role grants for rf_app (append-only audit_logs).
-- Guarded with pg_roles check for Neon / multi-environment compatibility.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rf_app') THEN
    GRANT USAGE ON SCHEMA public TO rf_app;

    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
      admin_users,
      admin_recovery_codes,
      admin_sessions,
      plans,
      shops,
      payments
    TO rf_app;

    GRANT USAGE, SELECT ON SEQUENCE invoice_seq, audit_logs_id_seq TO rf_app;

    REVOKE ALL ON TABLE audit_logs FROM PUBLIC, rf_app;
    GRANT SELECT, INSERT ON TABLE audit_logs TO rf_app;
  END IF;
END
$$;
