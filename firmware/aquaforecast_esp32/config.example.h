#pragma once
#define WIFI_SSID "CHANGE_ME"
#define WIFI_PASSWORD "CHANGE_ME"
#define BACKEND_URL "https://YOUR_HOST/api/iot/readings"
#define DEVICE_TOKEN "REPLACE_WITH_DEVICE_SPECIFIC_TOKEN"
#define DEVICE_ID "aquaforecast-krs-prototype-01"
constexpr int TRIGGER_PIN = 5, ECHO_PIN = 18;
constexpr float LENGTH_CM = 40, BREADTH_CM = 25, HEIGHT_CM = 30, MOUNT_CM = 30;
static const char ROOT_CA[] PROGMEM = R"PEM(
-----BEGIN CERTIFICATE-----
REPLACE_WITH_THE_ROOT_CA_USED_BY_YOUR_BACKEND
-----END CERTIFICATE-----
)PEM";

