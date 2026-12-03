#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <esp_system.h>
#include <time.h>
#include "config.h"

String pending;
unsigned long pendingAt = 0, lastAttempt = 0;
bool attempted = false;

float medianDistance() {
  float samples[5];
  int count = 0;
  for (int i = 0; i < 5; ++i) {
    digitalWrite(TRIGGER_PIN, LOW); delayMicroseconds(2);
    digitalWrite(TRIGGER_PIN, HIGH); delayMicroseconds(10);
    digitalWrite(TRIGGER_PIN, LOW);
    unsigned long duration = pulseIn(ECHO_PIN, HIGH, 25000);
    float distance = duration * 0.0343f / 2;
    if (duration && distance >= 2 && distance <= 400 &&
        distance <= MOUNT_CM && MOUNT_CM-distance <= HEIGHT_CM) {
      int j = count++;
      while (j > 0 && samples[j-1] > distance) {
        samples[j] = samples[j-1]; --j;
      }
      samples[j] = distance;
    }
    delay(65);
  }
  if (count < 3) return NAN;
  return (samples[(count-1)/2] + samples[count/2]) / 2;
}

void setup() {
  Serial.begin(115200);
  pinMode(TRIGGER_PIN, OUTPUT); pinMode(ECHO_PIN, INPUT);
  WiFi.mode(WIFI_STA); WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  configTime(0, 0, "pool.ntp.org", "time.google.com");
}

void loop() {
  unsigned long tick = millis();
  if (attempted && tick - lastAttempt < 7000) { delay(25); return; }
  attempted = true; lastAttempt = tick;
  if (pending.length() && tick-pendingAt > 90000) {
    pending = ""; Serial.println("Expired queued sample");
  }
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("Wi-Fi offline"); WiFi.reconnect(); return;
  }
  time_t epoch = time(nullptr);
  if (epoch < 1700000000) { Serial.println("Waiting for clock synchronisation"); return; }
  if (!pending.length()) {
    float distance = medianDistance();
    if (!isfinite(distance)) { Serial.println("Invalid ultrasonic sample"); return; }
    char id[33];
    snprintf(id, sizeof(id), "%08lx%08lx%08lx%08lx",
             (unsigned long)esp_random(), (unsigned long)esp_random(),
             (unsigned long)esp_random(), (unsigned long)esp_random());
    char stamp[24]; struct tm utc;
    gmtime_r(&epoch, &utc); strftime(stamp, sizeof(stamp), "%Y-%m-%dT%H:%M:%SZ", &utc);
    float depth = MOUNT_CM-distance;
    JsonDocument body;
    body["mode"] = "prototype"; body["deviceId"] = DEVICE_ID; body["readingId"] = id;
    body["distanceCm"] = distance; body["waterDepthCm"] = depth;
    body["volumeLitres"] = LENGTH_CM*BREADTH_CM*depth/1000;
    body["fillPercentage"] = depth*100/HEIGHT_CM; body["timestamp"] = stamp;
    serializeJson(body,pending); pendingAt = tick;
    Serial.printf("Depth %.1f cm, volume %.2f L\n",depth,LENGTH_CM*BREADTH_CM*depth/1000);
  }
  WiFiClientSecure client;
  client.setCACert(ROOT_CA);
  HTTPClient http;
  http.setConnectTimeout(3500); http.setTimeout(4500);
  if (!http.begin(client,BACKEND_URL)) { Serial.println("HTTPS setup failed"); return; }
  http.addHeader("Content-Type","application/json");
  http.addHeader("Authorization",String("Bearer ")+DEVICE_TOKEN);
  int code = http.POST(pending); http.end();
  Serial.printf("Reading HTTP status %d\n", code);
  if ((code >= 200 && code < 300) || code == 409 || code == 422 || code == 400) pending = "";
}

