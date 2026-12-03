BEGIN;
INSERT INTO reservoirs(id,name,river,latitude,longitude,source_id,quality_status,classification)
VALUES ('00000000-0000-4000-a000-000000000001','Krishna Raja Sagara','Cauvery',12.42444,76.57194,'CWC-NRSD-2025','documented','official')
ON CONFLICT (id) DO NOTHING;
INSERT INTO allocation_policies(id,reservoir_id,source_id,quality_status,classification,policy_name,fraction)
VALUES ('00000000-0000-4000-a000-000000000002','00000000-0000-4000-a000-000000000001','original-case','case assumption','synthetic','Prototype allocation',0.27)
ON CONFLICT (id) DO NOTHING;
COMMIT;