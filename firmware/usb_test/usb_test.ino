// Aqua Sentinel USB test: shows a water sensor in the website's live preview.
// Needs no Wi-Fi, account or settings. For the real node, use aqua_sentinel_node.
//
// Wiring: sensor VCC to 3V3, GND to GND, AO (or S) to GPIO 34.

const int SENSOR_PIN = 34;

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
}

void loop() {
  long sum = 0;
  for (int i = 0; i < 8; i++) sum += analogRead(SENSOR_PIN);
  Serial.println(sum / 8);
  delay(200);
}
