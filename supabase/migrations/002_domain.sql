BEGIN;
CREATE TABLE public.reservoirs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), 
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 name text NOT NULL,
 river text NOT NULL,
 latitude numeric,
 longitude numeric
);
ALTER TABLE public.reservoirs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reservoirs FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reservoirs TO service_role;
CREATE INDEX reservoirs_by_time ON public.reservoirs (observed_at DESC);

CREATE TABLE public.reservoir_capacity_curves (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 gauge_m numeric NOT NULL,
 storage_m3 numeric NOT NULL CHECK(storage_m3>=0),
 area_m2 numeric
);
ALTER TABLE public.reservoir_capacity_curves ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reservoir_capacity_curves FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reservoir_capacity_curves TO service_role;
CREATE INDEX reservoir_capacity_curves_by_time ON public.reservoir_capacity_curves (reservoir_id, observed_at DESC);

CREATE TABLE public.devices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 device_code text NOT NULL UNIQUE,
 enabled boolean NOT NULL DEFAULT true
);
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.devices FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.devices TO service_role;
CREATE INDEX devices_by_time ON public.devices (reservoir_id, observed_at DESC);

CREATE TABLE public.device_calibrations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 device_id uuid REFERENCES devices(id),
 length_cm numeric CHECK(length_cm>0),
 breadth_cm numeric CHECK(breadth_cm>0),
 usable_height_cm numeric CHECK(usable_height_cm>0),
 mount_cm numeric
);
ALTER TABLE public.device_calibrations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.device_calibrations FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.device_calibrations TO service_role;
CREATE INDEX device_calibrations_by_time ON public.device_calibrations (reservoir_id, observed_at DESC);

CREATE TABLE public.sensor_readings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 device_id uuid NOT NULL REFERENCES devices(id),
 reading_id text NOT NULL,
 distance_cm numeric NOT NULL,
 volume_l numeric NOT NULL CHECK(volume_l>=0),
 UNIQUE(device_id,reading_id)
);
ALTER TABLE public.sensor_readings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sensor_readings FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sensor_readings TO service_role;
CREATE INDEX sensor_readings_by_time ON public.sensor_readings (reservoir_id, observed_at DESC);

CREATE TABLE public.measurement_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 device_id uuid NOT NULL REFERENCES devices(id),
 session_kind text NOT NULL CHECK(session_kind IN ('fill','release')),
 start_reading uuid REFERENCES sensor_readings(id),
 end_reading uuid REFERENCES sensor_readings(id),
 state text NOT NULL
);
ALTER TABLE public.measurement_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.measurement_sessions FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.measurement_sessions TO service_role;
CREATE INDEX measurement_sessions_by_time ON public.measurement_sessions (reservoir_id, observed_at DESC);

CREATE TABLE public.historical_reservoir_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 month date NOT NULL,
 storage_m3 numeric NOT NULL,
 inflow_m3 numeric NOT NULL,
 rainfall_mm numeric,
 UNIQUE(reservoir_id,source_id,month)
);
ALTER TABLE public.historical_reservoir_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.historical_reservoir_records FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.historical_reservoir_records TO service_role;
CREATE INDEX historical_reservoir_records_by_time ON public.historical_reservoir_records (reservoir_id, observed_at DESC);

CREATE TABLE public.rainfall_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 rainfall_mm numeric NOT NULL CHECK(rainfall_mm>=0)
);
ALTER TABLE public.rainfall_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rainfall_records FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rainfall_records TO service_role;
CREATE INDEX rainfall_records_by_time ON public.rainfall_records (reservoir_id, observed_at DESC);

CREATE TABLE public.weather_forecasts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 valid_at timestamptz NOT NULL,
 variables jsonb NOT NULL
);
ALTER TABLE public.weather_forecasts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.weather_forecasts FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.weather_forecasts TO service_role;
CREATE INDEX weather_forecasts_by_time ON public.weather_forecasts (reservoir_id, observed_at DESC);

CREATE TABLE public.inflow_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 volume_m3 numeric NOT NULL CHECK(volume_m3>=0)
);
ALTER TABLE public.inflow_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inflow_records FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.inflow_records TO service_role;
CREATE INDEX inflow_records_by_time ON public.inflow_records (reservoir_id, observed_at DESC);

CREATE TABLE public.outflow_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 volume_m3 numeric NOT NULL CHECK(volume_m3>=0)
);
ALTER TABLE public.outflow_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.outflow_records FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.outflow_records TO service_role;
CREATE INDEX outflow_records_by_time ON public.outflow_records (reservoir_id, observed_at DESC);

CREATE TABLE public.demand_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 sector text NOT NULL,
 demand_m3 numeric NOT NULL CHECK(demand_m3>=0)
);
ALTER TABLE public.demand_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.demand_records FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.demand_records TO service_role;
CREATE INDEX demand_records_by_time ON public.demand_records (reservoir_id, observed_at DESC);

CREATE TABLE public.population_projections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 population bigint NOT NULL CHECK(population>=0),
 annual_growth numeric NOT NULL
);
ALTER TABLE public.population_projections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.population_projections FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.population_projections TO service_role;
CREATE INDEX population_projections_by_time ON public.population_projections (reservoir_id, observed_at DESC);

CREATE TABLE public.sedimentation_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 survey_date date,
 sediment_m3 numeric NOT NULL
);
ALTER TABLE public.sedimentation_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sedimentation_records FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sedimentation_records TO service_role;
CREATE INDEX sedimentation_records_by_time ON public.sedimentation_records (reservoir_id, observed_at DESC);

