# Forecasting method

## What changes a release recommendation

The reference exercise starts with 20 TMC and requests 9 TMC for local use. In the normal scenario 10 TMC arrives, 2.70 TMC is due under the prototype fraction, and 1 TMC is lost. The full withdrawal leaves 17.30 TMC. In drought only 3 TMC arrives and 0.81 TMC is due. The same withdrawal leaves 12.19 TMC, 2.81 TMC below the 15 TMC reserve. A 6.19 TMC local withdrawal preserves the reserve. Both exercises use synthetic volumes and the same starting conditions.

The single-period result reports storage after fulfilling as much requested demand as physical water permits. It separately calculates a maximum reserve-compatible withdrawal and caps its recommendation at requested demand. An emergency flag identifies conflicts between essential demand, interstate allocations, available capacity and the reserve.

## Seasonal inflow

The bundled history contains 180 synthetic monthly totals from January 2011 through December 2025. A fixed-seed generator combines calendar-month seasonality, deterministic wet and drought years, and bounded variation. Each row carries a synthetic classification. Run `node data/demo/reset.mjs` to reconstruct the CSV. The file writer has one fixed destination.

The model groups monthly inflow volumes by calendar month, calculating mean, median, extrema, population standard deviation, missing coverage and linearly interpolated quantiles. Defaults for wet, normal, drought and severe drought are 0.80, 0.50, 0.20 and 0.10. The `quantiles` option can override all four. Each simulated calendar month requires three or more historical values. A short sample produces highly uncertain scenario estimates. Quantiles describe historical inflow distributions and carry no calibrated probability of future water shortage.

Records with mixed classifications, duplicate months or invalid dates are rejected. Missing months remain missing. A forecast begins after the historical coverage ends. Imported inflows are interpreted as measured volumes reaching the reservoir after upstream use. The model makes no secondary deduction for upstream withdrawals.

Daily runs use seven consecutive daily volume totals for their recent-inflow persistence baseline. They return the forecast origin date. Monthly history cannot supply this daily series. The demo seven-day fixture is explicitly synthetic and independent of the monthly series. Weather and reference evapotranspiration can provide context. Rainfall-to-inflow conversion would need catchment area, calibrated runoff, upstream abstractions and validation before inclusion.

## Water balance

Each step accounts for opening storage, net collected inflow, any independently supplied direct water contribution, losses, interstate release, other releases, sector withdrawals, overflow and closing storage. Fluxes use the same volume and time interval. The residual provides a numeric mass-balance check. A general reference for these components is the [USGS water-budget method](https://pubs.usgs.gov/wri/1992/4025/report.pdf).

One TMC equals 28,316,846.592 cubic metres. One cusec equals 0.028316846592 cubic metres per second. Rate conversions take the actual seconds in the observation window. Direct precipitation over a surface in square kilometres contributes 1,000 cubic metres per millimetre per square kilometre. Enter an independent direct contribution only when the source inflow excludes it.

Within a step the engine debits physically available losses, the outstanding and newly accrued interstate schedule, other specified releases, and then local withdrawals in configured priority order. Any water above that period’s usable capacity becomes spill. The default local priority order is domestic, agricultural and industrial. The schedule is a modelling assumption for net new inflow. Unfulfilled schedule volumes carry forward within the simulation. Running a forecast performs no ledger writes.

## Demand, sediment and capacity

Monthly domestic demand uses projected population, litres per person per day and the actual number of calendar days. The case assumes 2 million people, 3% annual growth and 135 litres per day, yielding 270 MLD initially and approximately 362.86 MLD after ten years. Conservation reduces end use. Leakage scales delivered demand to gross supply requirement once. External supplies offset domestic withdrawals up to demand. Industry grows independently and can recycle part of its consumption. Irrigation applies a monthly demand coefficient, crop factor and efficiency.

The default 45 TMC capacity is an assumed usable volume. It shrinks with elapsed years and a user-specified sedimentation volume per year. Survey recovery or additional capacity changes the available volume. The effect on supply then follows from the complete simulation. A validated elevation–volume curve can be interpolated only inside its observed range. A gauge elevation alone cannot establish stored volume. Sensor measurements have no role in estimating sedimentation.

## Scenario horizons and risk

Daily projections support 1–30 days. Monthly projections support 1–120 steps with calendar-year aggregation. A shortage month has a reserve violation, unmet local demand, or remaining interstate obligation. Reliability is the fraction of simulated months meeting all three criteria.

Risk is critical when essential demand conflicts with the reserve, the reserve exceeds capacity, obligations remain unpaid, or the predicted reserve deficit is at least 30% of target. Other shortages are high risk. Storage less than 10% above reserve is moderate risk after those checks. Other periods are normal. The margin and critical deficit fraction are configurable. Insufficient input raises a validation error.

The planning comparison runs requested demand, a reserve-aware policy and a 20% discretionary demand reduction against wet, normal and drought inflows. The reserve-aware policy works backwards from the final reserve to retain water for future essential demand and scheduled commitments, then tests proposed releases forward against physical limits. It reports actual withdrawals, departure from requested supply, reserve violations, essential shortfalls, unpaid allocations and spill. Essential or schedule shortfalls require authorised review.

## Interventions and validation

All eight intervention comparisons hold hydrology, starting conditions and horizon fixed. Conservation, leakage reduction, efficient irrigation and recycling change demand. Desilting and added storage change capacity. Harvesting introduces separately collected water. Alternative supply offsets domestic withdrawals. The comparison reports change in requested demand, capacity gain, avoided reserve violations, change in unmet demand and ending storage. Lower reservoir withdrawals from alternate supply represent substitution rather than a reduction in end use. Illustrative changes assume immediate implementation. Costs, implementation schedules and environmental feasibility require project-specific assessment.

The 12-year survey age and crop shift in the case brief are scenario assumptions. Historical KRS skill validation is pending a sufficiently complete verified series. No accuracy score has been inferred from testing synthetic data. A future evaluation should use strictly chronological splits, quantify missing records and compare MAE and RMSE against a seasonal baseline by year type.

The daily demonstration uses the independent seven-day inflow fixture. Opening storage, minimum reserve, outstanding commitments and allocation policy come from the selected planning assumptions. Monthly sector demand, requested losses and any monthly scheduled obligation are divided by the actual number of days in the applicable month. Prototype percentage allocations accrue directly on each simulated day's inflow. Equal distribution of monthly volumes is a modelling assumption. Each saved daily run records its horizon and forecast origin.
