-- Local development & test PostgreSQL bootstrap script (NOT used on Neon production).
-- Run once as superuser (`postgres`):
--   psql -U postgres -h 127.0.0.1 -p 5432 -f d:\projects\RenderForge\infra\postgres\init-dev.sql

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rf_migrator') THEN
    CREATE ROLE rf_migrator LOGIN PASSWORD 'rf_migrator_dev' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  ELSE
    ALTER ROLE rf_migrator WITH LOGIN PASSWORD 'rf_migrator_dev' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rf_app') THEN
    CREATE ROLE rf_app LOGIN PASSWORD 'rf_app_dev' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
  ELSE
    ALTER ROLE rf_app WITH LOGIN PASSWORD 'rf_app_dev' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
  END IF;
END
$$;

SELECT 'CREATE DATABASE renderforge_control OWNER rf_migrator'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'renderforge_control')
\gexec

SELECT 'CREATE DATABASE renderforge_test OWNER rf_migrator'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'renderforge_test')
\gexec

\connect renderforge_control
ALTER SCHEMA public OWNER TO rf_migrator;
GRANT CONNECT ON DATABASE renderforge_control TO rf_app;
GRANT USAGE ON SCHEMA public TO rf_app;

\connect renderforge_test
ALTER SCHEMA public OWNER TO rf_migrator;
GRANT CONNECT ON DATABASE renderforge_test TO rf_app;
GRANT USAGE ON SCHEMA public TO rf_app;
