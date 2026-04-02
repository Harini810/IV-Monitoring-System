#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <ESP32Servo.h>

const char* ssid = "esp32";
const char* password = "esp12345";
const char* dataUrl = "http://10.165.69.46:5000/data";
const char* predictUrl = "http://10.165.69.46:5000/predict";

float ivLevel = 100.0;
float dripRate = 6.0;
const int SERVO_PIN = 13;
Servo clampServo;
bool emergencyState = false;
unsigned long emergencyStart = 0;

void setup() {
  Serial.begin(115200);
  delay(500);
  clampServo.attach(SERVO_PIN);
  clampServo.write(90);  // open flow by default

  WiFi.begin(ssid, password);
  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi connected.");
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient dataHttp;
    dataHttp.begin(dataUrl);
    dataHttp.addHeader("Content-Type", "application/json");

    StaticJsonDocument<200> doc;
    doc["iv_level"] = ivLevel;
    doc["drip_rate"] = dripRate;

    String requestBody;
    serializeJson(doc, requestBody);

    int responseCode = dataHttp.POST(requestBody);

    Serial.println("Sending data to backend...");
    Serial.println(requestBody);
    Serial.print("HTTP response code: ");
    Serial.println(responseCode);

    if (responseCode > 0) {
      String response = dataHttp.getString();
      Serial.println("Server response:");
      Serial.println(response);
    }

    dataHttp.end();

    HTTPClient predictHttp;
    predictHttp.begin(predictUrl);
    predictHttp.addHeader("Content-Type", "application/json");
    int predictCode = predictHttp.POST("{}");
    if (predictCode > 0) {
      String predictResponse = predictHttp.getString();
      StaticJsonDocument<256> predictJson;
      DeserializationError parseError = deserializeJson(predictJson, predictResponse);

      if (!parseError) {
        const char* status = predictJson["status"] | "NORMAL";
        bool emergencyNow = String(status) == "EMERGENCY";

        if (emergencyNow) {
          if (!emergencyState) {
            emergencyState = true;
            emergencyStart = millis();
          }
          if (millis() - emergencyStart >= 60000) {
            clampServo.write(0);  // close clamp after 60s persistent emergency
            Serial.println("Servo action: clamp CLOSED (auto-stop flow).");
          }
        } else {
          emergencyState = false;
          emergencyStart = 0;
          clampServo.write(90);  // keep/open normal flow
        }
      }
    }
    predictHttp.end();
  } else {
    Serial.println("WiFi disconnected.");
  }

  ivLevel -= 1.2;
  if (ivLevel < 0) {
    ivLevel = 100.0;
  }

  if (ivLevel < 5.0) {
    dripRate = 0.0;  // blockage simulation
  } else if (ivLevel < 15.0) {
    dripRate = 2.0;
  } else {
    dripRate = 6.0;
  }

  delay(3000);
}