CREATE TABLE public.allocation_policies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 policy_name text NOT NULL,
 fraction numeric CHECK(fraction BETWEEN 0 AND 1),
 schedule jsonb,
 authority_reference text
);
ALTER TABLE public.allocation_policies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.allocation_policies FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.allocation_policies TO service_role;
CREATE INDEX allocation_policies_by_time ON public.allocation_policies (reservoir_id, observed_at DESC);

CREATE TABLE public.allocation_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 event_key text NOT NULL,
 collected numeric NOT NULL DEFAULT 0 CHECK(collected>=0),
 accrued numeric NOT NULL DEFAULT 0 CHECK(accrued>=0),
 released numeric NOT NULL DEFAULT 0 CHECK(released>=0),
 adjustment numeric NOT NULL DEFAULT 0,
 UNIQUE(reservoir_id,classification,event_key)
);
ALTER TABLE public.allocation_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.allocation_events FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.allocation_events TO service_role;
CREATE INDEX allocation_events_by_time ON public.allocation_events (reservoir_id, observed_at DESC);

CREATE TABLE public.allocation_ledger (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 event_id uuid NOT NULL UNIQUE REFERENCES allocation_events(id),
 opening numeric NOT NULL,
 closing numeric NOT NULL CHECK(closing>=0),
 credited numeric NOT NULL DEFAULT 0,
 excess numeric NOT NULL DEFAULT 0
);
ALTER TABLE public.allocation_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.allocation_ledger FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.allocation_ledger TO service_role;
CREATE INDEX allocation_ledger_by_time ON public.allocation_ledger (reservoir_id, observed_at DESC);

CREATE TABLE public.release_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 volume numeric NOT NULL CHECK(volume>=0),
 destination text NOT NULL
);
ALTER TABLE public.release_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.release_records FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.release_records TO service_role;
CREATE INDEX release_records_by_time ON public.release_records (reservoir_id, observed_at DESC);

CREATE TABLE public.forecast_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 scenario text NOT NULL,
 options jsonb NOT NULL
);
ALTER TABLE public.forecast_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.forecast_runs FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.forecast_runs TO service_role;
CREATE INDEX forecast_runs_by_time ON public.forecast_runs (reservoir_id, observed_at DESC);

CREATE TABLE public.forecast_results (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 run_id uuid NOT NULL REFERENCES forecast_runs(id),
 period_date date NOT NULL,
 balance jsonb NOT NULL,
 UNIQUE(run_id,period_date)
);
ALTER TABLE public.forecast_results ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.forecast_results FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.forecast_results TO service_role;
CREATE INDEX forecast_results_by_time ON public.forecast_results (reservoir_id, observed_at DESC);

CREATE TABLE public.scenario_configurations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 name text NOT NULL,
 options jsonb NOT NULL
);
ALTER TABLE public.scenario_configurations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.scenario_configurations FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scenario_configurations TO service_role;
CREATE INDEX scenario_configurations_by_time ON public.scenario_configurations (reservoir_id, observed_at DESC);

CREATE TABLE public.reserve_requirements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 minimum_m3 numeric NOT NULL CHECK(minimum_m3>=0)
);
ALTER TABLE public.reserve_requirements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reserve_requirements FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reserve_requirements TO service_role;
CREATE INDEX reserve_requirements_by_time ON public.reserve_requirements (reservoir_id, observed_at DESC);

CREATE TABLE public.intervention_scenarios (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 intervention text NOT NULL,
 comparison jsonb NOT NULL
);
ALTER TABLE public.intervention_scenarios ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.intervention_scenarios FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.intervention_scenarios TO service_role;
CREATE INDEX intervention_scenarios_by_time ON public.intervention_scenarios (reservoir_id, observed_at DESC);

CREATE TABLE public.data_sources (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 source_name text NOT NULL,
 url text,
 status text NOT NULL
);
ALTER TABLE public.data_sources ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.data_sources FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.data_sources TO service_role;
CREATE INDEX data_sources_by_time ON public.data_sources (reservoir_id, observed_at DESC);

CREATE TABLE public.ingestion_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 state text NOT NULL,
 completed_at timestamptz,
 details jsonb
);
ALTER TABLE public.ingestion_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ingestion_jobs FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ingestion_jobs TO service_role;
CREATE INDEX ingestion_jobs_by_time ON public.ingestion_jobs (reservoir_id, observed_at DESC);

CREATE TABLE public.alerts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 severity text NOT NULL,
 message text NOT NULL
);
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.alerts FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.alerts TO service_role;
CREATE INDEX alerts_by_time ON public.alerts (reservoir_id, observed_at DESC);

CREATE TABLE public.advisory_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 run_id uuid REFERENCES forecast_runs(id),
 advisory jsonb NOT NULL
);
ALTER TABLE public.advisory_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.advisory_reports FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.advisory_reports TO service_role;
CREATE INDEX advisory_reports_by_time ON public.advisory_reports (reservoir_id, observed_at DESC);

CREATE TABLE public.audit_logs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservoir_id uuid NOT NULL REFERENCES public.reservoirs(id),
 observed_at timestamptz NOT NULL DEFAULT now(), source_id text NOT NULL,
 original_unit text NOT NULL DEFAULT 'n/a', normalized_unit text NOT NULL DEFAULT 'n/a',
 quality_status text NOT NULL, classification text NOT NULL CHECK(classification IN ('official','imported','estimated','synthetic','prototype')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 action text NOT NULL,
 actor text,
 details jsonb
);
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.audit_logs FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.audit_logs TO service_role;
CREATE INDEX audit_logs_by_time ON public.audit_logs (reservoir_id, observed_at DESC);
COMMIT;
