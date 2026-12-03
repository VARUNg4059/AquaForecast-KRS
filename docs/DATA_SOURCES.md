# Sources, acquisition and provenance

## Meteorological connections

The server requests the documented public forecast API and archive API at the verified KRS coordinates. The adapters record daily temperature, rainfall and reference evapotranspiration, plus current conditions where supplied. The data describe the point or model grid near the reservoir. They are contextual meteorology. Calculating actual reservoir evaporation and predicting catchment inflow require additional calibrated inputs. The free Open-Meteo endpoints are for qualifying non-commercial use. Attribute Open-Meteo and check provider terms before deployment. [Forecast documentation](https://open-meteo.com/en/docs) · [Historical weather documentation](https://open-meteo.com/en/docs/historical-weather-api)

NASA POWER supplies daily corrected precipitation, two-metre air temperature and solar radiation for the agricultural community. The adapter preserves radiation units and checks for missing or impossible observations. The archive requests a recent completed window to allow for publication delay. [NASA POWER daily API](https://power.larc.nasa.gov/docs/services/api/temporal/daily/)

Run `npm run sync:data` locally or schedule it on a persistent host. Each adapter uses a fixed publisher URL, bounded retries, a request timeout, range and unit validation, recorded attempts, cached data and source-specific refresh intervals. Repeated historical retrievals merge by observation date. Source status and provenance are visible in Data source centre. Forecasts have a two-hour cache and historical weather has a 24-hour cache. No government portal is polled on a schedule.

## Reservoir reference data

The CWC register supplies dam coordinates, district, gross capacity of 1,400 MCM and design live capacity of 1,275.38 MCM. The Tamil Nadu reservoir page provides a gauge reference of 124.8 feet and a gross capacity of 49,452 MCFT. The CWC compendium lists a catchment of 10,620 km². Design capacity is distinct from currently usable capacity. The profile also contains four dated live-storage values from the January 2026 CWMA meeting material. These sparse data cannot support a seasonal forecast. [CWC register](https://dharma.cwc.gov.in/dharma/public/uploads/front_upload_file/174860534186541140.pdf#page=199) · [Tamil Nadu reservoir reference](https://www.tnagrisnet.tn.gov.in/home/reservoir/) · [CWC compendium](https://www.cwc.gov.in/sites/default/files/compendium1122020.pdf#page=171) · [CWMA meeting material](https://mowr.nic.in/core/Circulars/2026/Pen.%20River_09-03-2026_2.pdf#page=21)

CWMA identifies the inter-state monitoring point at Biligundulu. Inputs to a KRS-specific release schedule require a direction applicable to that reservoir and period. The case fraction of 27% has no verified legal standing. [CWMA citizen charter](https://cdnbbsr.s3waas.gov.in/s3a70dc40477bc2adceef4d2c90f47eb82/uploads/2023/02/2024121933045602.pdf#page=3)

## Other investigated portals

- Karnataka WRIS and India WRIS are discovery paths for storage, flows and basin records. This build has no validated unattended KRS observation feed from these portals. Upload permitted tabular extracts with source attribution. [Karnataka WRIS](https://kwris.aciwrm.org/) · [India WRIS](https://indiawris.gov.in/)
- IMD publishes meteorological reports and forecasts. Site access alone does not establish permission for unattended station downloads. [IMD](https://mausam.imd.gov.in/)
- The OGD portal provides resource-specific downloads and APIs. No KRS resource identifier or government API credential is assumed. [Government OGD](https://data.gov.in/)
- Bhuvan publishes hydrology and water-body layers. The prototype has no automatic satellite-to-storage conversion. [ISRO Bhuvan](https://bhuvan.nrsc.gov.in/ngmaps)
- Census publishes district and population tables. The model’s 2 million, 3% and 135 LPCD values come from the original case. [Census of India](https://censusindia.gov.in/census.website/)

## Import contract

Use one CSV or one-sheet XLSX containing four columns, in order: `date,storageTmc,inflowTmc,rainfallMm`. Supply ISO month-start dates as text, month-end storage in TMC, total inflow over the month in TMC, and monthly rainfall in millimetres. The import form requires a citation. Re-importing a month corrects that month's record atomically. Unsupported units, formulas, duplicate months, oversized uploads and invalid dates must be corrected upstream. Use the source's actual measurement interval when converting flow rates to volume. Retain original downloaded records separately.

Official observation ingestion from PDFs remains manual. The app does not accept PDFs as observations. Compare heading, units, row names, date and published totals before transcribing. The 180-month synthetic history is separate and requires no network or hardware.