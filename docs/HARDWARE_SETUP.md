# Prototype tank and ESP32

## Bench wiring

Use one ESP32-DevKitC V4 with an ESP32-WROOM-32 module, one 5 V HC-SR04, a transparent rectangular tank, mounting stand, breadboard, jumper wires and 1% 2.2 kΩ and 3.3 kΩ resistors. Power the DevKit via USB. With power disconnected, connect these points.

| From | To |
| --- | --- |
| DevKit 5V | HC-SR04 VCC |
| DevKit GND | Sensor GND and divider ground |
| GPIO5 | TRIG |
| ECHO | 2.2 kΩ resistor, then GPIO18 |
| GPIO18 | 3.3 kΩ resistor, then GND |

A 5 V echo produces about 3.0 V at GPIO18. Measure the divider output before connecting it to the ESP32. GPIO5 is a boot strapping pin. Keep its reset level undisturbed, or assign an available non-strapping output such as GPIO25 and update the sketch wiring. Verify the board variant and pin labels. The original HC-SR04 has a 2 cm minimum range and uses a 10 μs trigger. Mount the sensor above the water and keep the electronics dry. [DevKitC V4 pinout](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html) · [ESP32 strapping pins](https://docs.espressif.com/projects/arduino-esp32/en/latest/boards/ESP32-DevKitC-1.html) · [HC-SR04 datasheet](https://cdn.sparkfun.com/datasheets/Sensors/Proximity/HCSR04.pdf)

## Setup

1. Install the Espressif ESP32 board package in Arduino IDE and ArduinoJson 7 in Library Manager. WiFi, HTTPClient and WiFiClientSecure ship with the ESP32 package. [Espressif installation guide](https://docs.espressif.com/projects/arduino-esp32/en/latest/installing.html) · [ArduinoJson installation](https://arduinojson.org/v7/how-to/install-arduinojson/)
2. Copy `firmware/aquaforecast_esp32/config.example.h` to `config.h` beside the sketch. Set Wi-Fi credentials, exact HTTPS readings endpoint, independent device token and the PEM root certificate for that endpoint. Set the same token as `IOT_DEVICE_TOKEN` on the server. Use an HTTPS endpoint reachable from the board. Enable network access to DNS and NTP. The firmware waits for a valid clock before TLS.
3. Set tank dimensions and sensor-to-bottom distance in centimetres. For a 30 cm usable height, mount the sensor at least 32 cm above the bottom so the water surface stays within range when full. The mathematical reference calibration uses 30 cm mounting distance, with 10 cm measured distance equivalent to 20 L. With a 33 cm mount the same 20 L produces a 13 cm measured distance.
4. Open `aquaforecast_esp32.ino`, select the matching ESP32 Dev Module board and USB port, upload, then open Serial Monitor at 115200 baud. In Settings or via POST /api/iot/calibrate, enter the same dimensions with mode `prototype`. Independently verify empty and known-volume measurements. Issue a new calibration after moving the sensor.
5. Check the physical mode status and reading timestamp. Five pings spaced 65 ms apart produce a median of at least three valid observations. The firmware sends one sample approximately every seven seconds. WLAN and HTTP failures leave one pending sample in RAM. It retries with the same ID for up to 90 seconds. Extended outages and power loss create gaps.
6. Use a fresh, still surface for three readings before beginning a controlled session. Isolate the outlet for a fill or isolate the inlet for a designated interstate release. Hold the final level still for three readings before completing. A gap over 30 seconds, detected reversal or movement at or below 0.6 cm prevents booking. Cancel and repeat after disturbance. The model cannot identify concurrent inflow and outflow from one sensor. Allocation accrues only on a completed isolated fill.

## Software simulator

With the app running on port 3000, run `npm run simulate:iot`. It sends JSON via the real HTTP interface, simulates a noisy stable level, fills 10 L, drains 1.5 L and retries each reading. Open Demonstration Mode to see these simulated readings. Add `-- --disconnect` to pause for 31 seconds, verify disconnection and resume. Add `-- --fast` for faster software testing. `AQUA_APP_URL` selects a different server. Local development generates a simulator-only secret in the ignored .runtime directory. For remote or production use, set identical SIMULATOR_TOKEN values on the server and simulator, and set OPERATOR_TOKEN for session management. Remote simulation requires HTTPS.

## Device and ledger HTTP contract

All writes accept JSON objects up to 8 KiB and return JSON. Errors use `{error: string}`. Device IDs bind to source classes on the server. The physical device is `aquaforecast-krs-prototype-01`. The simulator is `aquaforecast-simulator`. Each has its own bearer token. Demo reads are public. Other reads and operator writes require a server operator bearer token, with a local development fallback when that token is unset. Bind development to loopback.

| Method and path | Input | Result |
| --- | --- | --- |
| POST /api/iot/readings | mode, deviceId, readingId, distanceCm, optional UTC timestamp | reading with server-calculated depth, volume, capacity, fill and timestamps; duplicate |
| GET /api/iot/latest | mode query | reading or null |
| GET /api/iot/history | mode, limit 1–500 | readings, newest first |
| GET /api/iot/status | mode | deviceId, connected, lastSeen, calibration, activeSession |
| POST /api/iot/calibrate | mode, lengthCm, breadthCm, usableHeightCm, mountCm | calibration and revision |
| POST /api/iot/session/start | mode, sessionId, kind fill or release, controlled true, optional rate fraction | session with opening endpoint |
| POST /api/iot/session/complete | mode, sessionId, controlled true or cancel true | final session and booked event if completed |
| GET /api/allocation/ledger | mode query | events newest first, outstanding, unit |
| POST /api/allocation/events | mode, eventId, kind fill/release/adjustment, amount, reference, optional rate | ledger event including opening, collected, accrued, credited, excess, adjustment, closing |

Use demo or prototype for tank operations. Ledger also supports planning in TMC. Physical mode requires measured sessions for volumes. Planning inputs require an operator-provided source reference. Adjustments can have a signed amount. Excess releases receive no automatic forward credit. The rate is a fraction and defaults to 0.27. Set a unique ID for each operation and reuse it on retries. The local SQLite store serializes writes using immediate transactions. Place AQUA_DEVICE_DB on a durable, locally attached disk for a single server. Use SQLite's online backup facility, or close the server and copy the database together with any WAL and SHM files. An ephemeral or shared-network filesystem is unsuitable.

## Physical acceptance test

Record reference distance and volume at empty, intermediate and full working levels. Document the actual board variant, resistor measurements, sensor mount, timestamp, ruler/cylinder reading, device reading and observed error. Perform an isolated 10 L fill, repeat the completion request, then perform a designated 1.5 L release. Verify a single 2.7 L accrual and 1.2 L outstanding when starting from zero. Repeat with a Wi-Fi interruption, a calibration change between sessions and an invalid echo. Hardware acceptance and firmware upload require the physical kit.

